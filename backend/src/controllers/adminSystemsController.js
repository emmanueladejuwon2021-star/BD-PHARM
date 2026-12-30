const crypto = require('crypto');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Material = require('../models/Material');
const User = require('../models/User');
const Report = require('../models/Report');
const Message = require('../models/Message');
const PointTransaction = require('../models/PointTransaction');
const UserBadge = require('../models/UserBadge');
const UserWarning = require('../models/UserWarning');
const AuditLog = require('../models/AuditLog');
const { getTursoClient } = require('../config/turso');
const { isProtectedSuperAdmin } = require('../utils/permissions');
const { isValidDepartmentCode, isValidMatricNumber } = require('@pharmalink/shared');
const { sendNotification } = require('./notificationController');
const { recordAudit } = require('../services/auditService');
const { DEFAULT_SETTINGS, getSystemSettings, sanitizeRolePermissions } = require('../services/systemSettingsService');
const { BADGES } = require('../services/pointsService');
const { appCache } = require('../utils/cache');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const csvCell = (val) => {
  let str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

// ── 1. Content Moderation: Posts & Comments ──────────────────────────────────
async function listAdminPosts(req, res, next) {
  try {
    const search = String(req.query.search || '').trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
    const filter = { isDeleted: { $ne: true } };
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ title: rx }, { content: rx }, { courseCode: rx }, { category: rx }];
    }
    const posts = await Post.find(filter)
      .populate('author', 'fullName level department matricNumber role')
      .sort({ createdAt: -1 })
      .limit(limit);
    return res.status(200).json({ success: true, posts });
  } catch (err) {
    next(err);
  }
}

async function deleteAdminPost(req, res, next) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found.' });
    const reason = String(req.body?.reason || 'Removed by administration for policy violation.').trim();
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    const claim = await db.execute({
      sql: `UPDATE posts
            SET data = json_set(data, '$.isDeleted', json('true'), '$.deletedAt', ?, '$.deletedBy', ?, '$.deleteReason', ?),
                updated_at = ?
            WHERE id = ? AND COALESCE(json_extract(data, '$.isDeleted'), 0) != 1`,
      args: [nowIso, String(req.user._id), reason, nowIso, String(post._id)]
    });
    if ((claim.rowsAffected || 0) !== 1) {
      return res.status(409).json({ success: false, message: 'Post is already in Trash.' });
    }
    if (post.author) {
      const authorId = typeof post.author === 'object' ? post.author._id : post.author;
      const authorDoc = authorId ? await User.findById(authorId) : null;
      if (authorDoc) {
        await User.findByIdAndUpdate(authorId, {
          $set: { 'stats.postsCount': Math.max(0, (Number(authorDoc.stats?.postsCount) || 0) - 1) }
        });
      }
      await sendNotification({
        recipient: authorId,
        sender: req.user._id,
        type: 'announcement',
        message: `Your post was removed by Admin: ${reason}`
      });
    }
    await recordAudit({
      actor: req.user,
      action: 'post_deleted_admin',
      targetType: 'post',
      targetId: post._id,
      meta: { reason }
    });
    return res.status(200).json({ success: true, message: 'Post moved to Trash.' });
  } catch (err) {
    next(err);
  }
}

async function listAdminComments(req, res, next) {
  try {
    const search = String(req.query.search || '').trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
    const filter = { isDeleted: { $ne: true } };
    if (search) filter.content = new RegExp(escapeRegex(search), 'i');
    const comments = await Comment.find(filter)
      .populate('author', 'fullName level department')
      .sort({ createdAt: -1 })
      .limit(limit);
    return res.status(200).json({ success: true, comments });
  } catch (err) {
    next(err);
  }
}

async function deleteAdminComment(req, res, next) {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found.' });
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    const claim = await db.execute({
      sql: `UPDATE comments
            SET data = json_set(data, '$.isDeleted', json('true'), '$.deletedAt', ?, '$.deletedBy', ?),
                updated_at = ?
            WHERE id = ? AND COALESCE(json_extract(data, '$.isDeleted'), 0) != 1`,
      args: [nowIso, String(req.user._id), nowIso, String(comment._id)]
    });
    if ((claim.rowsAffected || 0) !== 1) {
      return res.status(409).json({ success: false, message: 'Comment is already in Trash.' });
    }
    if (comment.post) {
      const parentPost = await Post.findById(comment.post);
      if (parentPost) {
        await Post.findByIdAndUpdate(comment.post, {
          $set: { repliesCount: Math.max(0, (Number(parentPost.repliesCount) || 0) - 1) }
        });
      }
    }
    await recordAudit({
      actor: req.user,
      action: 'comment_deleted_admin',
      targetType: 'comment',
      targetId: comment._id
    });
    return res.status(200).json({ success: true, message: 'Comment moved to Trash.' });
  } catch (err) {
    next(err);
  }
}

