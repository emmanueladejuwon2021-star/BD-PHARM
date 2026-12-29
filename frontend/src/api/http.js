export async function parseJsonResponse(res, fallbackMessage = 'Something went wrong. Please try again.') {
  const contentType = res.headers?.get?.('content-type') || '';
  if (contentType && !contentType.includes('application/json')) {
    if (res.status === 401 || res.status === 403) {
      throw new Error('Request was blocked or unauthorized (HTTP ' + res.status + '). Please refresh or sign in again.');
    }
    if (res.status === 404) {
      throw new Error('The requested resource was not found (HTTP 404).');
    }
    if (res.status === 429) {
      throw new Error('Too many requests. Please wait a moment and try again.');
    }
    if (res.status >= 500) {
      throw new Error('The server is currently unavailable. Please try again shortly.');
    }
    throw new Error(fallbackMessage);
  }
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('Unable to read the server response. Please try again.');
  }
  if (!res.ok) {
    throw new Error(data?.message || fallbackMessage);
  }
  return data;
}
