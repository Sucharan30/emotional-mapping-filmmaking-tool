/**
 * api/meta.js — System Metadata, controlled vocabularies, and health probe.
 */

import { api } from './client.js';

export async function getHealth() {
  return api.get('/health');
}

export async function getMetaOptions() {
  return api.get('/meta/options');
}

export async function getAuthMe() {
  return api.get('/auth/me');
}
