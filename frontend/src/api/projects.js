/**
 * api/projects.js — Project and Scene Management API endpoints.
 */

import { api } from './client.js';

export async function listProjects(limit = 50, offset = 0) {
  return api.get(`/projects?limit=${limit}&offset=${offset}`);
}

export async function getProject(projectId) {
  return api.get(`/projects/${projectId}`);
}

export async function createProject(projectData) {
  return api.post('/projects', projectData);
}

export async function updateProject(projectId, updateData) {
  return api.patch(`/projects/${projectId}`, updateData);
}

export async function deleteProject(projectId) {
  return api.delete(`/projects/${projectId}`);
}

export async function listScenes(projectId, limit = 50, offset = 0) {
  const params = new URLSearchParams({ limit, offset });
  if (projectId) params.append('project_id', projectId);
  return api.get(`/scenes?${params.toString()}`);
}

export async function createScene(projectId, sceneData) {
  return api.post('/scenes', { ...sceneData, project_id: projectId });
}

export async function getScene(sceneId) {
  return api.get(`/scenes/${sceneId}`);
}

export async function updateScene(sceneId, updateData) {
  return api.patch(`/scenes/${sceneId}`, updateData);
}

export async function deleteScene(sceneId) {
  return api.delete(`/scenes/${sceneId}`);
}
