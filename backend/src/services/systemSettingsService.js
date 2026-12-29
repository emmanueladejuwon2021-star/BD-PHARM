const SystemSettings = require('../models/SystemSettings');

const DEFAULT_SETTINGS = {
  key: 'global',
  maintenanceMode: false,
  postingFreeze: false,
  uploadsFreeze: false,
  signupsFreeze: false,
  maintenanceMessage: 'BD-Pharm is undergoing brief maintenance. Please check back shortly.',
  automodEnabled: false,
  bannedWords: [],
  blockSpamLinks: false,
  rolePermissions: {
    moderator: {
      verifications: true,
      reports: true,
      content: true,
      vault: true,
      support: true,
      audit: true,
      usersEdit: false,
      announcements: false
    },
    pans_exec: {
      announcements: true,
      vaultVerify: true,
      verifications: false,
      reports: false
    },
    level_rep: {
      announcements: true,
      vaultVerify: true,
      verifications: false,
      reports: false
    }
  }
};

function normalizeRolePermissions(raw) {
  const result = {};
  for (const [role, defaults] of Object.entries(DEFAULT_SETTINGS.rolePermissions)) {
    const incoming = raw && typeof raw[role] === 'object' && raw[role] !== null ? raw[role] : {};
    result[role] = {};
    for (const [perm, defaultVal] of Object.entries(defaults)) {
      result[role][perm] = typeof incoming[perm] === 'boolean' ? incoming[perm] : defaultVal;
    }
  }
  return result;
}

function sanitizeRolePermissions(patch, current = {}) {
  const base = normalizeRolePermissions(current);
  if (!patch || typeof patch !== 'object') return base;
  for (const [role, defaults] of Object.entries(DEFAULT_SETTINGS.rolePermissions)) {
    if (!patch[role] || typeof patch[role] !== 'object') continue;
    for (const perm of Object.keys(defaults)) {
      if (patch[role][perm] !== undefined) {
        base[role][perm] = Boolean(patch[role][perm]);
      }
    }
  }
  return base;
}

async function getSystemSettings() {
  let doc = await SystemSettings.findOne({ key: 'global' });
  if (!doc) {
    doc = await SystemSettings.create({ ...DEFAULT_SETTINGS });
  }
  doc.rolePermissions = normalizeRolePermissions(doc.rolePermissions);
  return doc;
}

async function hasRolePermission(user, perm) {
  if (!user) return false;
  if (user.isSuperAdmin || user.role === 'admin') return true;
  const roleDefaults = DEFAULT_SETTINGS.rolePermissions[user.role];
  if (!roleDefaults || !(perm in roleDefaults)) return false;
  const settings = await getSystemSettings();
  return Boolean(settings.rolePermissions?.[user.role]?.[perm]);
}

const SPAM_LINK_PATTERNS = [
  /t\.me\//i,
  /bit\.ly\//i,
  /tinyurl\.com\//i,
  /chat\.whatsapp\.com\//i,
  /free[-_\s]?money|crypto[-_\s]?giveaway|airdrop/i
];

async function evaluateAutoMod(text = '') {
  const settings = await getSystemSettings();
  if (!settings.automodEnabled) return { flagged: false, reasons: [] };

  const content = String(text || '');
  const lower = content.toLowerCase();
  const reasons = [];

  for (const rawWord of settings.bannedWords || []) {
    const word = String(rawWord || '').trim().toLowerCase();
    if (word && lower.includes(word)) {
      reasons.push(`Contains restricted term: "${word}"`);
    }
  }

  if (settings.blockSpamLinks) {
    for (const pattern of SPAM_LINK_PATTERNS) {
      if (pattern.test(content)) {
        reasons.push('Contains blocked spam/invite link pattern');
        break;
      }
    }
  }

  return { flagged: reasons.length > 0, reasons };
}

module.exports = {
  DEFAULT_SETTINGS,
  normalizeRolePermissions,
  sanitizeRolePermissions,
  hasRolePermission,
  getSystemSettings,
  evaluateAutoMod
};
