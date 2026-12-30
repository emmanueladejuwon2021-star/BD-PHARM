import { parseJsonResponse } from './http';

const API_BASE = '/api';

export async function submitVerification(token, submissionData) {
  const res = await fetch(`${API_BASE}/verification/submit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(submissionData)
  });
  return parseJsonResponse(res, 'Verification submission failed');
}

export async function getVerificationStatus(token) {
  const res = await fetch(`${API_BASE}/verification/status`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  return parseJsonResponse(res, 'Failed to fetch verification status');
}

export async function listVerificationRequests(token, params = {}) {
  const query = new URLSearchParams(params).toString();
  const url = `${API_BASE}/verification/requests${query ? `?${query}` : ''}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  return parseJsonResponse(res, 'Failed to fetch verification requests');
}

export async function reviewVerificationRequest(token, requestId, reviewData) {
  const res = await fetch(`${API_BASE}/verification/requests/${requestId}/review`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(reviewData)
  });
  return parseJsonResponse(res, 'Failed to review verification request');
}
