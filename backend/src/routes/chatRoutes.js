const express = require('express');
const { requireAuth, requireVerified, requireNotMuted } = require('../middleware/authMiddleware');
const c = require('../controllers/chatController');

const router = express.Router();
router.use(requireAuth, requireVerified);

router.get('/conversations', c.listConversations);
router.post('/conversations', requireNotMuted, c.getOrCreateConversation);
router.delete('/conversations/:id', c.deleteConversation);
router.get('/conversations/:id/messages', c.getMessages);
router.post('/conversations/:id/messages', requireNotMuted, c.sendMessage);
router.patch('/conversations/:id/wallpaper', c.updateWallpaper);
router.post('/conversations/:id/typing', requireNotMuted, c.setTyping);

router.get('/unread-count', c.getUnreadMessagesCount);
router.patch('/:messageId', requireNotMuted, c.editMessage);
router.delete('/:messageId', c.deleteMessage);

module.exports = router;