// ── 2. Vault Moderation Queue ────────────────────────────────────────────────
async function listAdminMaterials(req, res, next) {
  try {
    const search = String(req.query.search || '').trim();
    const onlyUnverifiedOfficial = req.query.unverifiedOfficial === 'true';
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
    const filter = { isDeleted: { $ne: true } };
    if (onlyUnverifiedOfficial) {
      filter.sourceType = 'official';
      filter.isVerifiedOfficial = { $ne: true };
    }
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ title: rx }, { courseCode: rx }, { sourceAttribution: rx }];
    }
    const materials = await Material.find(filter)
      .populate('uploader', 'fullName level department')
      .sort({ createdAt: -1 })
      .limit(limit);
    return res.status(200).json({ success: true, materials });
  } catch (err) {
    next(err);
  }
}

async function toggleVerifyAdminMaterial(req, res, next) {
  try {
    const mat = await Material.findById(req.params.id);
    if (!mat) return res.status(404).json({ success: false, message: 'Material not found.' });
    const nextVerified = !mat.isVerifiedOfficial;
    const nextSourceType = nextVerified ? 'official' : mat.sourceType;
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    await db.execute({
      sql: `UPDATE materials
            SET data = json_set(data, '$.isVerifiedOfficial', json(?), '$.sourceType', ?),
                updated_at = ?
            WHERE id = ?`,
      args: [nextVerified ? 'true' : 'false', nextSourceType || 'unofficial', nowIso, String(mat._id)]
    });
    const updated = await Material.findById(mat._id).populate('uploader', 'fullName level department');
    await recordAudit({
      actor: req.user,
      action: nextVerified ? 'material_verified_admin' : 'material_unverified_admin',
      targetType: 'material',
      targetId: mat._id
    });
    return res.status(200).json({ success: true, material: updated || mat });
  } catch (err) {
    next(err);
  }
}

async function deleteAdminMaterial(req, res, next) {
  try {
    const mat = await Material.findById(req.params.id);
    if (!mat) return res.status(404).json({ success: false, message: 'Material not found.' });
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    const claim = await db.execute({
      sql: `UPDATE materials
            SET data = json_set(data, '$.isDeleted', json('true'), '$.deletedAt', ?, '$.deletedBy', ?),
                updated_at = ?
            WHERE id = ? AND COALESCE(json_extract(data, '$.isDeleted'), 0) != 1`,
      args: [nowIso, String(req.user._id), nowIso, String(mat._id)]
    });
    if ((claim.rowsAffected || 0) !== 1) {
      return res.status(409).json({ success: false, message: 'Material is already in Trash.' });
    }
    if (mat.uploader) {
      const uploaderId = typeof mat.uploader === 'object' ? mat.uploader._id : mat.uploader;
      const uploaderDoc = uploaderId ? await User.findById(uploaderId) : null;
      if (uploaderDoc) {
        await User.findByIdAndUpdate(uploaderId, {
          $set: { 'stats.materialsCount': Math.max(0, (Number(uploaderDoc.stats?.materialsCount) || 0) - 1) }
        });
      }
    }
    await recordAudit({
      actor: req.user,
      action: 'material_deleted_admin',
      targetType: 'material',
      targetId: mat._id
    });
    return res.status(200).json({ success: true, message: 'Material moved to Trash.' });
  } catch (err) {
    next(err);
  }
}

