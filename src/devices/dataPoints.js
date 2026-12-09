// -----------------------------------------------------------------------------
// Data points of a cloud device.
//
// A device reports its current values as `status: [{ code, value }]`; its
// "specifications" declare, per code, the range or the options in a `values`
// JSON string. Both are reduced here to plain Maps the device types read.
// -----------------------------------------------------------------------------

import { parseValues } from './convert.js';

/**
 * Every data point of a device → its declared values (`{}` when only the
 * status knows it). The writable `functions` come last: their ranges win.
 */
export function describeDataPoints(spec, status = []) {
  const points = new Map();
  for (const entry of [...(spec?.status ?? []), ...(spec?.functions ?? [])]) {
    if (entry?.code) {
      points.set(entry.code, parseValues(entry.values));
    }
  }
  for (const entry of status ?? []) {
    if (entry?.code && !points.has(entry.code)) {
      points.set(entry.code, {});
    }
  }
  return points;
}

/** Status list → Map code → value. */
export function statusMap(status = []) {
  return new Map((status ?? []).filter((entry) => entry?.code).map((e) => [e.code, e.value]));
}

/** The first of `codes` the device has. */
export function firstCode(points, codes) {
  return codes.find((code) => points.has(code));
}

/** Integer range `{ min, max, scale }` of a data point, with fallbacks. */
export function rangeOf(values, fallback) {
  const read = (key) => (Number.isFinite(Number(values?.[key])) ? Number(values[key]) : undefined);
  const min = read('min') ?? fallback.min;
  const max = read('max') ?? fallback.max;
  return {
    min,
    max: max > min ? max : fallback.max,
    scale: read('scale') ?? fallback.scale ?? 0,
  };
}
