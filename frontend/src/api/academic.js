import { parseJsonResponse } from './http';

const API_BASE = '/api';

export async function getDepartments(filters = {}) {
  const params = new URLSearchParams();
  if (filters.level && filters.level !== 'all') params.set('level', filters.level);
  if (filters.semester && filters.semester !== 'all') params.set('semester', filters.semester);
  const qs = params.toString();
  const res = await fetch(`${API_BASE}/academic/departments${qs ? `?${qs}` : ''}`);
  return parseJsonResponse(res, 'Failed to fetch departments');
}

export async function getCurrentAcademicSession() {
  const res = await fetch(`${API_BASE}/academic/sessions/current`);
  return parseJsonResponse(res, 'Failed to fetch current academic session');
}

export async function getAcademicSessions(token) {
  const res = await fetch(`${API_BASE}/academic/sessions`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to fetch academic sessions');
}

export async function createAcademicSession(token, sessionData) {
  const res = await fetch(`${API_BASE}/academic/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(sessionData)
  });
  return parseJsonResponse(res, 'Failed to create academic session');
}

export async function setCurrentAcademicSession(token, sessionId, sessionData = {}) {
  const res = await fetch(`${API_BASE}/academic/sessions/${sessionId}/set-current`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(sessionData)
  });
  return parseJsonResponse(res, 'Failed to set current academic session');
}

export async function getCourses(token, filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, val]) => {
    if (val && val !== 'all') {
      params.append(key, val);
    }
  });

  const queryStr = params.toString();
  const url = `${API_BASE}/academic/courses${queryStr ? `?${queryStr}` : ''}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to fetch courses');
}

export async function createCourse(token, courseData) {
  const res = await fetch(`${API_BASE}/academic/courses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(courseData)
  });
  return parseJsonResponse(res, 'Failed to register course');
}

export async function updateCourse(token, courseId, updateData) {
  const res = await fetch(`${API_BASE}/academic/courses/${courseId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(updateData)
  });
  return parseJsonResponse(res, 'Failed to update course');
}

export async function deleteCourse(token, courseId) {
  const res = await fetch(`${API_BASE}/academic/courses/${courseId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  return parseJsonResponse(res, 'Failed to delete course');
}
