const crypto = require('crypto');
const PasswordReset = require('../models/PasswordReset');
const User = require('../models/User');
const SupportTicket = require('../models/SupportTicket');
const { recordAudit } = require('../services/auditService');
const { getTursoClient } = require('../config/turso');
const config = require('../config');

const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_PASSWORD_LENGTH = 128;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

function isExpired(expiresAt) {
  const expMs = new Date(expiresAt).getTime();
  return !Number.isFinite(expMs) || expMs < Date.now();
}

function getBaseOrigin(req) {
  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin.trim().replace(/\/$/, '') : '';
  if (origin && config.allowedOrigins.includes(origin)) {
    return origin;
  }
  if (origin && config.env !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return origin;
  }
  return (config.clientUrl || 'https://bdpharm.vercel.app').replace(/\/$/, '');
}

/**
 * Admin generates a secure, single-use, 1-hour password reset link (WhatsApp-ready)
 * POST /api/admin/password-resets
 * Body: { userId, ticketId? }
 */
async function createPasswordResetLink(req, res, next) {
  try {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const ticketId = typeof req.body?.ticketId === 'string' ? req.body.ticketId.trim() : '';

    if (!userId) {
      return res.status(400).json({ success: false, message: 'Target student userId is required.' });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser || targetUser.isDeleted) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }

    // Atomically revoke any previous unused reset links for this user so only the latest link works
    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    await db.execute({
      sql: `UPDATE password_resets
            SET data = json_set(data, '$.revokedAt', ?), updated_at = ?
            WHERE json_extract(data, '$.user') = ?
              AND json_extract(data, '$.usedAt') IS NULL
              AND json_extract(data, '$.revokedAt') IS NULL`,
      args: [nowIso, nowIso, String(targetUser._id)]
    });

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TTL_MS);

    await PasswordReset.create({
      user: String(targetUser._id),
      ticketId: ticketId || null,
      tokenHash,
      createdBy: String(req.user._id),
      expiresAt,
      usedAt: null,
      revokedAt: null
    });

    const resetUrl = `${getBaseOrigin(req)}/#reset-password=${encodeURIComponent(rawToken)}`;
    const studentName = targetUser.fullName || 'there';
    const whatsappMessage =
      `Hi ${studentName}, here is your one-time BD-Pharm password reset link.\n\n` +
      `It expires in 1 hour and can only be used once:\n${resetUrl}\n\n` +
      `If you did not request this, please ignore this message.`;

    await recordAudit({
      actor: req.user,
      action: 'password_reset_link_created',
      targetType: 'User',
      targetId: targetUser._id,
      summary: `Created password reset link for ${targetUser.fullName || targetUser.email}`,
      meta: {
        ticketId: ticketId || null,
        expiresAt: expiresAt.toISOString(),
        targetEmail: targetUser.email
      }
    });

    return res.status(201).json({
      success: true,
      resetUrl,
      expiresAt,
      whatsappMessage,
      user: {
        _id: targetUser._id,
        fullName: targetUser.fullName,
        email: targetUser.email,
        matricNumber: targetUser.matricNumber
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Validate a one-time reset token before showing the new password form
 * GET /api/auth/reset-password/:token
 */
async function validatePasswordResetToken(req, res, next) {
  try {
    const rawToken = typeof req.params?.token === 'string' ? req.params.token.trim() : '';
    if (!rawToken || rawToken.length < 20) {
      return res.status(400).json({ valid: false, message: 'Invalid password reset link.' });
    }

    const record = await PasswordReset.findOne({ tokenHash: hashToken(rawToken) });
    if (!record) {
      return res.status(404).json({ valid: false, message: 'This password reset link is invalid.' });
    }
    if (record.usedAt) {
      return res.status(410).json({ valid: false, message: 'This password reset link has already been used.' });
    }
    if (record.revokedAt) {
      return res.status(410).json({ valid: false, message: 'This password reset link was replaced by a newer one.' });
    }
    if (isExpired(record.expiresAt)) {
      return res.status(410).json({ valid: false, message: 'This password reset link has expired. Request a new one from the login screen.' });
    }

    const user = await User.findById(record.user);
    if (!user || user.isDeleted) {
      return res.status(404).json({ valid: false, message: 'Account no longer exists.' });
    }
    if (user.isSuspended) {
      return res.status(403).json({ valid: false, message: 'This account is suspended. Please contact moderation.' });
    }

    return res.status(200).json({
      valid: true,
      fullName: user.fullName || 'Pharmacy Student',
      expiresAt: record.expiresAt
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Consume a one-time reset token and set a brand-new password
 * POST /api/auth/reset-password/:token
 * Body: { password, confirmPassword }
 */
async function consumePasswordResetToken(req, res, next) {
  try {
    const rawToken = typeof req.params?.token === 'string' ? req.params.token.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : password;

    if (!rawToken || rawToken.length < 20) {
      return res.status(400).json({ success: false, message: 'Invalid password reset link.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'New password must be at least 8 characters long.' });
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      return res.status(400).json({ success: false, message: `New password must be at most ${MAX_PASSWORD_LENGTH} characters long.` });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'Passwords do not match.' });
    }

    const record = await PasswordReset.findOne({ tokenHash: hashToken(rawToken) });
    if (!record) {
      return res.status(404).json({ success: false, message: 'This password reset link is invalid.' });
    }
    if (record.usedAt) {
      return res.status(410).json({ success: false, message: 'This password reset link has already been used.' });
    }
    if (record.revokedAt) {
      return res.status(410).json({ success: false, message: 'This password reset link was replaced by a newer one.' });
    }
    if (isExpired(record.expiresAt)) {
      return res.status(410).json({ success: false, message: 'This password reset link has expired. Please request a new one.' });
    }

    const user = await User.findById(record.user).select('+password');
    if (!user || user.isDeleted) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }
    if (user.isSuspended) {
      return res.status(403).json({ success: false, message: 'This account is suspended. Please contact moderation.' });
    }

    // Atomically claim the one-time reset token before changing the password
    const claimIso = new Date().toISOString();
    const db = getTursoClient();
    const claimRes = await db.execute({
      sql: `UPDATE password_resets
            SET data = json_set(data, '$.usedAt', ?), updated_at = ?
            WHERE id = ?
              AND json_extract(data, '$.usedAt') IS NULL
              AND json_extract(data, '$.revokedAt') IS NULL`,
      args: [claimIso, claimIso, String(record._id)]
    });
    if (!claimRes || Number(claimRes.rowsAffected || 0) !== 1) {
      return res.status(410).json({ success: false, message: 'This password reset link has already been used or revoked.' });
    }

    try {
      user.password = password;
      user.tokensRevokedAt = new Date();
      await user.save();
    } catch (saveErr) {
      await db.execute({
        sql: `UPDATE password_resets
              SET data = json_set(data, '$.usedAt', NULL), updated_at = ?
              WHERE id = ?
                AND json_extract(data, '$.usedAt') = ?`,
        args: [new Date().toISOString(), String(record._id), claimIso]
      }).catch(() => {});
      throw saveErr;
    }

    await recordAudit({
      actor: user,
      action: 'password_reset_link_consumed',
      targetType: 'User',
      targetId: user._id,
      summary: `Password reset completed via one-time link for ${user.fullName || user.email}`,
      meta: { resetId: record._id, ticketId: record.ticketId || null }
    });

    // Auto-resolve the linked support ticket if one exists
    if (record.ticketId) {
      await SupportTicket.findByIdAndUpdate(record.ticketId, {
        $set: {
          status: 'resolved',
          adminResponse: 'Password reset link was used successfully by the student.'
        }
      }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      message: 'Your password has been reset! You can now sign in with your new password.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List recent password reset links (metadata only - never returns raw tokens or hashes)
 * GET /api/admin/password-resets
 */
async function listPasswordResetLinks(req, res, next) {
  try {
    const records = await PasswordReset.find().sort({ createdAt: -1 }).limit(30);
    const items = await Promise.all(
      (records || []).map(async (r) => {
        const u = await User.findById(r.user).catch(() => null);
        let status = 'active';
        if (r.usedAt) status = 'used';
        else if (r.revokedAt) status = 'revoked';
        else if (isExpired(r.expiresAt)) status = 'expired';
        return {
          _id: r._id,
          userId: r.user,
          userName: u?.fullName || 'Unknown Student',
          userEmail: u?.email || '',
          ticketId: r.ticketId || null,
          status,
          expiresAt: r.expiresAt,
          usedAt: r.usedAt || null,
          revokedAt: r.revokedAt || null,
          createdAt: r.createdAt
        };
      })
    );
    return res.status(200).json({ success: true, resets: items });
  } catch (error) {
    next(error);
  }
}

/**
 * Revoke an active unused password reset link
 * POST /api/admin/password-resets/:id/revoke
 */
async function revokePasswordResetLink(req, res, next) {
  try {
    const record = await PasswordReset.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ success: false, message: 'Reset link record not found.' });
    }
    if (record.usedAt) {
      return res.status(409).json({ success: false, message: 'This link has already been used.' });
    }
    if (record.revokedAt) {
      return res.status(400).json({ success: false, message: 'This link is already revoked.' });
    }

    const nowIso = new Date().toISOString();
    const db = getTursoClient();
    const upd = await db.execute({
      sql: `UPDATE password_resets
            SET data = json_set(data, '$.revokedAt', ?), updated_at = ?
            WHERE id = ?
              AND json_extract(data, '$.usedAt') IS NULL
              AND json_extract(data, '$.revokedAt') IS NULL`,
      args: [nowIso, nowIso, String(record._id)]
    });
    if (!upd || Number(upd.rowsAffected || 0) !== 1) {
      return res.status(409).json({ success: false, message: 'This link has already been used or revoked.' });
    }

    await recordAudit({
      actor: req.user,
      action: 'password_reset_link_revoked',
      targetType: 'User',
      targetId: record.user,
      summary: `Revoked password reset link ${record._id}`,
      meta: { resetId: record._id }
    });

    return res.status(200).json({ success: true, message: 'Password reset link revoked.' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createPasswordResetLink,
  listPasswordResetLinks,
  revokePasswordResetLink,
  validatePasswordResetToken,
  consumePasswordResetToken
};
