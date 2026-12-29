const jwt = require('jsonwebtoken');
const config = require('../config');

function generateToken(user) {
  const nowMs = Date.now();
  return jwt.sign(
    {
      id: user._id,
      email: user.email,
      role: user.role,
      level: user.level,
      verificationStatus: user.verificationStatus,
      iatMs: nowMs
    },
    config.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: config.jwtExpiresIn
    }
  );
}

function verifyToken(token) {
  return jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
}

function isTokenRevoked(decoded, user) {
  if (!user?.tokensRevokedAt || !decoded) return false;
  const revokedMs = new Date(user.tokensRevokedAt).getTime();
  if (!Number.isFinite(revokedMs)) return false;
  if (typeof decoded.iatMs === 'number' && Number.isFinite(decoded.iatMs)) {
    return decoded.iatMs < revokedMs;
  }
  if (typeof decoded.iat === 'number' && Number.isFinite(decoded.iat)) {
    return decoded.iat <= Math.floor(revokedMs / 1000);
  }
  return false;
}

module.exports = {
  generateToken,
  verifyToken,
  isTokenRevoked
};
