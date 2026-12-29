const PostView = require('../models/PostView');

const VIEW_KEY_PREFIX = {
  post: '',
  material: 'mat_',
  announcement: 'ann_'
};

/**
 * Build a namespaced PostView key so posts, materials, and announcements
 * can never collide in the PostView table.
 */
function normalizeViewKey(entityType, entityId) {
  const prefix = VIEW_KEY_PREFIX[entityType];
  if (prefix === undefined) {
    throw new Error(`Unsupported view entityType: ${entityType}`);
  }
  return `${prefix}${String(entityId)}`;
}

/**
 * Build a deterministic primary key for a (entity, viewer) pair so concurrent
 * requests can never insert duplicate rows for the same viewer.
 */
function buildViewRecordId(entityType, entityId, viewerId) {
  return `${normalizeViewKey(entityType, entityId)}__${String(viewerId)}`;
}

/**
 * Record an honest, race-proof unique view for a post, material, or announcement.
 * - Ignores anonymous / missing viewerId (never inflates blindly).
 * - Uses deterministic `_id` so parallel requests from the same user collapse to 1 row.
 * - Computes exact distinct viewer count directly from PostView and self-heals `viewsCount` on the model.
 */
async function recordUniqueView({ entityType = 'post', entityId, viewerId, model }) {
  const viewKey = normalizeViewKey(entityType, entityId);
  const vid = viewerId ? String(viewerId).trim() : '';
  let counted = false;

  if (vid) {
    const viewId = `${viewKey}__${vid}`;
    const existing =
      (await PostView.findById(viewId)) ||
      (await PostView.findOne({ post: viewKey, viewer: vid }));
    if (!existing) {
      try {
        await PostView.create({ _id: viewId, post: viewKey, viewer: vid });
        counted = true;
      } catch (_) {
        // Ignore duplicate key race from concurrent requests for the same viewer
      }
    }
  }

  const rows = await PostView.find({ post: viewKey }).select('viewer');
  const uniqueCount = new Set(rows.map((r) => String(r.viewer))).size;

  if (model && entityId) {
    const TABLE_MAP = { post: 'posts', material: 'materials', announcement: 'announcements' };
    const tableName = TABLE_MAP[entityType];
    if (tableName) {
      const { getTursoClient } = require('../config/turso');
      await getTursoClient().execute({
        sql: `UPDATE ${tableName} SET data = json_set(data, '$.viewsCount', ?), updated_at = ? WHERE id = ?`,
        args: [uniqueCount, new Date().toISOString(), String(entityId)]
      }).catch(() => {});
    } else {
      await model
        .findByIdAndUpdate(entityId, { $set: { viewsCount: uniqueCount } })
        .catch(() => {});
    }
  }

  return { viewsCount: uniqueCount, counted };
}

/**
 * Batch-compute exact unique viewer counts for a list of entity IDs.
 * Returns a Map<entityIdString, uniqueViewerCount>.
 */
async function getUniqueViewCountMap(entityType, entityIds) {
  const map = new Map();
  if (!Array.isArray(entityIds) || entityIds.length === 0) return map;

  const prefix = VIEW_KEY_PREFIX[entityType];
  if (prefix === undefined) {
    throw new Error(`Unsupported view entityType: ${entityType}`);
  }

  const keyToId = new Map();
  for (const rawId of entityIds) {
    const idStr = String(rawId);
    const key = `${prefix}${idStr}`;
    keyToId.set(key, idStr);
    map.set(idStr, new Set());
  }

  const keys = Array.from(keyToId.keys());
  const rows = await PostView.find({ post: { $in: keys } }).select('post viewer');
  for (const row of rows) {
    const idStr = keyToId.get(String(row.post));
    if (!idStr) continue;
    const viewers = map.get(idStr);
    if (viewers && row.viewer) viewers.add(String(row.viewer));
  }

  const countMap = new Map();
  for (const [idStr, viewerSet] of map.entries()) {
    countMap.set(idStr, viewerSet.size);
  }
  return countMap;
}

/**
 * Count total unique views across a set of entities (used by admin/analytics dashboards
 * so legacy inflated `viewsCount` fields can never skew summary metrics).
 */
async function sumExactUniqueViews(entityType, entityIds) {
  const countMap = await getUniqueViewCountMap(entityType, entityIds);
  let total = 0;
  for (const count of countMap.values()) total += count;
  return total;
}

module.exports = {
  normalizeViewKey,
  buildViewRecordId,
  recordUniqueView,
  getUniqueViewCountMap,
  sumExactUniqueViews
};
