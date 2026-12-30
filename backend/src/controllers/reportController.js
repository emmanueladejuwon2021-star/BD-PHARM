const Report = require('../models/Report');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Material = require('../models/Material');
const Message = require('../models/Message');
const User = require('../models/User');
const { getTursoClient } = require('../config/turso');
const { isProtectedSuperAdmin } = require('../utils/permissions');
const { recordAudit } = require('../services/auditService');
const {
  isValidReportContentType,
  isValidReportReason
} = require('@pharmalink/shared');

/**
 * Submit content violation report
 * POST /api/reports
 */
async function createReport(req, res, next) {
  try {
    const user = req.user;

    // Strict boundary: Only verified pharmacy students can submit reports
    if (
      user.verificationStatus !== 'verified' &&
      user.role !== 'admin' &&
      user.role !== 'moderator'
    ) {
      return res.status(403).json({
        success: false,
        message: 'Access restricted to verified UNILAG Pharmacy students.'
      });
    }

    const { contentType, contentId, reason, description = '' } = req.body;

    if (!isValidReportContentType(contentType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid contentType. Must be one of: post, comment, material, user, message.'
      });
    }

    if (!contentId) {
      return res.status(400).json({
        success: false,
        message: 'contentId is required.'
      });
    }

    if (!isValidReportReason(reason)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid report reason.'
      });
    }

    // Verify existence of target entity
    if (contentType === 'post') {
      const exists = await Post.findOne({ _id: contentId, isDeleted: false });
      if (!exists) return res.status(404).json({ success: false, message: 'Target post not found.' });
    } else if (contentType === 'comment') {
      const exists = await Comment.findOne({ _id: contentId, isDeleted: false });
      if (!exists) return res.status(404).json({ success: false, message: 'Target comment not found.' });
    } else if (contentType === 'material') {
      const exists = await Material.findOne({ _id: contentId, isDeleted: false });
      if (!exists) return res.status(404).json({ success: false, message: 'Target material not found.' });
    } else if (contentType === 'user') {
      const exists = await User.findById(contentId);
      if (!exists) return res.status(404).json({ success: false, message: 'Target student not found.' });
    } else if (contentType === 'message') {
      const Message = require('../models/Message');
      const exists = await Message.findById(contentId);
      if (!exists) return res.status(404).json({ success: false, message: 'Target message not found.' });
      const uid = String(user._id);
      if (String(exists.sender) !== uid && String(exists.recipient) !== uid) {
        return res.status(403).json({ success: false, message: 'You can only report messages in your own conversations.' });
      }
    }

    // Check for existing pending report by same reporter
    const existing = await Report.findOne({
      reporter: user._id,
      contentId,
      status: 'pending'
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'You have already submitted a report for this content that is currently pending review.'
      });
    }

    const report = new Report({
      reporter: user._id,
      contentType,
      contentId,
      reason,
      description: typeof description === 'string' ? description.trim() : ''
    });

    await report.save();

    return res.status(201).json({
      success: true,
      message: 'Report submitted successfully. Our moderation team will review it.',
      report: report.toSafeReport()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieve Reports for Moderation Review Queue
 * GET /api/reports?status=pending|resolved|dismissed&contentType=...
 */
async function getReports(req, res, next) {
  try {
    const { status = 'pending', contentType } = req.query;

    const query = {};
    if (status && status !== 'all') query.status = status;
    if (contentType) query.contentType = contentType;

    const reports = await Report.find(query)
      .populate('reporter', 'fullName matricNumber level department role avatar')
      .populate('resolvedBy', 'fullName role')
      .sort({ createdAt: -1 });

    const enriched = await Promise.all(
      reports.map(async (r) => {
        const safe = r.toSafeReport();
        let targetPreview = '[Content unavailable]';
        try {
          if (r.contentType === 'post') {
            const p = await Post.findById(r.contentId);
            targetPreview = !p || p.isDeleted ? '[Deleted post]' : `${p.title ? `${p.title}: ` : ''}${String(p.content || '').slice(0, 160)}`;
          } else if (r.contentType === 'comment') {
            const c = await Comment.findById(r.contentId);
            targetPreview = !c || c.isDeleted ? '[Deleted comment]' : String(c.content || '').slice(0, 160);
          } else if (r.contentType === 'material') {
            const m = await Material.findById(r.contentId);
            targetPreview = !m || m.isDeleted ? '[Deleted material]' : `${m.courseCode || ''} - ${m.title || ''}`.trim();
          } else if (r.contentType === 'user') {
            const u = await User.findById(r.contentId);
            targetPreview = !u ? '[Deleted user]' : `${u.fullName} (${u.level || ''} • ${u.matricNumber || ''})`;
          } else if (r.contentType === 'message') {
            const msg = await Message.findById(r.contentId).populate('sender', 'fullName level');
            if (!msg) {
              targetPreview = '[Deleted message]';
            } else {
              const senderLabel = msg.sender?.fullName ? `${msg.sender.fullName}: ` : '';
              targetPreview = `${senderLabel}${String(msg.text || msg.content || '').slice(0, 160)}`;
            }
          }
        } catch {
          targetPreview = '[Preview unavailable]';
        }
        safe.targetPreview = targetPreview;
        return safe;
      })
    );

    return res.status(200).json({
      success: true,
      count: enriched.length,
      reports: enriched
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Resolve or Dismiss a Moderation Report
 * PATCH /api/reports/:id/resolve
 */
async function resolveReport(req, res, next) {
  try {
    const { id } = req.params;
    const {
      status = 'resolved',
      resolutionAction = 'none',
      resolutionNotes = ''
    } = req.body;

    const moderator = req.user;

    const report = await Report.findById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Report not found.'
      });
    }

    if (!['pending', 'resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid report status.' });
    }
    if (!['none', 'content_removed', 'user_suspended'].includes(resolutionAction)) {
      return res.status(400).json({ success: false, message: 'Invalid resolution action.' });
    }
    if (resolutionAction === 'content_removed' && !['post', 'comment', 'material'].includes(report.contentType)) {
      return res.status(400).json({
        success: false,
        message: `Remove Content is not applicable to ${report.contentType} reports.`
      });
    }
    if (resolutionAction === 'user_suspended' && report.contentType !== 'user') {
      return res.status(400).json({
        success: false,
        message: 'Suspend User can only be executed directly on user reports.'
      });
    }
    if (report.status !== 'pending' && status !== 'pending') {
      return res.status(409).json({
        success: false,
        message: `This report has already been ${report.status}.`
      });
    }

    let suspendTarget = null;
    if (resolutionAction === 'user_suspended') {
      if (moderator.role !== 'admin' && !moderator.isSuperAdmin) {
        return res.status(403).json({ success: false, message: 'Only administrators can suspend user accounts.' });
      }
      suspendTarget = await User.findById(report.contentId);
      if (suspendTarget) {
        if (String(suspendTarget._id) === String(moderator._id)) {
          return res.status(400).json({ success: false, message: 'Cannot suspend your own account.' });
        }
        if (isProtectedSuperAdmin(suspendTarget)) {
          return res.status(403).json({ success: false, message: 'Super Admin accounts cannot be suspended.' });
        }
      }
    }

    const db = getTursoClient();
    const nowIso = new Date().toISOString();
    const cleanNotes = typeof resolutionNotes === 'string' ? resolutionNotes.trim() : '';
    const deleteReason = cleanNotes || `Removed via moderation report (${report.reason || 'policy violation'}).`;

    if (status !== 'pending') {
      const reportClaim = await db.execute({
        sql: `UPDATE reports
              SET data = json_set(data, '$.status', ?, '$.resolutionAction', ?, '$.resolutionNotes', ?, '$.resolvedBy', ?, '$.resolvedAt', ?),
                  updated_at = ?
              WHERE id = ? AND json_extract(data, '$.status') = 'pending'`,
        args: [status, resolutionAction, cleanNotes, String(moderator._id), nowIso, nowIso, String(report._id)]
      });
      if ((reportClaim.rowsAffected || 0) !== 1) {
        return res.status(409).json({
          success: false,
          message: 'This report has already been reviewed by another staff member.'
        });
      }
    } else {
      const isReopen = status === 'pending';
      await db.execute({
        sql: `UPDATE reports
              SET data = json_set(data, '$.status', ?, '$.resolutionAction', ?, '$.resolutionNotes', ?, '$.resolvedBy', ?, '$.resolvedAt', ?),
                  updated_at = ?
              WHERE id = ?`,
        args: [
          status,
          resolutionAction,
          cleanNotes,
          isReopen ? null : String(moderator._id),
          isReopen ? null : nowIso,
          nowIso,
          String(report._id)
        ]
      });
    }

    // Execute enforcement actions after claiming the report so concurrent calls cannot double-apply
    if (resolutionAction === 'content_removed') {
      if (report.contentType === 'post') {
        const post = await Post.findById(report.contentId);
        if (post) {
          const claim = await db.execute({
            sql: `UPDATE posts
                  SET data = json_set(data, '$.isDeleted', json('true'), '$.deletedAt', ?, '$.deletedBy', ?, '$.deleteReason', ?),
                      updated_at = ?
                  WHERE id = ? AND COALESCE(json_extract(data, '$.isDeleted'), 0) != 1`,
            args: [nowIso, String(moderator._id), deleteReason, nowIso, String(post._id)]
          });
          if ((claim.rowsAffected || 0) === 1 && post.author) {
            const authorId = typeof post.author === 'object' ? post.author._id : post.author;
            const authorDoc = authorId ? await User.findById(authorId) : null;
            if (authorDoc) {
              await User.findByIdAndUpdate(authorId, {
                $set: { 'stats.postsCount': Math.max(0, (Number(authorDoc.stats?.postsCount) || 0) - 1) }
              });
            }
            const { sendNotification } = require('./notificationController');
            await sendNotification({
              recipient: authorId,
              sender: moderator._id,
              type: 'post_removed',
              message: `Your post was removed after review. Reason: ${deleteReason}`
            }).catch(() => {});
          }
        }
      } else if (report.contentType === 'comment') {
        const comment = await Comment.findById(report.contentId);
        if (comment) {
          const claim = await db.execute({
            sql: `UPDATE comments
                  SET data = json_set(data, '$.isDeleted', json('true'), '$.deletedAt', ?, '$.deletedBy', ?, '$.deleteReason', ?),
                      updated_at = ?
                  WHERE id = ? AND COALESCE(json_extract(data, '$.isDeleted'), 0) != 1`,
            args: [nowIso, String(moderator._id), deleteReason, nowIso, String(comment._id)]
          });
          if ((claim.rowsAffected || 0) === 1) {
            if (comment.post) {
              const parentPost = await Post.findById(comment.post);
              if (parentPost) {
                await Post.findByIdAndUpdate(comment.post, {
                  $set: { repliesCount: Math.max(0, (Number(parentPost.repliesCount) || 0) - 1) }
                });
              }
            }
            if (comment.author) {
              const authorId = typeof comment.author === 'object' ? comment.author._id : comment.author;
              const { sendNotification } = require('./notificationController');
              await sendNotification({
                recipient: authorId,
                sender: moderator._id,
                type: 'announcement',
                message: `Your comment was removed after review. Reason: ${deleteReason}`
              }).catch(() => {});
            }
          }
        }
      } else if (report.contentType === 'material') {
        const mat = await Material.findById(report.contentId);
        if (mat) {
          const claim = await db.execute({
            sql: `UPDATE materials
                  SET data = json_set(data, '$.isDeleted', json('true'), '$.deletedAt', ?, '$.deletedBy', ?, '$.deleteReason', ?),
                      updated_at = ?
                  WHERE id = ? AND COALESCE(json_extract(data, '$.isDeleted'), 0) != 1`,
            args: [nowIso, String(moderator._id), deleteReason, nowIso, String(mat._id)]
          });
          if ((claim.rowsAffected || 0) === 1 && mat.uploader) {
            const uploaderId = typeof mat.uploader === 'object' ? mat.uploader._id : mat.uploader;
            const uploaderDoc = uploaderId ? await User.findById(uploaderId) : null;
            if (uploaderDoc) {
              await User.findByIdAndUpdate(uploaderId, {
                $set: { 'stats.materialsCount': Math.max(0, (Number(uploaderDoc.stats?.materialsCount) || 0) - 1) }
              });
            }
            const { sendNotification } = require('./notificationController');
            await sendNotification({
              recipient: uploaderId,
              sender: moderator._id,
              type: 'announcement',
              message: `Your uploaded material was removed after review. Reason: ${deleteReason}`
            }).catch(() => {});
          }
        }
      }
    } else if (resolutionAction === 'user_suspended' && suspendTarget) {
      await db.execute({
        sql: `UPDATE users SET data = json_set(data, '$.isSuspended', json('true')), updated_at = ? WHERE id = ?`,
        args: [nowIso, String(suspendTarget._id)]
      });
    }

    report.status = status;
    report.resolutionAction = resolutionAction;
    report.resolutionNotes = cleanNotes;
    report.resolvedBy = moderator._id;
    report.resolvedAt = new Date(nowIso);

    await recordAudit({
      actor: moderator,
      action: `report_${status}`,
      targetType: report.contentType,
      targetId: report.contentId,
      summary: `Report ${status} (${resolutionAction}) on ${report.contentType}`
    });

    return res.status(200).json({
      success: true,
      message: `Report marked as ${status}.`,
      report: report.toSafeReport()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Bulk Resolve or Dismiss Reports
 * POST /api/reports/bulk
 */
async function bulkResolveReports(req, res, next) {
  try {
    const { ids, status = 'dismissed', resolutionAction = 'none' } = req.body || {};
    if (!['resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid report status.' });
    }
    if (!['none', 'content_removed'].includes(resolutionAction)) {
      return res.status(400).json({ success: false, message: 'Invalid bulk resolution action.' });
    }
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one report.' });
    }
    const db = getTursoClient();
    const uniqueIds = [...new Set(ids.map(String))].slice(0, 50);
    let processed = 0;
    let skipped = 0;

    for (const id of uniqueIds) {
      const report = await Report.findById(id);
      if (!report || report.status !== 'pending') {
        skipped += 1;
        continue;
      }
      if (resolutionAction === 'content_removed' && !['post', 'comment', 'material'].includes(report.contentType)) {
        skipped += 1;
        continue;
      }
      const nowIso = new Date().toISOString();
      const deleteReason = `Removed via bulk report resolution (${report.reason || 'policy violation'}).`;
      const reportClaim = await db.execute({
        sql: `UPDATE reports
              SET data = json_set(data, '$.status', ?, '$.resolutionAction', ?, '$.resolvedBy', ?, '$.resolvedAt', ?),
                  updated_at = ?
              WHERE id = ? AND json_extract(data, '$.status') = 'pending'`,
        args: [status, resolutionAction, String(req.user._id), nowIso, nowIso, String(report._id)]
      });
      if ((reportClaim.rowsAffected || 0) !== 1) {
        skipped += 1;
        continue;
      }
      if (resolutionAction === 'content_removed') {
        if (report.contentType === 'post') {
          const post = await Post.findById(report.contentId);
          if (post) {
            const claim = await db.execute({
              sql: `UPDATE posts
                    SET data = json_set(data, '$.isDeleted', json('true'), '$.deletedAt', ?, '$.deletedBy', ?, '$.deleteReason', ?),
                        updated_at = ?
                    WHERE id = ? AND COALESCE(json_extract(data, '$.isDeleted'), 0) != 1`,
              args: [nowIso, String(req.user._id), deleteReason, nowIso, String(post._id)]
            });
            if ((claim.rowsAffected || 0) === 1 && post.author) {
              const authorId = typeof post.author === 'object' ? post.author._id : post.author;
              const authorDoc = authorId ? await User.findById(authorId) : null;
              if (authorDoc) {
                await User.findByIdAndUpdate(authorId, {
                  $set: { 'stats.postsCount': Math.max(0, (Number(authorDoc.stats?.postsCount) || 0) - 1) }
                });
              }
            }
          }
        } else if (report.contentType === 'comment') {
          const comment = await Comment.findById(report.contentId);
          if (comment) {
            const claim = await db.execute({
              sql: `UPDATE comments
                    SET data = json_set(data, '$.isDeleted', json('true'), '$.deletedAt', ?, '$.deletedBy', ?, '$.deleteReason', ?),
                        updated_at = ?
                    WHERE id = ? AND COALESCE(json_extract(data, '$.isDeleted'), 0) != 1`,
              args: [nowIso, String(req.user._id), deleteReason, nowIso, String(comment._id)]
            });
            if ((claim.rowsAffected || 0) === 1 && comment.post) {
              const parentPost = await Post.findById(comment.post);
              if (parentPost) {
                await Post.findByIdAndUpdate(comment.post, {
                  $set: { repliesCount: Math.max(0, (Number(parentPost.repliesCount) || 0) - 1) }
                });
              }
            }
          }
        } else if (report.contentType === 'material') {
          const mat = await Material.findById(report.contentId);
          if (mat) {
            const claim = await db.execute({
              sql: `UPDATE materials
                    SET data = json_set(data, '$.isDeleted', json('true'), '$.deletedAt', ?, '$.deletedBy', ?, '$.deleteReason', ?),
                        updated_at = ?
                    WHERE id = ? AND COALESCE(json_extract(data, '$.isDeleted'), 0) != 1`,
              args: [nowIso, String(req.user._id), deleteReason, nowIso, String(mat._id)]
            });
            if ((claim.rowsAffected || 0) === 1 && mat.uploader) {
              const uploaderId = typeof mat.uploader === 'object' ? mat.uploader._id : mat.uploader;
              const uploaderDoc = uploaderId ? await User.findById(uploaderId) : null;
              if (uploaderDoc) {
                await User.findByIdAndUpdate(uploaderId, {
                  $set: { 'stats.materialsCount': Math.max(0, (Number(uploaderDoc.stats?.materialsCount) || 0) - 1) }
                });
              }
            }
          }
        }
      }
      processed += 1;
    }

    await recordAudit({
      actor: req.user,
      action: 'reports_bulk_resolved',
      targetType: 'report',
      summary: `Bulk ${status} (${resolutionAction}): ${processed} processed, ${skipped} skipped`,
      meta: { processed, skipped }
    });

    return res.status(200).json({
      success: true,
      message: `${processed} report(s) updated${skipped ? ` (${skipped} skipped)` : ''}.`,
      processed,
      skipped
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createReport,
  getReports,
  resolveReport,
  bulkResolveReports
};
