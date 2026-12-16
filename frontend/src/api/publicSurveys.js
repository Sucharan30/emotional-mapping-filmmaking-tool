/**
 * api/publicSurveys.js — Public Anonymous Participant Perception Survey API endpoints.
 */

import { api } from './client.js';

export async function getPublicSurvey(experimentCode) {
  return api.get(`/public/experiments/${experimentCode}`);
}

export async function submitPublicSurvey(experimentCode, submissionData) {
  return api.post(`/public/experiments/${experimentCode}/submit`, submissionData);
}