// ── 4 & 9. User Warnings, Temp Mute & Direct Official Notice ─────────────────
async function warnOrMuteUser(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    if (String(target._id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'You cannot warn or mute your own account.' });
    }
    if (isProtectedSuperAdmin(target)) {
      return res.status(403).json({ success: false, message: 'Super Admin accounts cannot be warned or muted.' });
    }
    if (target.role === 'admin' && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only admins can warn or mute admin accounts.' });
    }
    const reason = String(req.body?.reason || '').trim();
    const muteHours = Math.max(0, Math.min(parseInt(req.body?.muteHours, 10) || 0, 24 * 90));
    const severity = ['notice', 'warning', 'strike'].includes(req.body?.severity) ? req.body.severity : 'warning';
    if (!reason) return res.status(400).json({ success: false, message: 'Reason is required.' });

    const warning = await UserWarning.create({
      user: target._id,
      issuedBy: req.user._id,
      reason,
      severity,
      muteHours
    });
    const nextWarningsCount = (Number(target.warningsCount) || 0) + 1;
    const nextMutedUntil = muteHours > 0 ? new Date(Date.now() + muteHours * 60 * 60 * 1000) : target.mutedUntil || null;
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    if (muteHours > 0) {
      await db.execute({
        sql: `UPDATE users
              SET data = json_set(data, '$.warningsCount', ?, '$.mutedUntil', ?),
                  updated_at = ?
              WHERE id = ?`,
        args: [nextWarningsCount, nextMutedUntil.toISOString(), nowIso, String(target._id)]
      });
    } else {
      await db.execute({
        sql: `UPDATE users
              SET data = json_set(data, '$.warningsCount', ?),
                  updated_at = ?
              WHERE id = ?`,
        args: [nextWarningsCount, nowIso, String(target._id)]
      });
    }

    await sendNotification({
      recipient: target._id,
      sender: req.user._id,
      type: 'announcement',
      message: muteHours > 0
        ? `Official ${severity}: ${reason} (Posting muted for ${muteHours}h)`
        : `Official ${severity}: ${reason}`
    });
    await recordAudit({
      actor: req.user,
      action: muteHours > 0 ? 'user_muted' : 'user_warned',
      targetType: 'user',
      targetId: target._id,
      meta: { reason, severity, muteHours }
    });
    return res.status(200).json({
      success: true,
      message: muteHours > 0 ? `User warned and muted for ${muteHours}h.` : 'Official warning issued.',
      warning,
      mutedUntil: nextMutedUntil,
      warningsCount: nextWarningsCount
    });
  } catch (err) {
    next(err);
  }
}

async function unmuteUser(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    if (isProtectedSuperAdmin(target) && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Super Admin accounts cannot be modified here.' });
    }
    if (target.role === 'admin' && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only admins can unmute admin accounts.' });
    }
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    await db.execute({
      sql: `UPDATE users SET data = json_set(data, '$.mutedUntil', NULL), updated_at = ? WHERE id = ?`,
      args: [nowIso, String(target._id)]
    });
    await recordAudit({ actor: req.user, action: 'user_unmuted', targetType: 'user', targetId: target._id });
    return res.status(200).json({ success: true, message: 'User unmuted successfully.' });
  } catch (err) {
    next(err);
  }
}

async function getUserWarnings(req, res, next) {
  try {
    const warnings = await UserWarning.find({ user: req.params.id }).sort({ createdAt: -1 }).limit(30);
    return res.status(200).json({ success: true, warnings });
  } catch (err) {
    next(err);
  }
}

async function notifyUserDirectly(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    if (isProtectedSuperAdmin(target) && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Only a Super Admin can send direct notices to a Super Admin.' });
    }
    if (target.role === 'admin' && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only admins can send direct notices to admin accounts.' });
    }
    const message = String(req.body?.message || '').trim();
    if (!message) return res.status(400).json({ success: false, message: 'Message is required.' });
    await sendNotification({
      recipient: target._id,
      sender: req.user._id,
      type: 'announcement',
      message: `Admin Notice: ${message}`
    });
    await recordAudit({
      actor: req.user,
      action: 'user_notified_direct',
      targetType: 'user',
      targetId: target._id,
      meta: { message }
    });
    return res.status(200).json({ success: true, message: `Official notice sent to ${target.fullName}.` });
  } catch (err) {
    next(err);
  }
}

