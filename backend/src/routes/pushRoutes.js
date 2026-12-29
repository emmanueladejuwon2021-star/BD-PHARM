const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/rateLimitMiddleware');
const {
  getVapidPublicKey,
  subscribe,
  unsubscribe,
  sendTestPush
} = require('../controllers/pushController');

const router = express.Router();

router.get('/vapid-public-key', getVapidPublicKey);
router.post('/subscribe', requireAuth, subscribe);
router.post('/unsubscribe', requireAuth, unsubscribe);
router.post('/test', requireAuth, writeLimiter, sendTestPush);

module.exports = router;
