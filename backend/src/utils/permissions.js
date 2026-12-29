/**
 * Shared role & Super Admin protection helpers.
 */

function isProtectedSuperAdmin(user) {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  const superEmail = String(process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  return Boolean(superEmail && String(user.email || '').trim().toLowerCase() === superEmail);
}

module.exports = {
  isProtectedSuperAdmin
};
