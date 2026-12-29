const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strip prototype-pollution keys and Mongo-style `$` operator keys
 * from untrusted request objects (body, query, params).
 */
function sanitizeValue(value, depth = 0) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (depth > 8) {
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      value[i] = sanitizeValue(value[i], depth + 1);
    }
    return value;
  }
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key) || key.startsWith('$') || key.includes('\0')) {
      delete value[key];
      continue;
    }
    value[key] = sanitizeValue(value[key], depth + 1);
  }
  return value;
}

function sanitizeRequest(req, _res, next) {
  if (req.body && typeof req.body === 'object') sanitizeValue(req.body);
  if (req.query && typeof req.query === 'object') sanitizeValue(req.query);
  if (req.params && typeof req.params === 'object') sanitizeValue(req.params);
  next();
}

function extraSecurityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

module.exports = {
  sanitizeValue,
  sanitizeRequest,
  extraSecurityHeaders
};
