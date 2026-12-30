import { parseJsonResponse } from './http';

const API_BASE = '/api';

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function submitReport(payload, { token } = {}) {
  const res = await fetch(`${API_BASE}/reports`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to submit report');
}

export async function fetchReportsQueue({ status = 'pending', contentType, token } = {}) {
  const params = new URLSearchParams();
  if (status) params.append('status', status);
  if (contentType) params.append('contentType', contentType);

  const res = await fetch(`${API_BASE}/reports?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(token)
  });
  return parseJsonResponse(res, 'Failed to fetch reports');
}

export async function resolveReport(id, payload, { token } = {}) {
  const res = await fetch(`${API_BASE}/reports/${id}/resolve`, {
    method: 'PATCH',
    headers: getAuthHeaders(token),
    body: JSON.stringify(payload)
  });
  return parseJsonResponse(res, 'Failed to resolve report');
}

export async function bulkResolveReports(ids, { status = 'dismissed', resolutionAction = 'none', token } = {}) {
  const res = await fetch('/api/reports/bulk', {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify({ ids, status, resolutionAction })
  });
  return parseJsonResponse(res, 'Bulk report action failed');
}
