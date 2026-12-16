/**
 * api/shotDesigner.js — Shot Designer and Cinematography Knowledge Base API endpoints.
 */

import { api } from './client.js';

export async function generateShotSetups(sceneId) {
  return api.post(`/scenes/${sceneId}/shot-designer`, {});
}

export async function getSceneRecommendations(sceneId) {
  return api.get(`/scenes/${sceneId}/recommendations`);
}

export async function listKnowledgeBase(category = null, emotion = null, reviewStatus = null, limit = 50, offset = 0) {
  const params = new URLSearchParams({ limit, offset });
  if (category) params.append('category', category);
  if (emotion) params.append('emotion', emotion);
  if (reviewStatus) params.append('review_status', reviewStatus);
  return api.get(`/knowledge-base?${params.toString()}`);
}

export async function getKnowledgeBaseItem(kbId) {
  return api.get(`/knowledge-base/${kbId}`);
}
