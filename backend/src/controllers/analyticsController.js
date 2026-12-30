const User = require('../models/User');
const VerificationRequest = require('../models/VerificationRequest');
const Post = require('../models/Post');
const Material = require('../models/Material');
const Comment = require('../models/Comment');
const Like = require('../models/Like');
const ReLink = require('../models/ReLink');
const Bookmark = require('../models/Bookmark');
const Report = require('../models/Report');

const SERIES = {
  users: User,
  posts: Post,
  materials: Material,
  comments: Comment,
  likes: Like,
  relinks: ReLink,
  bookmarks: Bookmark,
  reports: Report,
  verifications: VerificationRequest
};

async function groupCount(Model, field, match = {}) {
  const rows = await Model.aggregate([
    { $match: match },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } }
  ]);
  const out = {};
  rows.forEach((r) => {
    out[r._id === null || r._id === undefined ? 'unknown' : String(r._id)] = r.count;
  });
  return out;
}

async function buildSummary() {
  const live = { isDeleted: { $ne: true } };
  const { sumExactUniqueViews } = require('../services/viewCountService');
  const [
    totalUsers, usersByRole, usersByVerification, suspendedUsers,
    verificationByStatus,
    totalPosts, postsByCategory, postAgg, livePostDocs,
    totalMaterials, materialsByType, materialAgg, liveMaterialDocs,
    comments, likes, relinks, bookmarks,
    reportsByStatus, reportsByReason
  ] = await Promise.all([
    User.countDocuments({ isDeleted: { $ne: true } }),
    groupCount(User, 'role', { isDeleted: { $ne: true } }),
    groupCount(User, 'verificationStatus', { isDeleted: { $ne: true } }),
    User.countDocuments({ isSuspended: true, isDeleted: { $ne: true } }),
    groupCount(VerificationRequest, 'status'),
    Post.countDocuments(live),
    groupCount(Post, 'category', live),
    Post.aggregate([
      { $match: live },
      { $group: { _id: null, likes: { $sum: '$likesCount' } } }
    ]),
    Post.find(live).select('_id'),
    Material.countDocuments(live),
    groupCount(Material, 'materialType', live),
    Material.aggregate([
      { $match: live },
      { $group: { _id: null, downloads: { $sum: '$downloadsCount' } } }
    ]),
    Material.find(live).select('_id'),
    Comment.countDocuments(live),
    Like.countDocuments({}),
    ReLink.countDocuments({}),
    Bookmark.countDocuments({}),
    groupCount(Report, 'status'),
    groupCount(Report, 'reason')
  ]);

  const [exactPostViews, exactMaterialViews] = await Promise.all([
    sumExactUniqueViews('post', livePostDocs.map((p) => p._id)),
    sumExactUniqueViews('material', liveMaterialDocs.map((m) => m._id))
  ]);

  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  return {
    generatedAt: new Date().toISOString(),
    users: { total: totalUsers, suspended: suspendedUsers, byRole: usersByRole, byVerificationStatus: usersByVerification },
    verification: { total: sum(verificationByStatus), byStatus: verificationByStatus },
    posts: {
      total: totalPosts,
      byCategory: postsByCategory,
      views: exactPostViews,
      likes: postAgg[0]?.likes || 0
    },
    materials: {
      total: totalMaterials,
      byType: materialsByType,
      downloads: materialAgg[0]?.downloads || 0,
      views: exactMaterialViews
    },
    engagement: { comments, likes, relinks, bookmarks },
    reports: { total: sum(reportsByStatus), byStatus: reportsByStatus, byReason: reportsByReason }
  };
}

function parseDays(raw) {
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) return 30;
  return Math.min(Math.max(n, 1), 365);
}

const LAGOS_OFFSET_MS = 60 * 60 * 1000;

async function buildTimeSeries(metric, days) {
  const Model = SERIES[metric];
  const nowLagos = new Date(Date.now() + LAGOS_OFFSET_MS);
  nowLagos.setUTCHours(0, 0, 0, 0);
  nowLagos.setUTCDate(nowLagos.getUTCDate() - (days - 1));
  const start = new Date(nowLagos.getTime() - LAGOS_OFFSET_MS);
  const docs = await Model.find({ createdAt: { $gte: start } }).select('createdAt');
  const map = new Map();
  for (const doc of docs) {
    if (!doc.createdAt) continue;
    const d = new Date(doc.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = new Date(d.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
    map.set(key, (map.get(key) || 0) + 1);
  }
  const points = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(nowLagos);
    d.setUTCDate(nowLagos.getUTCDate() + i);
    const key = d.toISOString().slice(0, 10);
    points.push({ date: key, count: map.get(key) || 0 });
  }
  return points;
}

exports.getSummary = async (req, res, next) => {
  try {
    res.json({ success: true, summary: await buildSummary() });
  } catch (e) {
    next(e);
  }
};

exports.getTimeSeries = async (req, res, next) => {
  try {
    const metric = req.query.metric || 'users';
    if (!SERIES[metric]) {
      return res.status(400).json({
        success: false,
        message: `Invalid metric. Use one of: ${Object.keys(SERIES).join(', ')}`
      });
    }
    const days = parseDays(req.query.days);
    const points = await buildTimeSeries(metric, days);
    res.json({ success: true, metric, days, points });
  } catch (e) {
    next(e);
  }
};

function csvCell(v) {
  let s = v === null || v === undefined ? '' : String(v);
  // Neutralise spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows) {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

exports.exportCsv = async (req, res, next) => {
  try {
    const dataset = req.query.dataset || 'summary';
    let rows;
    if (dataset === 'summary') {
      const s = await buildSummary();
      rows = [['section', 'metric', 'value']];
      const walk = (section, prefix, obj) => {
        Object.entries(obj).forEach(([k, v]) => {
          if (v && typeof v === 'object') walk(section, `${prefix}${k}.`, v);
          else if (k !== 'generatedAt') rows.push([section, `${prefix}${k}`, v]);
        });
      };
      ['users', 'verification', 'posts', 'materials', 'engagement', 'reports'].forEach((sec) =>
        walk(sec, '', s[sec])
      );
    } else if (SERIES[dataset]) {
      const points = await buildTimeSeries(dataset, parseDays(req.query.days));
      rows = [['date', dataset], ...points.map((p) => [p.date, p.count])];
    } else {
      return res.status(400).json({
        success: false,
        message: `Invalid dataset. Use summary or one of: ${Object.keys(SERIES).join(', ')}`
      });
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bdpharm-${dataset}.csv"`);
    res.send(toCsv(rows));
  } catch (e) {
    next(e);
  }
};

exports._toCsv = toCsv;
