/**
 * api/client.js — Core Fetch-based API client for Emotional Mapping.
 *
 * Authentication is temporarily disabled for this local development phase.
 * Configures base URL from VITE_API_BASE_URL and formats errors cleanly.
 */

export const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export class ApiError extends Error {
  constructor(message, code = 'unknown_error', status = 500, details = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/**
 * Low-level request wrapper.
 */
export async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers = {
    ...options.headers,
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await fetch(url, { ...options, headers });

    if (response.status === 204) {
      return null;
    }

    let data;
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    if (!response.ok) {
      const errDetail = data?.error || {};
      const message =
        errDetail.message ||
        (typeof data === 'string' && data.trim() ? data : `Request failed (${response.status})`);
      const code = errDetail.code || `http_${response.status}`;
      const details = errDetail.details || null;
      throw new ApiError(message, code, response.status, details);
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    const rawMsg = error?.message || '';
    const isNetwork =
      error?.name === 'TypeError' || rawMsg.toLowerCase().includes('failed to fetch');
    throw new ApiError(
      isNetwork
        ? `Unable to reach the Emotional Mapping backend at ${BASE_URL}. Confirm FastAPI is running and CORS permits this origin.`
        : rawMsg || 'Unexpected network error communicating with backend.',
      'network_error',
      0,
      null
    );
  }
}

export const api = {
  get: (endpoint, headers) => request(endpoint, { method: 'GET', headers }),
  post: (endpoint, body, headers) =>
    request(endpoint, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
      headers,
    }),
  put: (endpoint, body, headers) =>
    request(endpoint, {
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body),
      headers,
    }),
  patch: (endpoint, body, headers) =>
    request(endpoint, {
      method: 'PATCH',
      body: body instanceof FormData ? body : JSON.stringify(body),
      headers,
    }),
  delete: (endpoint, headers) => request(endpoint, { method: 'DELETE', headers }),
};
