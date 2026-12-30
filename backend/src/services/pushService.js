const PushSubscription = require('../models/PushSubscription');

let webpushModulePromise = null;
let vapidConfigured = false;

async function getWebPush() {
  if (!webpushModulePromise) {
    webpushModulePromise = import('web-push')
      .then((mod) => mod.default || mod)
      .catch((err) => {
        webpushModulePromise = null;
        console.error('[WebPush] Failed to load web-push module:', err.message);
        return null;
      });
  }
  return webpushModulePromise;
}

function stripEnvQuotes(val) {
  return String(val || '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

function getVapidConfig() {
  const publicKey = stripEnvQuotes(process.env.VAPID_PUBLIC_KEY);
  const privateKey = stripEnvQuotes(process.env.VAPID_PRIVATE_KEY);
  let subject = stripEnvQuotes(process.env.VAPID_SUBJECT) || 'mailto:admin@bdpharm.vercel.app';
  if (!subject.startsWith('mailto:') && !subject.startsWith('https://') && subject.includes('@')) {
    subject = `mailto:${subject}`;
  }
  return { publicKey, privateKey, subject };
}

function isPushConfigured() {
  const { publicKey, privateKey } = getVapidConfig();
  return Boolean(publicKey && privateKey);
}

async function ensureVapidConfigured() {
  if (vapidConfigured) return getWebPush();
  const { publicKey, privateKey, subject } = getVapidConfig();
  if (!publicKey || !privateKey) return null;

  const webpush = await getWebPush();
  if (!webpush || typeof webpush.setVapidDetails !== 'function') return null;

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
    return webpush;
  } catch (err) {
    console.error('[WebPush] Invalid VAPID configuration:', err.message);
    return null;
  }
}

function getPublicVapidKey() {
  return getVapidConfig().publicKey || null;
}

const net = require('net');

function isPrivateIpv4(ip) {
  const parts = String(ip).split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

function isPrivateIpv6(host) {
  const lower = String(host).toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  // IPv4-mapped IPv6: dotted form (::ffff:127.0.0.1) or Node-normalized hex form (::ffff:7f00:1)
  if (lower.startsWith('::ffff:')) {
    const rest = lower.slice('::ffff:'.length);
    if (net.isIP(rest) === 4) return isPrivateIpv4(rest);
    const hexParts = rest.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isInteger(hi) && Number.isInteger(lo) && hi >= 0 && hi <= 0xffff && lo >= 0 && lo <= 0xffff) {
        const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateIpv4(ipv4);
      }
    }
    return true;
  }
  const firstHextet = lower.split(':')[0];
  if (firstHextet) {
    const val = parseInt(firstHextet, 16);
    // fc00::/7 (unique local fc00–fdff) and fe80::/10 (link-local fe80–febf)
    if (Number.isInteger(val) && ((val >= 0xfc00 && val <= 0xfdff) || (val >= 0xfe80 && val <= 0xfebf))) {
      return true;
    }
  }
  return false;
}

function isSafePushEndpoint(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || ''));
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    return !isPrivateIpv4(host);
  }
  if (ipVersion === 6) {
    return !isPrivateIpv6(host);
  }
  return true;
}

/**
 * Send a Web Push notification to all registered devices for a user.
 * Gracefully no-ops if VAPID env vars are not configured.
 * Automatically deletes expired (404/410) subscriptions.
 */
async function awaitPushSafely(promise, timeoutMs = 4000) {
  if (!promise || typeof promise.then !== 'function') return null;
  let timer = null;
  try {
    return await Promise.race([
      promise.catch((err) => {
        console.error('[WebPush] Background dispatch failed:', err?.message || err);
        return null;
      }),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
        if (timer && typeof timer.unref === 'function') timer.unref();
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function sendPushToUser(userId, payload = {}) {
  try {
    if (!userId) return { sent: 0, total: 0, expired: 0, failed: 0, skipped: true };
    const webpush = await ensureVapidConfigured();
    if (!webpush) {
      return {
        sent: 0,
        total: 0,
        expired: 0,
        failed: 1,
        skipped: true,
        lastError: 'Web Push VAPID configuration is missing or invalid.'
      };
    }

    const subs = await PushSubscription.find({ user: String(userId) });
    if (!subs || subs.length === 0) return { sent: 0, total: 0, expired: 0, failed: 0 };

    const body = JSON.stringify({
      title: payload.title || 'BD-Pharm',
      body: payload.body || 'You have a new update on BD-Pharm.',
      url: payload.url || '/#feed',
      tag: payload.tag || 'bdpharm-general'
    });

    let sent = 0;
    let expired = 0;
    let failed = 0;
    let lastError = null;
    let lastStatus = null;

    await Promise.all(
      subs.map(async (sub) => {
        if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
          failed += 1;
          lastError = 'Stored subscription is missing endpoint or encryption keys.';
          return;
        }
        if (!isSafePushEndpoint(sub.endpoint)) {
          failed += 1;
          lastError = 'Stored subscription endpoint was rejected by safety check.';
          return;
        }
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: sub.keys
            },
            body,
            { TTL: 86400 }
          );
          sent += 1;
        } catch (err) {
          const status = err?.statusCode || null;
          if (status === 404 || status === 410) {
            expired += 1;
            await PushSubscription.findByIdAndDelete(sub._id).catch(() => {});
          } else {
            failed += 1;
            lastStatus = status;
            lastError = String(err?.body || err?.message || 'Push service rejected request').slice(0, 200);
            console.error('[WebPush] Delivery error:', status || 'unknown', lastError);
          }
        }
      })
    );

    return { sent, total: subs.length, expired, failed, lastError, lastStatus };
  } catch (err) {
    console.error('[WebPush] Failed to dispatch push:', err.message);
    return { sent: 0, total: 0, expired: 0, failed: 1, error: err.message, lastError: err.message };
  }
}

/**
 * Send a Web Push notification to multiple user IDs (e.g., followers of a new post).
 */
async function sendPushToUsers(userIds, payload = {}) {
  if (!Array.isArray(userIds) || userIds.length === 0 || !isPushConfigured()) {
    return { sent: 0, skipped: true };
  }
  const uniqueIds = Array.from(new Set(userIds.map((id) => String(id)).filter(Boolean))).slice(0, 100);
  const results = await Promise.all(uniqueIds.map((uid) => sendPushToUser(uid, payload)));
  const totalSent = results.reduce((sum, r) => sum + (r?.sent || 0), 0);
  return { sent: totalSent };
}

module.exports = {
  isPushConfigured,
  isSafePushEndpoint,
  getPublicVapidKey,
  awaitPushSafely,
  sendPushToUser,
  sendPushToUsers
};
