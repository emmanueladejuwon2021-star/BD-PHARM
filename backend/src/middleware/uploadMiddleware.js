const multer = require('multer');
const config = require('../config');

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'image/jpeg',
  'image/png',
  'image/webp'
]);

const path = require('path');

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.txt',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp'
]);

/**
 * Validate real file signatures (magic bytes) for binary formats so attackers
 * cannot rename scripts/HTML to .png/.pdf and spoof the Content-Type header.
 */
function hasValidFileSignature(buffer, mimetype) {
  if (!buffer || buffer.length < 4) return false;
  if (mimetype === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimetype === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  if (mimetype === 'application/pdf') {
    return buffer.toString('ascii', 0, 4) === '%PDF';
  }
  return true;
}

const effectiveMaxFileBytes = process.env.VERCEL
  ? Math.min(config.storage.maxFileSizeBytes, 4 * 1024 * 1024)
  : config.storage.maxFileSizeBytes;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: effectiveMaxFileBytes,
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const rawName = String(file.originalname || '');
    if (rawName.includes('\0') || rawName.includes('..')) {
      const error = new Error('Invalid file name.');
      error.statusCode = 400;
      return cb(error, false);
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || (ext && !ALLOWED_EXTENSIONS.has(ext))) {
      const error = new Error(
        `Unsupported file type: ${file.mimetype}. Allowed types: PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, TXT, JPEG, PNG, WEBP.`
      );
      error.statusCode = 400;
      return cb(error, false);
    }
    cb(null, true);
  }
});

function uploadMaterialFile(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (err) return next(err);
    if (req.file && !hasValidFileSignature(req.file.buffer, req.file.mimetype)) {
      const sigErr = new Error('File content does not match its declared file type. Please upload a genuine image or document.');
      sigErr.statusCode = 400;
      return next(sigErr);
    }
    return next();
  });
}

module.exports = {
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  hasValidFileSignature,
  uploadMaterialFile
};
