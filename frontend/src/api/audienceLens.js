/**
 * api/audienceLens.js — Video Ingestion, Multimodal Analysis & Persona Audience Simulation.
 */

import { api, ApiError, BASE_URL } from './client.js';

export async function uploadSceneVideo(sceneId, file, onProgress = null) {
  const formData = new FormData();
  formData.append('file', file);

  if (typeof onProgress !== 'function') {
    return api.post(`/scenes/${sceneId}/video`, formData);
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE_URL}/scenes/${sceneId}/video`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let data = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        data = xhr.responseText;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve(data);
        return;
      }

      const errDetail = data?.error || {};
      const message =
        errDetail.message || (typeof data === 'string' && data) || xhr.statusText || 'Upload failed';
      const code = errDetail.code || `http_${xhr.status}`;
      reject(new ApiError(message, code, xhr.status, errDetail.details || null));
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          'Network error while uploading video clip. Check if the FastAPI server is running.',
          'network_error',
          0,
          null
        )
      );
    };

    xhr.send(formData);
  });
}

export async function getVideoStatus(sceneId) {
  return api.get(`/scenes/${sceneId}/video-status`);
}

export async function analyzeSceneVideo(sceneId) {
  return api.post(`/scenes/${sceneId}/analyze-video`, {});
}

export async function listPersonas(limit = 50, offset = 0) {
  return api.get(`/personas?limit=${limit}&offset=${offset}`);
}

export async function getPersona(personaId) {
  return api.get(`/personas/${personaId}`);
}

export async function createPersona(personaData) {
  return api.post('/personas', personaData);
}

export async function simulateAudienceResponse(sceneId, personaIds) {
  return api.post(`/scenes/${sceneId}/simulate-audience`, { persona_ids: personaIds });
}

export async function getSceneFeedback(sceneId) {
  return api.get(`/scenes/${sceneId}/audience-feedback`);
}