// ── 5. Trash / Restore (Undo Delete) ─────────────────────────────────────────
async function listTrash(req, res, next) {
  try {
    const [posts, comments, materials] = await Promise.all([
      Post.find({ isDeleted: true }).populate('author', 'fullName level').sort({ updatedAt: -1 }).limit(30),
      Comment.find({ isDeleted: true }).populate('author', 'fullName level').sort({ updatedAt: -1 }).limit(30),
      Material.find({ isDeleted: true }).populate('uploader', 'fullName level').sort({ updatedAt: -1 }).limit(30)
    ]);
    return res.status(200).json({ success: true, trash: { posts, comments, materials } });
  } catch (err) {
    next(err);
  }
}

async function restoreTrashItem(req, res, next) {
  try {
    const { type, id } = req.params;
    const table = type === 'post' ? 'posts' : type === 'comment' ? 'comments' : type === 'material' ? 'materials' : null;
    const Model = type === 'post' ? Post : type === 'comment' ? Comment : type === 'material' ? Material : null;
    if (!Model || !table) return res.status(400).json({ success: false, message: 'Invalid item type.' });
    const item = await Model.findById(id);
    if (!item) return res.status(404).json({ success: false, message: 'Item not found.' });
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    const claim = await db.execute({
      sql: `UPDATE ${table}
            SET data = json_set(data, '$.isDeleted', json('false'), '$.deletedAt', NULL, '$.deletedBy', NULL, '$.deleteReason', NULL),
                updated_at = ?
            WHERE id = ? AND json_extract(data, '$.isDeleted') = 1`,
      args: [nowIso, String(item._id)]
    });
    if ((claim.rowsAffected || 0) !== 1) {
      return res.status(409).json({ success: false, message: 'Item is already restored.' });
    }
    if (type === 'post' && item.author) {
      await User.findByIdAndUpdate(item.author, { $inc: { 'stats.postsCount': 1 } });
    } else if (type === 'comment' && item.post) {
      await Post.findByIdAndUpdate(item.post, { $inc: { repliesCount: 1 } });
    } else if (type === 'material' && item.uploader) {
      await User.findByIdAndUpdate(item.uploader, { $inc: { 'stats.materialsCount': 1 } });
    }
    await recordAudit({ actor: req.user, action: `trash_restored_${type}`, targetType: type, targetId: item._id });
    return res.status(200).json({ success: true, message: `${type} restored successfully.` });
  } catch (err) {
    next(err);
  }
}

// ── 6. Force Sign-Out / Session Revocation ───────────────────────────────────
async function revokeUserSessions(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    if (String(target._id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'You cannot revoke your own active session from here.' });
    }
    if (isProtectedSuperAdmin(target) && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Cannot revoke super admin sessions.' });
    }
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    await db.execute({
      sql: `UPDATE users SET data = json_set(data, '$.tokensRevokedAt', ?), updated_at = ? WHERE id = ?`,
      args: [nowIso, nowIso, String(target._id)]
    });
    await recordAudit({ actor: req.user, action: 'user_sessions_revoked', targetType: 'user', targetId: target._id });
    return res.status(200).json({ success: true, message: `All active sessions revoked for ${target.fullName}.` });
  } catch (err) {
    next(err);
  }
}

