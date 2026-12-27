const app = require('../backend/src/app');
const { ensureDatabaseConnected } = require('../backend/src/config/database');

module.exports = async (req, res) => {
  const urlPath = typeof req.url === 'string' ? req.url.split('?')[0] : '';
  const isHealthCheck = urlPath === '/api/health';

  try {
    await ensureDatabaseConnected();
  } catch (err) {
    console.error('[Vercel API] Turso database initialization failed:', err.message);
    if (!isHealthCheck) {
      return res.status(503).json({
        success: false,
        status: 'error',
        message: 'Database unavailable. Verify TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel environment variables.'
      });
    }
  }

  try {
    return await app(req, res);
  } catch (err) {
    console.error('[Vercel API] Unhandled invocation error:', err.name || 'Error', err.message, err.stack);
    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        status: 'error',
        message: 'Temporary server error. Please try again.'
      });
    }
  }
};
