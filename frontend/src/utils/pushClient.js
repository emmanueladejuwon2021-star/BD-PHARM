const API_BASE = '/api/push';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function getCurrentPushSubscription() {
  if (!isPushSupported()) return null;
  try {
    const existingReg = await navigator.serviceWorker.getRegistration();
    if (!existingReg) return null;
    const reg = existingReg.active ? existingReg : await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function fetchPushConfig() {
  const res = await fetch(`${API_BASE}/vapid-public-key`);
  if (!res.ok) return { configured: false, publicKey: null };
  const contentType = res.headers?.get?.('content-type') || '';
  if (contentType && !contentType.includes('application/json')) {
    return { configured: false, publicKey: null };
  }
  return res.json().catch(() => ({ configured: false, publicKey: null }));
}

export async function subscribeToPush(token) {
  if (!isPushSupported()) {
    throw new Error('This browser does not support push notifications.');
  }
  if (!token) {
    throw new Error('Please sign in to enable push notifications.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was blocked. Allow notifications in browser settings.');
  }

  const cfg = await fetchPushConfig();
  if (!cfg?.configured || !cfg?.publicKey) {
    throw new Error('Push notifications are not configured on the server yet (VAPID keys missing).');
  }

  let existingReg = await navigator.serviceWorker.getRegistration();
  if (!existingReg) {
    try {
      existingReg = await navigator.serviceWorker.register('/sw.js');
    } catch {
      throw new Error('Service worker could not be registered. Make sure you are on HTTPS and try again.');
    }
  }
  const reg = existingReg.active ? existingReg : await navigator.serviceWorker.ready;
  const expectedKey = urlBase64ToUint8Array(cfg.publicKey);
  let subscription = await reg.pushManager.getSubscription();
  if (subscription) {
    const existingKeyBuf = subscription.options?.applicationServerKey;
    let keyMatches = false;
    if (existingKeyBuf) {
      const existingBytes = new Uint8Array(existingKeyBuf);
      keyMatches =
        existingBytes.length === expectedKey.length &&
        existingBytes.every((b, idx) => b === expectedKey[idx]);
    }
    if (!keyMatches) {
      await subscription.unsubscribe().catch(() => {});
      subscription = null;
    }
  }
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: expectedKey
    });
  }

  const res = await fetch(`${API_BASE}/subscribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ subscription })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Could not save push subscription.');
  }
  return { subscription, message: data.message };
}

export async function unsubscribeFromPush(token) {
  if (!isPushSupported()) return;
  const sub = await getCurrentPushSubscription();
  const endpoint = sub?.endpoint || '';
  if (sub) {
    await sub.unsubscribe().catch(() => {});
  }
  if (!token || !endpoint) return;
  await fetch(`${API_BASE}/unsubscribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ endpoint })
  }).catch(() => {});
}

export async function sendTestPushNotification(token) {
  if (!token) {
    throw new Error('Please sign in to send a test notification.');
  }
  const res = await fetch(`${API_BASE}/test`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Could not send test notification.');
  }
  return data;
}
