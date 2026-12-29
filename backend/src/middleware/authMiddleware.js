const { verifyToken, isTokenRevoked } = require('../utils/token');
const User = require('../models/User');
const { getTursoClient } = require('../config/turso');

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Missing or invalid Authorization header.'
      });
    }

    const token = authHeader.split(' ')[1];
    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (jwtErr) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired session token.'
      });
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User account no longer exists.'
      });
    }

    if (user.isSuspended || user.isDeleted) {
      return res.status(403).json({
        success: false,
        message: 'Account has been suspended. Please contact moderation.'
      });
    }

    if (isTokenRevoked(decoded, user)) {
      return res.status(401).json({
        success: false,
        message: 'Your session was revoked by an administrator. Please sign in again.'
      });
    }

    // Throttled presence heartbeat (max once per 60s per user).
    // Uses targeted SQL json_set so it can never clobber concurrent profile/verification updates.
    const lastMs = user.lastActiveAt ? new Date(user.lastActiveAt).getTime() : 0;
    if (Date.now() - lastMs > 60 * 1000) {
      const nowIso = new Date().toISOString();
      try {
        const db = getTursoClient();
        await db.execute({
          sql: `UPDATE users SET data = json_set(data, '$.lastActiveAt', ?), updated_at = ? WHERE id = ?`,
          args: [nowIso, nowIso, String(user._id)]
        });
        user.lastActiveAt = new Date(nowIso);
      } catch (_) {
        // Non-fatal heartbeat failure
      }
    }
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

function requireNotMuted(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  if (req.user.role === 'admin' || req.user.isSuperAdmin) {
    return next();
  }
  if (req.user.mutedUntil) {
    const until = new Date(req.user.mutedUntil);
    if (until.getTime() > Date.now()) {
      return res.status(403).json({
        success: false,
        message: `Your account is temporarily muted until ${until.toLocaleString()}.`
      });
    }
  }
  return next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Insufficient privileges for this action.'
      });
    }

    next();
  };
}

function requireVerified(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required.'
    });
  }

  // Admin and moderators have elevated permissions
  if (
    req.user.role === 'admin' ||
    req.user.role === 'moderator' ||
    req.user.verificationStatus === 'verified'
  ) {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: 'Access restricted to verified UNILAG Pharmacy students.'
  });
}

function requireRolePermission(perm) {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
      }
      if (req.user.isSuperAdmin || req.user.role === 'admin') {
        return next();
      }
      const { hasRolePermission } = require('../services/systemSettingsService');
      const allowed = await hasRolePermission(req.user, perm);
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: This action is disabled for your role in System Settings.'
        });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  requireAuth,
  requireNotMuted,
  requireRole,
  requireRolePermission,
  requireVerified
};