// ── 7. Edit User Profile Details ─────────────────────────────────────────────
async function adminUpdateUserProfile(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });
    if (isProtectedSuperAdmin(target) && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Only a Super Admin can modify a Super Admin account.' });
    }
    if (target.role === 'admin' && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only admins can edit admin accounts.' });
    }
    const { fullName, matricNumber, level, department, verificationStatus } = req.body || {};
    const updates = [];
    const args = [];
    const meta = {};

    if (fullName !== undefined) {
      const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
      if (cleanName.length < 2 || cleanName.length > 100) {
        return res.status(400).json({ success: false, message: 'Full name must be between 2 and 100 characters.' });
      }
      updates.push("'$.fullName', ?");
      args.push(cleanName);
      meta.fullName = cleanName;
    }
    if (matricNumber !== undefined) {
      const cleanMatric = typeof matricNumber === 'string' ? matricNumber.trim() : '';
      if (cleanMatric && !isValidMatricNumber(cleanMatric)) {
        return res.status(400).json({ success: false, message: 'Matric number must be 9 digits.' });
      }
      if (cleanMatric) {
        updates.push("'$.matricNumber', ?");
        args.push(cleanMatric);
        meta.matricNumber = cleanMatric;
      }
    }
    if (level !== undefined) {
      if (!['200L', '300L', '400L', '500L', '600L', 'Graduate'].includes(level)) {
        return res.status(400).json({ success: false, message: 'Invalid academic level.' });
      }
      updates.push("'$.level', ?");
      args.push(level);
      meta.level = level;
    }
    if (department !== undefined) {
      const cleanDept = typeof department === 'string' ? department.trim().toUpperCase() : '';
      if (cleanDept && !isValidDepartmentCode(cleanDept)) {
        return res.status(400).json({ success: false, message: 'Invalid department code.' });
      }
      updates.push("'$.department', ?");
      args.push(cleanDept || null);
      meta.department = cleanDept || null;
    }
    if (verificationStatus !== undefined) {
      if (!['unverified', 'pending', 'verified', 'rejected'].includes(verificationStatus)) {
        return res.status(400).json({ success: false, message: 'Invalid verification status.' });
      }
      updates.push("'$.verificationStatus', ?");
      args.push(verificationStatus);
      meta.verificationStatus = verificationStatus;
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid profile fields provided.' });
    }

    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    try {
      await db.execute({
        sql: `UPDATE users SET data = json_set(data, ${updates.join(', ')}), updated_at = ? WHERE id = ?`,
        args: [...args, nowIso, String(target._id)]
      });
    } catch (dbErr) {
      const msg = String(dbErr.message || '');
      if (dbErr.code === 11000 || msg.includes('UNIQUE constraint') || msg.includes('SQLITE_CONSTRAINT')) {
        return res.status(409).json({ success: false, message: 'Another account already uses that matric number.' });
      }
      throw dbErr;
    }
    const updatedUser = await User.findById(target._id);
    await recordAudit({
      actor: req.user,
      action: 'user_profile_edited_admin',
      targetType: 'user',
      targetId: target._id,
      meta
    });
    return res.status(200).json({ success: true, message: 'User details updated.', user: updatedUser.toSafeObject() });
  } catch (err) {
    next(err);
  }
}

// ── 8. Bulk Annual Level Promotion ───────────────────────────────────────────
async function promoteCohortLevels(req, res, next) {
  try {
    const previewOnly = req.body?.previewOnly !== false;
    const includeGraduates = Boolean(req.body?.includeGraduates);
    const verifiedOnly = req.body?.verifiedOnly !== false;

    const baseFilter = {
      isDeleted: { $ne: true },
      role: { $nin: ['admin'] },
      ...(verifiedOnly ? { verificationStatus: 'verified' } : {})
    };
    const [c200, c300, c400, c500, c600] = await Promise.all([
      User.countDocuments({ ...baseFilter, level: '200L' }),
      User.countDocuments({ ...baseFilter, level: '300L' }),
      User.countDocuments({ ...baseFilter, level: '400L' }),
      User.countDocuments({ ...baseFilter, level: '500L' }),
      User.countDocuments({ ...baseFilter, level: '600L' })
    ]);

    if (previewOnly) {
      return res.status(200).json({
        success: true,
        preview: {
          '200L->300L': c200,
          '300L->400L': c300,
          '400L->500L': c400,
          '500L->600L': c500,
          '600L->Graduate': includeGraduates ? c600 : 0
        }
      });
    }

    // Order top-down so cohorts never cascade twice
    if (includeGraduates) {
      await User.updateMany({ ...baseFilter, level: '600L' }, { $set: { level: 'Graduate' } });
    }
    await User.updateMany({ ...baseFilter, level: '500L' }, { $set: { level: '600L' } });
    await User.updateMany({ ...baseFilter, level: '400L' }, { $set: { level: '500L' } });
    await User.updateMany({ ...baseFilter, level: '300L' }, { $set: { level: '400L' } });
    await User.updateMany({ ...baseFilter, level: '200L' }, { $set: { level: '300L' } });

    await recordAudit({
      actor: req.user,
      action: 'bulk_level_promotion',
      targetType: 'system',
      meta: { c200, c300, c400, c500, graduated: includeGraduates ? c600 : 0 }
    });
    return res.status(200).json({
      success: true,
      message: `Promoted ${c200 + c300 + c400 + c500 + (includeGraduates ? c600 : 0)} students successfully.`,
      promoted: { c200, c300, c400, c500, graduated: includeGraduates ? c600 : 0 }
    });
  } catch (err) {
    next(err);
  }
}

