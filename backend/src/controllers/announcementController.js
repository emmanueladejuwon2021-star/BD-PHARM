const Announcement = require('../models/Announcement');
const User = require('../models/User');
const { sendNotification } = require('./notificationController');
const {
  isValidAnnouncementCategory,
  isValidAnnouncementPriority
} = require('@pharmalink/shared');

/**
 * Create Official PANS Announcement
 * POST /api/announcements
 * Restricted to PANS Executives, Level Reps, and Admins
 */
async function createAnnouncement(req, res, next) {
  try {
    const user = req.user;

    const allowedRoles = ['pans_exec', 'level_rep', 'moderator', 'admin'];
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Only PANS Executives, Level Representatives, authorized Moderators, and Admins can publish official announcements.'
      });
    }
    const { hasRolePermission } = require('../services/systemSettingsService');
    const allowedByMatrix = await hasRolePermission(user, 'announcements');
    if (!allowedByMatrix) {
      return res.status(403).json({
        success: false,
        message: 'Publishing announcements is currently disabled for your role by administration.'
      });
    }

    const {
      title,
      content,
      category = 'General',
      priority = 'normal',
      isPinned = false,
      targetLevels = ['All Levels'],
      officialRole,
      attachments = []
    } = req.body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Announcement title is required.'
      });
    }

    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Announcement content is required.'
      });
    }

    if (!isValidAnnouncementCategory(category)) {
      return res.status(400).json({
        success: false,
        message: `Invalid category. Must be one of: General, Academic, Elections, Events, Dues & Welfare, Emergency`
      });
    }

    if (!isValidAnnouncementPriority(priority)) {
      return res.status(400).json({
        success: false,
        message: `Invalid priority. Must be normal, urgent, or critical.`
      });
    }

    const defaultRoleLabel = user.role === 'pans_exec'
      ? 'PANS Executive'
      : user.role === 'level_rep'
        ? `${user.level} Representative`
        : 'Platform Administrator';
    const roleName = user.role === 'admin' && typeof officialRole === 'string' && officialRole.trim()
      ? officialRole.trim().slice(0, 80)
      : defaultRoleLabel;

    const safeAttachments = Array.isArray(attachments)
      ? attachments
          .filter((a) => {
            const url = typeof a === 'string' ? a : a?.url;
            return typeof url === 'string' && (/^https?:\/\//i.test(url) || url.startsWith('/uploads/'));
          })
          .slice(0, 10)
      : [];

    const validTargetLevels = ['All Levels', '200L', '300L', '400L', '500L', '600L'];
    const rawTargets = Array.isArray(targetLevels) ? targetLevels : [targetLevels];
    const cleanedTargets = [...new Set(rawTargets.map((l) => String(l || '').trim()).filter((l) => validTargetLevels.includes(l)))];

    const announcement = new Announcement({
      title: title.trim(),
      content: content.trim(),
      category,
      priority,
      isPinned: !!isPinned,
      targetLevels: cleanedTargets.length > 0 ? cleanedTargets : ['All Levels'],
      author: user._id,
      officialRole: roleName,
      attachments: safeAttachments
    });

    const saved = await announcement.save();
    const populated = await Announcement.findById(saved._id).populate('author', 'fullName level role avatar');

    // Asynchronously dispatch broadcast notifications to target students
    try {
      const studentQuery = { isSuspended: { $ne: true }, isDeleted: { $ne: true }, _id: { $ne: user._id } };
      const normalizedTargets = Array.isArray(saved.targetLevels) ? saved.targetLevels : [];
      if (!normalizedTargets.includes('All Levels') && normalizedTargets.length > 0) {
        studentQuery.level = { $in: normalizedTargets };
      }
      const students = await User.find(studentQuery).select('_id');
      for (const student of students) {
        await sendNotification({
          recipient: student._id,
          sender: user._id,
          type: 'announcement',
          message: `Official Notice: ${saved.title}`,
          announcement: saved._id
        });
      }
    } catch (notifErr) {
      console.error('Error dispatching announcement notifications:', notifErr);
    }

    return res.status(201).json({
      success: true,
      message: 'Official announcement published successfully.',
      announcement: populated.toSafeAnnouncement()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieve Announcements
 * GET /api/announcements?category=...&priority=...&level=...&pinned=...
 */
async function getAnnouncements(req, res, next) {
  try {
    const { category, priority, level, pinned, q, search } = req.query;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
    const skip = (page - 1) * limit;

    const query = { isPublished: true };

    if (category) query.category = category;
    if (priority) query.priority = priority;
    if (pinned !== undefined) query.isPinned = pinned === 'true';

    if (level && level !== 'All Levels') {
      query.targetLevels = { $in: ['All Levels', level] };
    }

    const term = String(q || search || '').trim().slice(0, 120);
    if (term) {
      const safeRegex = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ title: safeRegex }, { content: safeRegex }, { category: safeRegex }];
    }

    const [announcements, total] = await Promise.all([
      Announcement.find(query)
        .populate('author', 'fullName level role avatar verificationStatus')
        .sort({ isPinned: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Announcement.countDocuments(query)
    ]);

    const { getUniqueViewCountMap } = require('../services/viewCountService');
    const uniqueViewsMap = await getUniqueViewCountMap('announcement', announcements.map((a) => a._id));
    const safeAnnouncements = announcements.map((a) => {
      const safe = a.toSafeAnnouncement();
      const aid = String(a._id);
      const exactViews = uniqueViewsMap.get(aid) ?? 0;
      if (exactViews !== (Number(a.viewsCount) || 0)) {
        Announcement.findByIdAndUpdate(aid, { $set: { viewsCount: exactViews } }).catch(() => {});
      }
      safe.viewsCount = exactViews;
      return safe;
    });

    return res.status(200).json({
      success: true,
      count: safeAnnouncements.length,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      },
      announcements: safeAnnouncements
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieve single announcement details & increment views
 * GET /api/announcements/:id
 */
async function getAnnouncementById(req, res, next) {
  try {
    const { id } = req.params;

    const announcement = await Announcement.findById(id).populate('author', 'fullName level role avatar');

    if (!announcement || !announcement.isPublished) {
      return res.status(404).json({
        success: false,
        message: 'Announcement not found.'
      });
    }

    const viewerId = req.user?._id ? String(req.user._id) : null;
    const { recordUniqueView } = require('../services/viewCountService');
    const { viewsCount: exactViews } = await recordUniqueView({
      entityType: 'announcement',
      entityId: id,
      viewerId,
      model: Announcement
    });
    announcement.viewsCount = exactViews;

    return res.status(200).json({
      success: true,
      announcement: announcement.toSafeAnnouncement()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Pin or unpin an announcement
 * POST /api/announcements/:id/pin
 */
async function togglePinAnnouncement(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const allowedRoles = ['pans_exec', 'admin'];
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Only PANS Executives and Admins can pin announcements.'
      });
    }

    const announcement = await Announcement.findById(id);
    if (!announcement) {
      return res.status(404).json({
        success: false,
        message: 'Announcement not found.'
      });
    }

    announcement.isPinned = !announcement.isPinned;
    await announcement.save();

    return res.status(200).json({
      success: true,
      message: announcement.isPinned ? 'Announcement pinned.' : 'Announcement unpinned.',
      isPinned: announcement.isPinned
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete announcement
 * DELETE /api/announcements/:id
 */
async function deleteAnnouncement(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const announcement = await Announcement.findById(id);
    if (!announcement) {
      return res.status(404).json({
        success: false,
        message: 'Announcement not found.'
      });
    }

    const { hasRolePermission } = require('../services/systemSettingsService');
    const isAdmin = user.role === 'admin' || user.isSuperAdmin;
    const isAuthor = announcement.author.toString() === user._id.toString();
    if (!isAdmin && !(isAuthor && (await hasRolePermission(user, 'announcements')))) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this announcement.'
      });
    }

    announcement.isPublished = false;
    await announcement.save();

    return res.status(200).json({
      success: true,
      message: 'Announcement deleted.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Edit an announcement (author or admin)
 * PATCH /api/announcements/:id
 */
async function updateAnnouncement(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const announcement = await Announcement.findById(id);
    if (!announcement || announcement.isPublished === false) {
      return res.status(404).json({
        success: false,
        message: 'Announcement not found.'
      });
    }

    const { hasRolePermission } = require('../services/systemSettingsService');
    const isAdmin = user.role === 'admin' || user.isSuperAdmin;
    const isAuthor = announcement.author.toString() === user._id.toString();
    if (!isAdmin && !(isAuthor && (await hasRolePermission(user, 'announcements')))) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to edit this announcement.'
      });
    }

    const { title, content, category, priority, targetLevels } = req.body || {};
    if (typeof title === 'string') {
      const trimmedTitle = title.trim();
      if (trimmedTitle.length < 3 || trimmedTitle.length > 150) {
        return res.status(400).json({ success: false, message: 'Title must be between 3 and 150 characters.' });
      }
      announcement.title = trimmedTitle;
    }
    if (typeof content === 'string') {
      const trimmedContent = content.trim();
      if (trimmedContent.length < 5) {
        return res.status(400).json({ success: false, message: 'Announcement content must be at least 5 characters.' });
      }
      announcement.content = trimmedContent;
    }
    if (typeof category === 'string' && category.trim()) {
      const cat = category.trim();
      if (!isValidAnnouncementCategory(cat)) {
        return res.status(400).json({ success: false, message: 'Invalid announcement category.' });
      }
      announcement.category = cat;
    }
    if (typeof priority === 'string' && priority.trim()) {
      if (!isValidAnnouncementPriority(priority)) {
        return res.status(400).json({ success: false, message: 'Invalid announcement priority.' });
      }
      announcement.priority = priority;
    }
    if (Array.isArray(targetLevels)) {
      const validLevels = ['All Levels', '200L', '300L', '400L', '500L', '600L'];
      const cleaned = [...new Set(targetLevels.map((l) => String(l || '').trim()).filter((l) => validLevels.includes(l)))];
      announcement.targetLevels = cleaned.length > 0 ? cleaned : ['All Levels'];
    }

    await announcement.save();

    return res.status(200).json({
      success: true,
      message: 'Announcement updated.',
      announcement: announcement.toSafeAnnouncement()
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createAnnouncement,
  getAnnouncements,
  getAnnouncementById,
  updateAnnouncement,
  togglePinAnnouncement,
  deleteAnnouncement
};
