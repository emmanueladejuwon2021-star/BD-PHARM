const express = require('express');
const {
  createReport,
  getReports,
  resolveReport,
  bulkResolveReports
} = require('../controllers/reportController');
const { requireAuth, requireRole, requireRolePermission, requireVerified } = require('../middleware/authMiddleware');

const router = express.Router();

// Only verified pharmacy students (200L-600L) can submit a report
router.post('/', requireAuth, requireVerified, createReport);

// Only Admins and Moderators (with reports permission) can view and resolve reports
router.get('/', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('reports'), getReports);
router.post('/bulk', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('reports'), bulkResolveReports);
router.patch('/:id/resolve', requireAuth, requireRole('admin', 'moderator'), requireRolePermission('reports'), resolveReport);

module.exports = router;