// ── 10, 11, 15. System Settings (Maintenance, Freezes, Auto-Mod, Roles) ──────
async function getAdminSettings(req, res, next) {
  try {
    const settings = await getSystemSettings();
    return res.status(200).json({ success: true, settings });
  } catch (err) {
    next(err);
  }
}

async function getPublicSystemStatus(req, res, next) {
  try {
    const cacheKey = 'system:publicStatus';
    const cached = appCache.get(cacheKey);
    if (cached && process.env.NODE_ENV !== 'test') {
      return res.status(200).json({ success: true, status: cached });
    }
    const settings = await getSystemSettings();
    const rawMsg = typeof settings.maintenanceMessage === 'string' ? settings.maintenanceMessage.trim() : '';
    const status = {
      maintenanceMode: Boolean(settings.maintenanceMode),
      postingFreeze: Boolean(settings.postingFreeze),
      uploadsFreeze: Boolean(settings.uploadsFreeze),
      signupsFreeze: Boolean(settings.signupsFreeze),
      maintenanceMessage: rawMsg || (settings.maintenanceMode ? DEFAULT_SETTINGS.maintenanceMessage : '')
    };
    if (process.env.NODE_ENV !== 'test') {
      appCache.set(cacheKey, status, 15 * 1000);
    }
    return res.status(200).json({ success: true, status });
  } catch (err) {
    next(err);
  }
}

async function updateAdminSettings(req, res, next) {
  try {
    const settings = await getSystemSettings();
    const b = req.body || {};
    if (b.maintenanceMode !== undefined) settings.maintenanceMode = Boolean(b.maintenanceMode);
    if (b.postingFreeze !== undefined) settings.postingFreeze = Boolean(b.postingFreeze);
    if (b.uploadsFreeze !== undefined) settings.uploadsFreeze = Boolean(b.uploadsFreeze);
    if (b.signupsFreeze !== undefined) settings.signupsFreeze = Boolean(b.signupsFreeze);
    if (typeof b.maintenanceMessage === 'string') {
      settings.maintenanceMessage = b.maintenanceMessage.trim().slice(0, 300);
    }
    if (b.automodEnabled !== undefined) settings.automodEnabled = Boolean(b.automodEnabled);
    if (b.blockSpamLinks !== undefined) settings.blockSpamLinks = Boolean(b.blockSpamLinks);
    if (Array.isArray(b.bannedWords)) {
      settings.bannedWords = Array.from(
        new Set(
          b.bannedWords
            .map((w) => String(w || '').trim().toLowerCase().slice(0, 60))
            .filter(Boolean)
        )
      ).slice(0, 200);
    }
    if (b.rolePermissions && typeof b.rolePermissions === 'object') {
      settings.rolePermissions = sanitizeRolePermissions(b.rolePermissions, settings.rolePermissions);
    }
    await settings.save();
    appCache.del('system:publicStatus');
    await recordAudit({
      actor: req.user,
      action: 'system_settings_updated',
      targetType: 'system',
      summary: 'Updated system controls, auto-mod, and role permissions',
      meta: {
        maintenanceMode: settings.maintenanceMode,
        postingFreeze: settings.postingFreeze,
        uploadsFreeze: settings.uploadsFreeze,
        signupsFreeze: settings.signupsFreeze,
        automodEnabled: settings.automodEnabled,
        blockSpamLinks: settings.blockSpamLinks,
        bannedWordsCount: (settings.bannedWords || []).length
      }
    });
    return res.status(200).json({ success: true, message: 'System settings saved.', settings });
  } catch (err) {
    next(err);
  }
}

