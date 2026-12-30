import { parseJsonResponse } from './http';

const API_BASE = '/api';

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function fetchAnnouncements({ category, priority, level, pinned, q, page, limit, token } = {}) {
  const params = new URLSearchParams();
  if (category) params.append('category', category);
  if (priority) params.append('priority', priority);
  if (level) params.append('level', level);
  if (pinned !== undefined) params.append('pinned', pinned);
  if (q) params.append('q', q);
  if (page) params.append('page', String(page));
  if (limit) params.append('limit', String(limit));

  const res = await fetch(`${API_BASE}/announcements?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch announcements');
}

export async function createAnnouncement(payload, { token } = {}) {
  const res = await fetch(`${API_BASE}/announcements`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to publish announcement');
}

export async function togglePinAnnouncement(id, { token } = {}) {
  const res = await fetch(`${API_BASE}/announcements/${id}/pin`, {
    method: 'POST',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to toggle pin');
}

export async function updateAnnouncement(id, payload, { token } = {}) {
  const res = await fetch(`${API_BASE}/announcements/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders(token),
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to update announcement');
}

export async function deleteAnnouncement(id, { token } = {}) {
  const res = await fetch(`${API_BASE}/announcements/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to delete announcement');
}
