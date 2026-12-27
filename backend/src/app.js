const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');
const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const verificationRoutes = require('./routes/verificationRoutes');
const academicRoutes = require('./routes/academicRoutes');
const profileRoutes = require('./routes/profileRoutes');
const postRoutes = require('./routes/postRoutes');
const bookmarkRoutes = require('./routes/bookmarkRoutes');
const materialRoutes = require('./routes/materialRoutes');
const searchRoutes = require('./routes/searchRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const announcementRoutes = require('./routes/announcementRoutes');
const adminRoutes = require('./routes/adminRoutes');
const reportRoutes = require('./routes/reportRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const supportRoutes = require('./routes/supportRoutes');
const gamificationRoutes = require('./routes/gamificationRoutes');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { apiLimiter, authLimiter, searchLimiter } = require('./middleware/rateLimitMiddleware');
const { sanitizeRequest, extraSecurityHeaders } = require('./middleware/securityMiddleware');

const app = express();

// Hide framework fingerprint
app.disable('x-powered-by');

// Trust first proxy (Render, Vercel, Nginx, etc.) for accurate rate-limiting IP
app.set('trust proxy', 1);

// Security HTTP headers (iframe & font friendly for preview environments)
app.use(
  helmet({
    contentSecurityPolicy: false,
    frameguard: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);
app.use(extraSecurityHeaders);

// CORS configuration (deny unknown origins in production even if allowlist is empty)
app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin requests, server-to-server calls, and non-production previews
      if (!origin || config.env !== 'production') {
        return callback(null, true);
      }
      const normalized = origin.replace(/\/$/, '');
      if (config.allowedOrigins.length > 0 && config.allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
  })
);

// Tighter body limits globally (larger limit only on upload/auth routes that carry base64 images)
const largeBodyParser = express.json({ limit: '6mb' });
const largeUrlParser = express.urlencoded({ extended: true, limit: '6mb' });
app.use('/api/auth', largeBodyParser, largeUrlParser);
app.use('/api/verification', largeBodyParser, largeUrlParser);
app.use('/api/posts', largeBodyParser, largeUrlParser);
app.use('/api/materials', largeBodyParser, largeUrlParser);
app.use('/api/messages', largeBodyParser, largeUrlParser);
app.use('/api/engagement', largeBodyParser, largeUrlParser);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Strip prototype-pollution and operator-injection keys on all requests
app.use(sanitizeRequest);

// Logging (skip during tests)
if (config.env !== 'test') {
  app.use(morgan('dev'));
}

// Static serving for local file uploads (hardened against stored XSS)
const SAFE_INLINE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
if (config.storage.provider === 'local') {
  app.use('/uploads', express.static(config.storage.localDir, {
    dotfiles: 'deny',
    index: false,
    setHeaders: (res, filePath) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const ext = path.extname(filePath || '').toLowerCase();
      if (!SAFE_INLINE_EXT.has(ext)) {
        res.setHeader('Content-Disposition', 'attachment');
      }
    }
  }));
}

// Rate limiting
app.use('/api', apiLimiter);

// Routes
app.use('/api', healthRoutes);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/academic', academicRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/bookmarks', bookmarkRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/search', searchLimiter, searchRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/quizzes', require('./routes/quizRoutes'));
app.use('/api/quests', require('./routes/questRoutes'));
app.use('/api/gamification', gamificationRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/messages', require('./routes/chatRoutes'));
app.use('/api/push', require('./routes/pushRoutes'));
app.use('/api/engagement', require('./routes/engagementRoutes'));

// Serve built frontend SPA when available outside unit test environment
const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');
const frontendIndexPath = path.join(frontendDistDir, 'index.html');
const isTestEnv = config.env === 'test' || Boolean(process.env.JEST_WORKER_ID);
if (!isTestEnv && fs.existsSync(frontendIndexPath)) {
  app.use('/assets', express.static(path.join(frontendDistDir, 'assets'), {
    maxAge: '1y',
    immutable: true
  }));
  app.use(express.static(frontendDistDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(frontendIndexPath);
  });
} else {
  // Root fallback
  app.get('/', (req, res) => {
    res.json({
      message: 'Welcome to BD-Pharm API',
      docs: '/api/health',
      faculty: 'University of Lagos, Faculty of Pharmacy'
    });
  });
}

// 404 handler
app.use(notFoundHandler);

// Global error handler
app.use(errorHandler);

module.exports = app;