// ── 12. Gamification & Leaderboard Moderation ────────────────────────────────
async function getAdminPointsOverview(req, res, next) {
  try {
    const txs = await PointTransaction.find({}).select('user points');
    const totals = new Map();
    for (const tx of txs) {
      const k = String(tx.user || '');
      if (!k) continue;
      totals.set(k, (totals.get(k) || 0) + (Number(tx.points) || 0));
    }

    const txUserIds = Array.from(totals.keys());
    const [txUsers, recentUsers] = await Promise.all([
      txUserIds.length > 0
        ? User.find({ _id: { $in: txUserIds }, isSuspended: { $ne: true }, isDeleted: { $ne: true } })
            .select('fullName level department hideFromLeaderboard stats')
        : Promise.resolve([]),
      User.find({ isSuspended: { $ne: true }, isDeleted: { $ne: true } })
        .select('fullName level department hideFromLeaderboard stats')
        .sort({ createdAt: -1 })
        .limit(50)
    ]);

    const merged = new Map();
    for (const u of txUsers) merged.set(String(u._id), u);
    for (const u of recentUsers) {
      const k = String(u._id);
      if (!merged.has(k)) merged.set(k, u);
    }

    const leaderboard = Array.from(merged.values())
      .map((u) => ({
        userId: u._id,
        fullName: u.fullName,
        level: u.level,
        department: u.department,
        hideFromLeaderboard: Boolean(u.hideFromLeaderboard),
        points: totals.get(String(u._id)) || 0
      }))
      .sort((a, b) => (b.points - a.points) || String(a.fullName || '').localeCompare(String(b.fullName || '')))
      .slice(0, 50);

    return res.status(200).json({ success: true, leaderboard, availableBadges: BADGES });
  } catch (err) {
    next(err);
  }
}

async function adjustUserPoints(req, res, next) {
  try {
    const { userId, points, reason } = req.body || {};
    const rawStr = typeof points === 'number' ? String(points) : typeof points === 'string' ? points.trim() : '';
    if (!userId || !/^-?\d+$/.test(rawStr)) {
      return res.status(400).json({ success: false, message: 'Provide a valid user and whole-number point amount.' });
    }
    const delta = Number(rawStr);
    if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 10000) {
      return res.status(400).json({ success: false, message: 'Point adjustment must be a non-zero integer between -10000 and 10000.' });
    }
    const target = await User.findById(userId);
    if (!target || target.isDeleted) return res.status(404).json({ success: false, message: 'User not found.' });
    const { getTotalPoints } = require('../services/pointsService');
    const currentLedger = await getTotalPoints(target._id);
    const appliedDelta = delta < 0 ? Math.max(delta, -Math.max(0, Number(currentLedger) || 0)) : delta;
    if (appliedDelta !== 0) {
      const dedupeKey = `admin_adjust:${req.user._id}:${Date.now()}:${crypto.randomBytes(4).toString('hex')}`;
      await PointTransaction.create({
        user: target._id,
        action: appliedDelta > 0 ? 'admin_bonus' : 'admin_penalty',
        points: appliedDelta,
        reason: String(reason || 'Adjusted by admin').trim(),
        dedupeKey
      });
    }
    const nextRep = Math.max(0, (Number(target.stats?.reputationPoints) || 0) + delta);
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    await db.execute({
      sql: `UPDATE users SET data = json_set(data, '$.stats.reputationPoints', ?), updated_at = ? WHERE id = ?`,
      args: [nextRep, nowIso, String(target._id)]
    });
    await recordAudit({
      actor: req.user,
      action: 'points_adjusted_admin',
      targetType: 'user',
      targetId: target._id,
      meta: { delta, reason }
    });
    return res.status(200).json({ success: true, message: `Adjusted ${target.fullName}'s points by ${delta > 0 ? '+' : ''}${delta}.` });
  } catch (err) {
    next(err);
  }
}

async function awardBadgeAdmin(req, res, next) {
  try {
    const { userId, badgeKey } = req.body || {};
    if (!userId || !badgeKey) return res.status(400).json({ success: false, message: 'userId and badgeKey are required.' });
    const validKeys = new Set(Array.isArray(BADGES) ? BADGES.map((b) => b.key || b.id || b) : Object.keys(BADGES || {}));
    if (!validKeys.has(badgeKey)) {
      return res.status(400).json({ success: false, message: 'Invalid badge key.' });
    }
    const target = await User.findById(userId);
    if (!target || target.isDeleted) return res.status(404).json({ success: false, message: 'User not found.' });
    const exists = await UserBadge.findOne({ user: userId, badge: badgeKey });
    if (!exists) {
      await UserBadge.create({ user: userId, badge: badgeKey });
    }
    await recordAudit({ actor: req.user, action: 'badge_awarded_admin', targetType: 'user', targetId: userId, meta: { badgeKey } });
    return res.status(200).json({ success: true, message: 'Badge awarded.' });
  } catch (err) {
    next(err);
  }
}

