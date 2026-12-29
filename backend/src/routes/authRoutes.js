const express = require('express');
const { register, login, getMe, changePassword, requestPasswordReset, deleteMyAccount } = require('../controllers/authController');
const { validatePasswordResetToken, consumePasswordResetToken } = require('../controllers/passwordResetController');
const { requireAuth } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/forgot-password', authLimiter, requestPasswordReset);
router.get('/reset-password/:token', authLimiter, validatePasswordResetToken);
router.post('/reset-password/:token', authLimiter, consumePasswordResetToken);
router.get('/me', requireAuth, getMe);
router.post('/change-password', requireAuth, changePassword);
router.delete('/me', requireAuth, deleteMyAccount);

module.exports = router;
