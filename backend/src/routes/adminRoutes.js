const express = require('express');
const {
  getAdminMetrics,
  getVerificationQueue,
  approveVerification,
  rejectVerification,
  bulkVerifications,
  listUsers,
  updateUserRole,
  toggleUserSuspension,
  getAuditLogs,
  sendBroadcast
} = require('../controllers/adminController');
const {
  createInvite,
  listInvites,
  revokeInvite,
  validateInvite,
  redeemInvite
} = require('../controllers/adminInviteController');
const { requireAuth, requireRole, requireRolePermission } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

// Staff metrics & verification review accessible to Admin and Moderator
router.get('/metrics', requireAuth, requireRole('admin', 'moderator'), getAdminMetrics);
router.get('/verifications', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('verifications'), getVerificationQueue);
router.post('/verifications/bulk', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('verifications'), bulkVerifications);
router.post('/verifications/:id/approve', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('verifications'), approveVerification);
router.post('/verifications/:id/reject', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('verifications'), rejectVerification);

// User account and role administration (Admin only)
router.get('/users', requireAuth, requireRole('admin', 'moderator'), listUsers);
router.patch('/users/:id/role', requireAuth, requireRole('admin'), updateUserRole);
router.patch('/users/:id/suspend', requireAuth, requireRole('admin'), toggleUserSuspension);

// One-time Admin Invite Links (WhatsApp-ready)
router.get('/invites', requireAuth, requireRole('admin'), listInvites);
router.post('/invites', requireAuth, requireRole('admin'), createInvite);
router.post('/invites/:id/revoke', requireAuth, requireRole('admin'), revokeInvite);
router.get('/invites/validate/:token', authLimiter, validateInvite);
router.post('/invites/redeem', authLimiter, redeemInvite);

const {
  createPasswordResetLink,
  listPasswordResetLinks,
  revokePasswordResetLink
} = require('../controllers/passwordResetController');

// One-time Password Reset Links (WhatsApp-ready)
router.get('/password-resets', requireAuth, requireRole('admin'), listPasswordResetLinks);
router.post('/password-resets', requireAuth, requireRole('admin'), createPasswordResetLink);
router.post('/password-resets/:id/revoke', requireAuth, requireRole('admin'), revokePasswordResetLink);

const {
  listAdminPosts,
  deleteAdminPost,
  listAdminComments,
  deleteAdminComment,
  listAdminMaterials,
  toggleVerifyAdminMaterial,
  deleteAdminMaterial,
  warnOrMuteUser,
  unmuteUser,
  getUserWarnings,
  notifyUserDirectly,
  listTrash,
  restoreTrashItem,
  revokeUserSessions,
  adminUpdateUserProfile,
  promoteCohortLevels,
  getAdminSettings,
  getPublicSystemStatus,
  updateAdminSettings,
  getAdminPointsOverview,
  adjustUserPoints,
  awardBadgeAdmin,
  toggleLeaderboardVisibility,
  getReportContext,
  exportAuditLogsCsv
} = require('../controllers/adminSystemsController');

// Public read-only system status (maintenance / freeze flags)
router.get('/system-status', getPublicSystemStatus);

// Audit logs & export + targeted broadcast
router.get('/audit-logs', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('audit'), getAuditLogs);
router.get('/audit-logs/export', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('audit'), exportAuditLogsCsv);
router.post('/broadcast', requireAuth, requireRole('admin'), sendBroadcast);

// 1. Content moderation (Posts & Comments)
router.get('/content/posts', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('content'), listAdminPosts);
router.delete('/content/posts/:id', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('content'), deleteAdminPost);
router.get('/content/comments', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('content'), listAdminComments);
router.delete('/content/comments/:id', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('content'), deleteAdminComment);

// 2. Vault moderation queue
router.get('/content/materials', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('vault'), listAdminMaterials);
router.post('/content/materials/:id/verify', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('vault'), toggleVerifyAdminMaterial);
router.delete('/content/materials/:id', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('vault'), deleteAdminMaterial);

// 4, 6, 7, 8, 9. User warnings, temp mute, direct notice, revoke sessions, edit profile, bulk promotion
router.get('/users/:id/warnings', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('content'), getUserWarnings);
router.post('/users/:id/warn', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('content'), warnOrMuteUser);
router.post('/users/:id/unmute', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('content'), unmuteUser);
router.post('/users/:id/notify', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('content'), notifyUserDirectly);
router.post('/users/:id/revoke-sessions', requireAuth, requireRole('admin'), revokeUserSessions);
router.patch('/users/:id/profile', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('usersEdit'), adminUpdateUserProfile);
router.post('/users/promote-levels', requireAuth, requireRole('admin'), promoteCohortLevels);
router.patch('/users/:id/leaderboard-visibility', requireAuth, requireRole('admin'), toggleLeaderboardVisibility);

// 5. Trash / Restore
router.get('/trash', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('content'), listTrash);
router.post('/trash/:type/:id/restore', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('content'), restoreTrashItem);

// 10, 11, 15. System settings (maintenance, freezes, automod, role permissions)
router.get('/settings', requireAuth, requireRole('admin'), getAdminSettings);
router.patch('/settings', requireAuth, requireRole('admin'), updateAdminSettings);

// 12. Points & leaderboard moderation
router.get('/points/overview', requireAuth, requireRole('admin'), getAdminPointsOverview);
router.post('/points/adjust', requireAuth, requireRole('admin'), adjustUserPoints);
router.post('/points/badge', requireAuth, requireRole('admin'), awardBadgeAdmin);

// 14. Reported DM / post context viewer
router.get('/reports/:reportId/context', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('reports'), getReportContext);

module.exports = router;
