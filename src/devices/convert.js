// -----------------------------------------------------------------------------
// Value conversions between the cloud data points and the Gladys features.
//
// The cloud describes each data point in the device "specifications": an
// integer range `{ min, max, scale, step }`, or for the colour the three
// ranges `{ h, s, v }`. Older lamps use 25-255 / 0-255 scales, newer ones
// (the `_v2` codes) 10-1000 / 0-1000: everything below goes through the range
// actually declared by the device.
// -----------------------------------------------------------------------------

// Color temperature span of the LEDVANCE / SYLVANIA tunable white lamps: the
// warm end (0 on the cloud scale) is 2700 K, the cold end 6500 K.
export const WARM_KELVIN = 2700;
export const COLD_KELVIN = 6500;

// Gladys light temperature features are expressed in mireds (1e6 / kelvin),
// like its Philips Hue and Zigbee lights: the cold end is the low value.
export const MIN_MIRED = Math.round(1e6 / COLD_KELVIN); // 154
export const MAX_MIRED = Math.round(1e6 / WARM_KELVIN); // 370

/** Parse the `values` JSON string of a specification entry ({} on garbage). */
export function parseValues(values) {
  if (values && typeof values === 'object') {
    return values;
  }
  try {
    const parsed = JSON.parse(values);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Integer data point → percentage 1-100 (0 only for an empty range). */
export function toPercent(value, { min, max }) {
  if (!(max > min)) {
    return 0;
  }
  return Math.round(clamp(1 + ((Number(value) - min) * 99) / (max - min), 1, 100));
}

/** Percentage 1-100 → integer data point within the range. */
export function fromPercent(percent, { min, max }) {
  return Math.round(min + ((clamp(percent, 1, 100) - 1) * (max - min)) / 99);
}

// The cloud scale is mapped linearly onto the mired span, like Home
// Assistant does: both ends land exactly on the lamp's extremes.
const MIRED_SPAN = MAX_MIRED - MIN_MIRED;

/** Cloud color temperature (0 = warm) → mireds. */
export function toMired(value, { min, max }) {
  const ratio = max > min ? clamp((Number(value) - min) / (max - min), 0, 1) : 0;
  return Math.round(MAX_MIRED - ratio * MIRED_SPAN);
}

/** Mireds → cloud color temperature (0 = warm). */
export function fromMired(mired, { min, max }) {
  const ratio = (MAX_MIRED - clamp(Number(mired), MIN_MIRED, MAX_MIRED)) / MIRED_SPAN;
  return Math.round(min + ratio * (max - min));
}

/** Integer data point with a decimal `scale` → real value (cur_power 123 → 12.3 W). */
export function fromScaled(value, scale = 0) {
  return Number(value) / 10 ** scale;
}

/** HSV (h 0-360, s and v 0-1) → Gladys color integer 0xRRGGBB. */
export function hsvToRgbInt(h, s, v) {
  const hue = (((h % 360) + 360) % 360) / 60;
  const c = v * s;
  const x = c * (1 - Math.abs((hue % 2) - 1));
  const m = v - c;
  const [r, g, b] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][Math.floor(hue) % 6];
  const byte = (channel) => Math.round((channel + m) * 255);
  return (byte(r) << 16) | (byte(g) << 8) | byte(b);
}

/** Gladys color integer 0xRRGGBB → HSV (h 0-360, s and v 0-1). */
export function rgbIntToHsv(color) {
  const r = ((color >> 16) & 0xff) / 255;
  const g = ((color >> 8) & 0xff) / 255;
  const b = (color & 0xff) / 255;
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  let h = 0;
  if (delta > 0) {
    if (max === r) {
      h = 60 * (((g - b) / delta) % 6);
    } else if (max === g) {
      h = 60 * ((b - r) / delta + 2);
    } else {
      h = 60 * ((r - g) / delta + 4);
    }
  }
  return { h: Math.round((h + 360) % 360), s: max === 0 ? 0 : delta / max, v: max };
}
