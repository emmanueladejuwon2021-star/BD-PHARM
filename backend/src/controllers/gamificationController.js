const PointTransaction = require('../models/PointTransaction');
const UserBadge = require('../models/UserBadge');
const { getTotalPoints, BADGES } = require('../services/pointsService');

const LEVELS = ['200L', '300L', '400L', '500L', '600L'];

const LAGOS_OFFSET_MS = 60 * 60 * 1000;

function startOfWeek(d = new Date()) {
  const lagos = new Date(d.getTime() + LAGOS_OFFSET_MS);
  const day = (lagos.getUTCDay() + 6) % 7; // Monday start in Africa/Lagos
  lagos.setUTCHours(0, 0, 0, 0);
  lagos.setUTCDate(lagos.getUTCDate() - day);
  return new Date(lagos.getTime() - LAGOS_OFFSET_MS);
}

async function getMyGamification(req, res, next) {
  try {
    const total = await getTotalPoints(req.user._id);
    const earned = await UserBadge.find({ user: req.user._id });
    const earnedMap = new Map(earned.map((e) => [e.badge, e.createdAt]));
    const badges = BADGES.map((b) => ({
      key: b.key,
      name: b.name,
      description: b.description,
      earned: earnedMap.has(b.key),
      earnedAt: earnedMap.get(b.key) || null
    }));
    const historyLimit = Math.min(Math.max(parseInt(req.query.historyLimit, 10) || 15, 1), 50);
    const [recent, recentTotal] = await Promise.all([
      PointTransaction.find({ user: req.user._id })
        .sort({ createdAt: -1 })
        .limit(historyLimit)
        .select('action points createdAt'),
      PointTransaction.countDocuments({ user: req.user._id })
    ]);
    return res.status(200).json({
      success: true,
      totalPoints: total,
      badges,
      recent,
      recentTotal
    });
  } catch (error) {
    next(error);
  }
}

async function getLeaderboard(req, res, next) {
  try {
    if (req.query.period && !['weekly', 'all-time'].includes(req.query.period)) {
      return res.status(400).json({ success: false, message: 'period must be weekly or all-time.' });
    }
    const period = req.query.period === 'weekly' ? 'weekly' : 'all-time';
    const level = req.query.level;
    if (level && !LEVELS.includes(level)) {
      return res.status(400).json({ success: false, message: 'Invalid level.' });
    }
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

    const weekStartMs = period === 'weekly' ? startOfWeek().getTime() : 0;
    const txRows = await PointTransaction.find({}).select('user points createdAt');

    const totalsByUser = new Map();
    for (const row of txRows) {
      if (period === 'weekly') {
        const ts = row.createdAt ? new Date(row.createdAt).getTime() : 0;
        if (!ts || ts < weekStartMs) continue;
      }
      const uid = String(row.user || '');
      if (!uid) continue;
      totalsByUser.set(uid, (totalsByUser.get(uid) || 0) + (Number(row.points) || 0));
    }

    const userIds = Array.from(totalsByUser.keys());
    const User = require('../models/User');
    const users = userIds.length > 0 ? await User.find({ _id: { $in: userIds } }) : [];
    const userById = new Map(users.map((u) => [String(u._id || u.id), u]));

    const all = userIds
      .map((uid) => {
        const u = userById.get(uid);
        const points = totalsByUser.get(uid) || 0;
        if (!u || points <= 0) return null;
        if (u.hideFromLeaderboard || u.isSuspended) return null;
        if (level && u.level !== level) return null;
        return { _id: uid, u, points };
      })
      .filter(Boolean)
      .sort((a, b) => (b.points - a.points) || String(a._id).localeCompare(String(b._id)));

    const entries = all.slice(0, limit).map((r, i) => ({
      rank: i + 1,
      userId: r._id,
      fullName: r.u.fullName,
      level: r.u.level,
      department: r.u.department,
      avatar: r.u.avatar || null,
      points: r.points
    }));
    const idx = all.findIndex((r) => String(r._id) === String(req.user._id));
    const me = idx >= 0 ? { rank: idx + 1, points: all[idx].points } : null;

    return res.status(200).json({ success: true, period, level: level || null, entries, me });
  } catch (error) {
    next(error);
  }
}

module.exports = { getMyGamification, getLeaderboard, startOfWeek };
