// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`. This module provides the defaults and
// normalizes the received object, so the rest of the code never deals with
// `undefined` or strings typed in a form.
// -----------------------------------------------------------------------------

import { REGIONS } from './tuya/client.js';

// Bounds of the refresh interval, in seconds (same as the manifest).
export const MIN_POLL_FREQUENCY = 30;
export const MAX_POLL_FREQUENCY = 3600;

// Defaults: they MUST match the `default` values of the manifest config_schema.
export const DEFAULT_CONFIG = {
  access_id: '',
  access_secret: '',
  region: 'eu',
  // Seconds between two reads of the whole fleet: one cloud call per read
  // (the device list carries every status), mindful of the cloud project's
  // monthly call quota.
  poll_frequency: 120,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const pollFrequency = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    access_id: String(raw.access_id ?? '').trim(),
    access_secret: String(raw.access_secret ?? '').trim(),
    region: Object.hasOwn(REGIONS, raw.region) ? raw.region : DEFAULT_CONFIG.region,
    poll_frequency: Number.isFinite(pollFrequency)
      ? Math.min(MAX_POLL_FREQUENCY, Math.max(MIN_POLL_FREQUENCY, Math.round(pollFrequency)))
      : DEFAULT_CONFIG.poll_frequency,
  };
}