async function toggleLeaderboardVisibility(req, res, next) {
  try {
    const target = await User.findById(req.params.id);
    if (!target || target.isDeleted) return res.status(404).json({ success: false, message: 'User not found.' });
    const nextHidden = !target.hideFromLeaderboard;
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    await db.execute({
      sql: `UPDATE users SET data = json_set(data, '$.hideFromLeaderboard', json(?)), updated_at = ? WHERE id = ?`,
      args: [nextHidden ? 'true' : 'false', nowIso, String(target._id)]
    });
    await recordAudit({
      actor: req.user,
      action: 'leaderboard_visibility_toggled',
      targetType: 'user',
      targetId: target._id,
      meta: { hideFromLeaderboard: nextHidden }
    });
    return res.status(200).json({ success: true, hideFromLeaderboard: nextHidden });
  } catch (err) {
    next(err);
  }
}

// ── 14. Reported Content / DM Context Viewer ─────────────────────────────────
async function getReportContext(req, res, next) {
  try {
    const report = await Report.findById(req.params.reportId);
    if (!report) return res.status(404).json({ success: false, message: 'Report not found.' });

    if (report.contentType === 'message' && report.contentId) {
      const targetMsg = await Message.findById(report.contentId);
      if (!targetMsg) return res.status(200).json({ success: true, report, messages: [] });
      const context = await Message.find({ conversation: targetMsg.conversation })
        .populate('sender', 'fullName level role')
        .sort({ createdAt: -1 })
        .limit(15);
      return res.status(200).json({
        success: true,
        report,
        targetMessageId: targetMsg._id,
        messages: context.reverse()
      });
    }

    if (report.contentType === 'post' && report.contentId) {
      const post = await Post.findById(report.contentId).populate('author', 'fullName level department');
      return res.status(200).json({ success: true, report, post });
    }

    if (report.contentType === 'comment' && report.contentId) {
      const comment = await Comment.findById(report.contentId).populate('author', 'fullName level department');
      const post = comment?.post ? await Post.findById(comment.post).select('title courseCode category') : null;
      return res.status(200).json({ success: true, report, comment, post });
    }

    if (report.contentType === 'material' && report.contentId) {
      const material = await Material.findById(report.contentId).populate('uploader', 'fullName level department');
      return res.status(200).json({ success: true, report, material });
    }

    if (report.contentType === 'user' && report.contentId) {
      const targetUser = await User.findById(report.contentId);
      return res.status(200).json({
        success: true,
        report,
        user: targetUser ? targetUser.toSafeObject() : null
      });
    }

    return res.status(200).json({ success: true, report, messages: [] });
  } catch (err) {
    next(err);
  }
}

// ── 15. Audit Log CSV Export ─────────────────────────────────────────────────
async function exportAuditLogsCsv(req, res, next) {
  try {
    const action = String(req.query.action || '').trim();
    const filter = action && action !== 'all' ? { action } : {};
    const logs = await AuditLog.find(filter)
      .populate('actor', 'fullName email role')
      .sort({ createdAt: -1 })
      .limit(1000);

    const header = ['Timestamp', 'Actor', 'Role', 'Action', 'Target Type', 'Target ID', 'Summary', 'Metadata'].map(csvCell).join(',');
    const rows = logs.map((l) =>
      [
        l.createdAt ? new Date(l.createdAt).toISOString() : '',
        l.actor?.fullName || l.actor?.email || l.actorName || 'System',
        l.actor?.role || l.actorRole || '',
        l.action || '',
        l.targetType || '',
        l.targetId || '',
        l.summary || '',
        JSON.stringify(l.meta || {})
      ]
        .map(csvCell)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bdpharm-audit-logs.csv"');
    return res.status(200).send([header, ...rows].join('\n'));
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listAdminPosts,
  deleteAdminPost,
  listAdminComments,
  deleteAdminComment,
  listAdminMaterials,
  toggleVerifyAdminMaterial,
  deleteAdminMaterial,
  warnOrMuteUser,
  unmuteUser,
  getUserWarnings,
  notifyUserDirectly,
  listTrash,
  restoreTrashItem,
  revokeUserSessions,
  adminUpdateUserProfile,
  promoteCohortLevels,
  getAdminSettings,
  getPublicSystemStatus,
  updateAdminSettings,
  getAdminPointsOverview,
  adjustUserPoints,
  awardBadgeAdmin,
  toggleLeaderboardVisibility,
  getReportContext,
  exportAuditLogsCsv
};
