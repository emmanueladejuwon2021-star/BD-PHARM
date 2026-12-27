const API_BASE = '/api/engagement';

async function apiJson(url, token, options = {}) {
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Something went wrong. Please try again.');
  }
  return data;
}

// Polls
export const fetchPolls = (token) => apiJson(`${API_BASE}/polls`, token);
export const createPoll = (token, payload) =>
  apiJson(`${API_BASE}/polls`, token, { method: 'POST', body: JSON.stringify(payload) });
export const votePoll = (token, pollId, optionId) =>
  apiJson(`${API_BASE}/polls/${pollId}/vote`, token, { method: 'POST', body: JSON.stringify({ optionId }) });
export const deletePoll = (token, pollId) =>
  apiJson(`${API_BASE}/polls/${pollId}`, token, { method: 'DELETE' });

// Ask a Senior Q&A
export const fetchQuestions = (token) => apiJson(`${API_BASE}/qa`, token);
export const createQuestion = (token, payload) =>
  apiJson(`${API_BASE}/qa`, token, { method: 'POST', body: JSON.stringify(payload) });
export const answerQuestion = (token, qId, body) =>
  apiJson(`${API_BASE}/qa/${qId}/answer`, token, { method: 'POST', body: JSON.stringify({ body }) });
export const deleteQuestion = (token, qId) =>
  apiJson(`${API_BASE}/qa/${qId}`, token, { method: 'DELETE' });

// Class Battle
export const fetchClassBattle = (token) => apiJson(`${API_BASE}/class-battle`, token);

// Reviews
export const fetchReviews = (token, category = 'All') =>
  apiJson(`${API_BASE}/reviews${category && category !== 'All' ? `?category=${encodeURIComponent(category)}` : ''}`, token);
export const createReview = (token, payload) =>
  apiJson(`${API_BASE}/reviews`, token, { method: 'POST', body: JSON.stringify(payload) });
export const deleteReview = (token, id) =>
  apiJson(`${API_BASE}/reviews/${id}`, token, { method: 'DELETE' });

// Campus Moments
export const fetchMoments = (token, tag = 'All') =>
  apiJson(`${API_BASE}/moments${tag && tag !== 'All' ? `?tag=${encodeURIComponent(tag)}` : ''}`, token);
export const createMoment = (token, payload) =>
  apiJson(`${API_BASE}/moments`, token, { method: 'POST', body: JSON.stringify(payload) });
export const toggleLikeMoment = (token, id) =>
  apiJson(`${API_BASE}/moments/${id}/like`, token, { method: 'POST' });
export const deleteMoment = (token, id) =>
  apiJson(`${API_BASE}/moments/${id}`, token, { method: 'DELETE' });
