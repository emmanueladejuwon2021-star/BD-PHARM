const request = require('supertest');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const app = require('../src/app');
const vercelHandler = require('../../api/index');
const { errorHandler } = require('../src/middleware/errorHandler');
const Post = require('../src/models/Post');
const PostView = require('../src/models/PostView');
const { recordUniqueView, getUniqueViewCountMap } = require('../src/services/viewCountService');

function makeMockRes() {
  const res = {
    statusCode: 200,
    headersSent: false,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      this.headersSent = true;
      return this;
    }
  };
  return res;
}

describe('Permanent Safeguards: Views, Vercel Runtime, and Sign-up Errors', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_safeguards';
    await connectDatabase(':memory:');
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  describe('Unique view count deduplication (no inflation)', () => {
    it('deduplicates repeated views from the same user and caps at unique viewers', async () => {
      const post = await Post.create({
        author: 'u_author',
        content: 'Permanent view test post',
        viewsCount: 25 // Simulate legacy inflated count
      });

      // Same user views 10 times
      for (let i = 0; i < 10; i++) {
        await recordUniqueView({
          entityType: 'post',
          entityId: post._id,
          viewerId: 'u_1',
          model: Post
        });
      }

      const afterOneUser = await Post.findById(post._id);
      expect(afterOneUser.viewsCount).toBe(1);

      // Concurrent views from u_2
      await Promise.all(
        Array.from({ length: 8 }, () =>
          recordUniqueView({
            entityType: 'post',
            entityId: post._id,
            viewerId: 'u_2',
            model: Post
          })
        )
      );

      // Total of 4 unique users each viewing repeatedly
      for (const uid of ['u_3', 'u_4', 'u_1', 'u_2', 'u_3', 'u_4']) {
        await recordUniqueView({
          entityType: 'post',
          entityId: post._id,
          viewerId: uid,
          model: Post
        });
      }

      const finalPost = await Post.findById(post._id);
      expect(finalPost.viewsCount).toBe(4);

      const map = await getUniqueViewCountMap('post', [post._id]);
      expect(map.get(String(post._id))).toBe(4);
    });

    it('keeps post, material, and announcement view keys isolated', async () => {
      const sharedId = 'shared_123';
      await recordUniqueView({ entityType: 'post', entityId: sharedId, viewerId: 'u_a' });
      await recordUniqueView({ entityType: 'material', entityId: sharedId, viewerId: 'u_b' });
      await recordUniqueView({ entityType: 'announcement', entityId: sharedId, viewerId: 'u_c' });

      const postMap = await getUniqueViewCountMap('post', [sharedId]);
      const matMap = await getUniqueViewCountMap('material', [sharedId]);
      const annMap = await getUniqueViewCountMap('announcement', [sharedId]);

      expect(postMap.get(sharedId)).toBe(1);
      expect(matMap.get(sharedId)).toBe(1);
      expect(annMap.get(sharedId)).toBe(1);
      expect(await PostView.countDocuments({ post: sharedId })).toBe(1);
      expect(await PostView.countDocuments({ post: `mat_${sharedId}` })).toBe(1);
      expect(await PostView.countDocuments({ post: `ann_${sharedId}` })).toBe(1);
    });

    it('does not inflate when viewerId is missing/anonymous', async () => {
      const post = await Post.create({
        author: 'u_author',
        content: 'Anon view test post',
        viewsCount: 0
      });
      const res = await recordUniqueView({
        entityType: 'post',
        entityId: post._id,
        viewerId: null,
        model: Post
      });
      expect(res.counted).toBe(false);
      expect(res.viewsCount).toBe(0);
    });
  });

  describe('errorHandler prevents misleading 500 Internal Server Errors', () => {
    const req = { method: 'POST', originalUrl: '/api/auth/register' };

    it('maps entity.too.large to 413', () => {
      const res = makeMockRes();
      const err = Object.assign(new Error('request entity too large'), { type: 'entity.too.large', status: 413 });
      errorHandler(err, req, res, () => {});
      expect(res.statusCode).toBe(413);
      expect(res.body.success).toBe(false);
    });

    it('maps malformed JSON SyntaxError to 400', () => {
      const res = makeMockRes();
      const err = Object.assign(new SyntaxError('Unexpected token'), { status: 400, body: '{bad' });
      errorHandler(err, req, res, () => {});
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/Invalid JSON/i);
    });

    it('maps SQLITE_CONSTRAINT / UNIQUE constraint errors to 409', () => {
      const res = makeMockRes();
      const err = Object.assign(new Error('UNIQUE constraint failed: users.email'), { code: 'SQLITE_CONSTRAINT' });
      errorHandler(err, req, res, () => {});
      expect(res.statusCode).toBe(409);
      expect(res.body.success).toBe(false);
    });

    it('maps SQLITE_BUSY to 503', () => {
      const res = makeMockRes();
      const err = Object.assign(new Error('database is locked'), { code: 'SQLITE_BUSY' });
      errorHandler(err, req, res, () => {});
      expect(res.statusCode).toBe(503);
      expect(res.body.success).toBe(false);
    });

    it('maps TokenExpiredError to 401', () => {
      const res = makeMockRes();
      const err = new Error('jwt expired');
      err.name = 'TokenExpiredError';
      errorHandler(err, req, res, () => {});
      expect(res.statusCode).toBe(401);
      expect(res.body.message).toMatch(/expired/i);
    });
  });

  describe('Sign-up and Vercel entrypoint hardening', () => {
    it('api/index.js loads cleanly as a function', () => {
      expect(typeof vercelHandler).toBe('function');
    });

    it('POST /api/auth/register returns 400 (never 500) on empty payload', async () => {
      const res = await request(app).post('/api/auth/register').send({});
      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('POST /api/auth/register returns 400 (never 500) on malformed JSON', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .set('Content-Type', 'application/json')
        .send('{"email": "broken');
      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Activity Notifications Modal & Profile persistence safeguards', () => {
    it('GET /api/notifications returns 200 with unread default and marks read cleanly', async () => {
      const User = require('../src/models/User');
      const Notification = require('../src/models/Notification');
      const { generateToken } = require('../src/utils/token');

      const u = await User.create({
        fullName: 'Notif Test User',
        email: 'notif_safe@live.unilag.edu.ng',
        matricNumber: '190809888',
        level: '300L',
        password: 'Password123!',
        verificationStatus: 'verified'
      });
      const token = generateToken(u);

      const n = await Notification.create({
        recipient: u._id,
        sender: u._id,
        type: 'like',
        message: 'Liked your post'
      });

      const listRes = await request(app)
        .get('/api/notifications?page=1&limit=20')
        .set('Authorization', `Bearer ${token}`);
      expect(listRes.statusCode).toBe(200);
      expect(listRes.body.success).toBe(true);
      expect(listRes.body.unreadCount).toBeGreaterThanOrEqual(1);
      expect(listRes.body.notifications[0].isRead).toBe(false);

      const unreadRes = await request(app)
        .get('/api/notifications?page=1&limit=20&unreadOnly=true')
        .set('Authorization', `Bearer ${token}`);
      expect(unreadRes.statusCode).toBe(200);
      expect(unreadRes.body.notifications.length).toBeGreaterThanOrEqual(1);

      const readRes = await request(app)
        .patch(`/api/notifications/${n._id}/read`)
        .set('Authorization', `Bearer ${token}`);
      expect(readRes.statusCode).toBe(200);
      expect(readRes.body.notification.isRead).toBe(true);
    });
  });
});
