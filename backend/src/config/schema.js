const TABLES = [
  'users',
  'verification_requests',
  'academic_sessions',
  'courses',
  'posts',
  'comments',
  'likes',
  'relinks',
  'bookmarks',
  'follows',
  'materials',
  'notifications',
  'announcements',
  'reports',
  'point_transactions',
  'user_badges',
  'quizzes',
  'quiz_attempts',
  'quiz_streaks',
  'quests',
  'quest_attempts',
  'faq_items',
  'feedback',
  'support_tickets',
  'audit_logs',
  'admin_invites',
  'post_views',
  'conversations',
  'messages',
  'push_subscriptions',
  'password_resets',
  'system_settings',
  'user_warnings',
  'polls',
  'poll_votes',
  'qa_questions',
  'community_reviews',
  'campus_moments',
  'moment_likes'
];

async function dropLegacyIncompatibleTables(db) {
  const tablesToDrop = [];

  if (typeof db.batch === 'function') {
    const results = await db.batch(
      TABLES.map((table) => `PRAGMA table_info(${table})`),
      'read'
    );
    for (let i = 0; i < TABLES.length; i += 1) {
      const table = TABLES[i];
      const rows = results[i]?.rows || [];
      if (rows.length === 0) continue;
      const colNames = rows.map((r) => String(r.name ?? r[1] ?? '').toLowerCase());
      const hasRequiredCols =
        colNames.includes('id') &&
        colNames.includes('data') &&
        colNames.includes('created_at') &&
        colNames.includes('updated_at');
      if (!hasRequiredCols) {
        console.warn(
          `[Turso Schema] Resetting legacy incompatible table "${table}" (found columns: ${colNames.join(', ')})`
        );
        tablesToDrop.push(table);
      }
    }
  } else {
    for (const table of TABLES) {
      const info = await db.execute(`PRAGMA table_info(${table})`);
      const rows = info?.rows || [];
      if (rows.length === 0) continue;
      const colNames = rows.map((r) => String(r.name ?? r[1] ?? '').toLowerCase());
      const hasRequiredCols =
        colNames.includes('id') &&
        colNames.includes('data') &&
        colNames.includes('created_at') &&
        colNames.includes('updated_at');
      if (!hasRequiredCols) {
        console.warn(
          `[Turso Schema] Resetting legacy incompatible table "${table}" (found columns: ${colNames.join(', ')})`
        );
        tablesToDrop.push(table);
      }
    }
  }

  if (tablesToDrop.length === 0) return;

  const dropStatements = [
    'PRAGMA foreign_keys = OFF',
    ...tablesToDrop.map((table) => `DROP TABLE IF EXISTS ${table}`),
    'PRAGMA foreign_keys = ON'
  ];

  if (typeof db.batch === 'function') {
    await db.batch(dropStatements, 'write');
  } else {
    for (const sql of dropStatements) {
      await db.execute(sql);
    }
  }
}

async function initializeTursoSchema(db) {
  await dropLegacyIncompatibleTables(db);

  const statements = [];

  for (const table of TABLES) {
    statements.push(`
      CREATE TABLE IF NOT EXISTS ${table} (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);
    statements.push(`
      CREATE INDEX IF NOT EXISTS idx_${table}_created_at ON ${table} (created_at)
    `);
  }

  if (typeof db.batch === 'function') {
    await db.batch(statements, 'write');
  } else {
    for (const sql of statements) {
      await db.execute(sql);
    }
  }

  // Safely upgrade legacy non-unique users indexes before creating unique variants
  try {
    const idxList = await db.execute(`PRAGMA index_list('users')`);
    for (const row of idxList?.rows || []) {
      const name = String(row.name ?? row[1] ?? '');
      const isUnique = Number(row.unique ?? row[2] ?? 0) === 1;
      if ((name === 'idx_users_email' || name === 'idx_users_matric') && !isUnique) {
        await db.execute(`DROP INDEX IF EXISTS ${name}`);
      }
    }
  } catch (_) {
    // Non-fatal: continue if PRAGMA index_list is unavailable
  }

  // Expression indexes on hottest JSON fields for O(log n) lookups as data scales
  const expressionIndexes = [
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (lower(json_extract(data, '$.email')))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_matric ON users (json_extract(data, '$.matricNumber')) WHERE json_extract(data, '$.matricNumber') IS NOT NULL AND json_extract(data, '$.matricNumber') != ''`,
    `CREATE INDEX IF NOT EXISTS idx_users_role ON users (json_extract(data, '$.role'))`,
    `CREATE INDEX IF NOT EXISTS idx_users_status ON users (json_extract(data, '$.verificationStatus'))`,
    `CREATE INDEX IF NOT EXISTS idx_users_level ON users (json_extract(data, '$.level'))`,
    `CREATE INDEX IF NOT EXISTS idx_posts_author ON posts (json_extract(data, '$.author'))`,
    `CREATE INDEX IF NOT EXISTS idx_posts_level ON posts (json_extract(data, '$.level'))`,
    `CREATE INDEX IF NOT EXISTS idx_comments_post ON comments (json_extract(data, '$.post'))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_likes_target_user ON likes (json_extract(data, '$.targetType'), json_extract(data, '$.targetId'), json_extract(data, '$.user'))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_follows_pair ON follows (json_extract(data, '$.follower'), json_extract(data, '$.following'))`,
    `CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications (json_extract(data, '$.recipient'), json_extract(data, '$.isRead'))`,
    `CREATE INDEX IF NOT EXISTS idx_materials_level_dept ON materials (json_extract(data, '$.level'), json_extract(data, '$.department'))`,
    `CREATE INDEX IF NOT EXISTS idx_messages_convo ON messages (json_extract(data, '$.conversation'))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_points_user_dedupe ON point_transactions (json_extract(data, '$.user'), json_extract(data, '$.dedupeKey'))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_user_badges_pair ON user_badges (json_extract(data, '$.user'), json_extract(data, '$.badge'))`,
    `CREATE INDEX IF NOT EXISTS idx_post_views_target ON post_views (json_extract(data, '$.post'), json_extract(data, '$.user'))`,
    `CREATE INDEX IF NOT EXISTS idx_courses_code ON courses (json_extract(data, '$.code'))`,
    `CREATE INDEX IF NOT EXISTS idx_courses_dept_level ON courses (json_extract(data, '$.department'), json_extract(data, '$.level'))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_poll_votes_pair ON poll_votes (json_extract(data, '$.pollId'), json_extract(data, '$.userId'))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_moment_likes_pair ON moment_likes (json_extract(data, '$.momentId'), json_extract(data, '$.userId'))`,
    `CREATE INDEX IF NOT EXISTS idx_reviews_cat ON community_reviews (json_extract(data, '$.category'))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_attempts_user_date ON quiz_attempts (json_extract(data, '$.user'), json_extract(data, '$.dateKey'))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_quest_attempts_user_quest ON quest_attempts (json_extract(data, '$.user'), json_extract(data, '$.quest'))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_dmkey ON conversations (json_extract(data, '$.dmKey')) WHERE json_extract(data, '$.dmKey') IS NOT NULL`
  ];

  for (const idxSql of expressionIndexes) {
    try {
      await db.execute(idxSql);
    } catch (_) {
      // Non-fatal: continue if engine/version does not support a specific expression index or existing dupes exist
    }
  }
}

module.exports = {
  TABLES,
  initializeTursoSchema
};
