const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const config = require('../src/config');
const { sanitizeValue } = require('../src/middleware/securityMiddleware');
const { hasValidFileSignature } = require('../src/middleware/uploadMiddleware');
const { TTLCache } = require('../src/utils/cache');
const { generateToken, verifyToken } = require('../src/utils/token');

describe('Security & Scalability Hardening', () => {
  test('strips prototype-pollution and operator-injection keys recursively', () => {
    const dirty = JSON.parse(
      '{"name":"Alice","__proto__":{"polluted":true},"$ne":"admin","nested":{"constructor":"bad","$gt":0,"ok":"yes"}}'
    );
    const cleaned = sanitizeValue(dirty);
    expect(cleaned.name).toBe('Alice');
    expect(cleaned.nested.ok).toBe('yes');
    expect(Object.prototype.hasOwnProperty.call(cleaned, '$ne')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cleaned.nested, '$gt')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cleaned.nested, 'constructor')).toBe(false);
    expect(({}).polluted).toBeUndefined();
  });

  test('validates real file magic-byte signatures and blocks spoofed scripts', () => {
    const fakePng = Buffer.from('<script>alert(1)</script>');
    const realPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const realJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const realPdf = Buffer.from('%PDF-1.7\n...');
    const fakePdf = Buffer.from('<html><body>phish</body></html>');

    expect(hasValidFileSignature(fakePng, 'image/png')).toBe(false);
    expect(hasValidFileSignature(realPng, 'image/png')).toBe(true);
    expect(hasValidFileSignature(realJpg, 'image/jpeg')).toBe(true);
    expect(hasValidFileSignature(realPdf, 'application/pdf')).toBe(true);
    expect(hasValidFileSignature(fakePdf, 'application/pdf')).toBe(false);
  });

  test('pins HS256 on JWT verification and rejects forged/none-algorithm tokens', () => {
    const token = generateToken({
      _id: 'user-123',
      email: 'student@live.unilag.edu.ng',
      role: 'student',
      level: '400L',
      verificationStatus: 'verified'
    });
    const decoded = verifyToken(token);
    expect(decoded.id).toBe('user-123');

    // Forged unsigned "alg: none" token must be rejected
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ id: 'admin-1', role: 'admin' })).toString('base64url');
    expect(() => verifyToken(`${header}.${payload}.`)).toThrow();

    // Wrong algorithm / secret must be rejected
    const badToken = jwt.sign({ id: 'admin-1', role: 'admin' }, `${config.jwtSecret}-wrong`, {
      algorithm: 'HS384'
    });
    expect(() => verifyToken(badToken)).toThrow();
  });

  test('bounded TTLCache expires entries and evicts oldest entries cleanly', () => {
    const cache = new TTLCache({ maxEntries: 2, defaultTtlMs: 1500 });
    cache.set('a', 1);
    cache.set('b', 2);
    expect(cache.get('a')).toBe(1);
    // 'a' was just refreshed, so inserting 'c' should evict 'b'
    cache.set('c', 3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);

    cache.delByPrefix('c');
    expect(cache.get('c')).toBeUndefined();
  });

  test('exposes hardened HTTP security headers and hides x-powered-by', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['permissions-policy']).toBeDefined();
  });
});
