/**
 * api/experiments.js — Psychology Experiment Lifecycle, Variant Management, and Empirical Analytics.
 */

import { api } from './client.js';

export async function listExperiments(limit = 50, offset = 0) {
  return api.get(`/experiments?limit=${limit}&offset=${offset}`);
}

export async function createExperiment(experimentData) {
  return api.post('/experiments', experimentData);
}

export async function getExperiment(experimentId) {
  return api.get(`/experiments/${experimentId}`);
}

export async function updateExperiment(experimentId, updateData) {
  return api.patch(`/experiments/${experimentId}`, updateData);
}

export async function linkSceneVariant(experimentId, linkData) {
  return api.post(`/experiments/${experimentId}/scenes`, linkData);
}

export async function unlinkSceneVariant(experimentId, sceneId) {
  return api.delete(`/experiments/${experimentId}/scenes/${sceneId}`);
}

export async function getExperimentResults(experimentId) {
  return api.get(`/experiments/${experimentId}/results`);
}
