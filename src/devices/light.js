// -----------------------------------------------------------------------------
// Device type: LIGHT (bulbs, LED strips, ceiling lights, spots, dimmers).
//
// LEDVANCE / SYLVANIA SMART+ WiFi lamps expose the standard lighting data
// points of the cloud: `switch_led`, `work_mode` (white | colour | scene...),
// `bright_value(_v2)`, `temp_value(_v2)` and `colour_data(_v2)`. A feature is
// published only when the lamp has the matching data point: a plain dimmable
// bulb gets on/off + brightness, a tunable white one the temperature too, an
// RGBW one the color as well.
//
// In colour mode the brightness of the lamp is the `v` of its colour, not
// `bright_value`: both directions follow the current `work_mode`.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import {
  MAX_MIRED,
  MIN_MIRED,
  fromMired,
  fromPercent,
  hsvToRgbInt,
  parseValues,
  rgbIntToHsv,
  toMired,
  toPercent,
} from './convert.js';
import { firstCode, rangeOf } from './dataPoints.js';

// Cloud product categories of the lighting range.
const CATEGORIES = [
  'dj', // light bulb
  'dd', // LED strip
  'xdd', // ceiling light
  'fwd', // ambient light
  'dc', // string lights
  'sxd', // spotlight
  'gyd', // light with motion sensor
  'tyndj', // solar light
  'tgq', // dimmer
  'tgkg', // dimmer switch
];

const SWITCH_CODES = ['switch_led', 'switch_led_1'];
const BRIGHTNESS_CODES = ['bright_value_v2', 'bright_value', 'bright_value_1'];
const TEMPERATURE_CODES = ['temp_value_v2', 'temp_value'];
const COLOUR_CODES = ['colour_data_v2', 'colour_data'];
const WORK_MODE_CODE = 'work_mode';

// Ranges used when the specifications are not available: the `_v2` codes use
// the 0-1000 scale, the older ones 0-255.
const isV2 = (code) => code.endsWith('_v2');
const defaultBrightness = (code) => (isV2(code) ? { min: 10, max: 1000 } : { min: 25, max: 255 });
const defaultTemperature = (code) => (isV2(code) ? { min: 0, max: 1000 } : { min: 0, max: 255 });

function colourRanges(points, code) {
  const values = points.get(code) ?? {};
  const top = isV2(code) ? 1000 : 255;
  const axis = (key, max) => rangeOf(values[key], { min: 0, max });
  return { h: axis('h', 360), s: axis('s', top), v: axis('v', top) };
}

/** Parse a colour data point (JSON string or object) → { h, s, v } or null. */
export function parseColour(value) {
  const colour = parseValues(value);
  return ['h', 's', 'v'].every((key) => Number.isFinite(Number(colour[key])))
    ? { h: Number(colour.h), s: Number(colour.s), v: Number(colour.v) }
    : null;
}

const ratio = (value, { min, max }) => (max > min ? (value - min) / (max - min) : 0);
const scale = (ratioValue, { min, max }) => Math.round(min + ratioValue * (max - min));

export const light = {
  key: 'light',
  categories: CATEGORIES,

  /** Fallback for an unknown category: a lamp has a `switch_led`. */
  matches(points) {
    return SWITCH_CODES.some((code) => points.has(code));
  },

  /**
   * Feature descriptors of one lamp, from its data points.
   * @param {Map<string, object>} points code → declared values (see dataPoints.js)
   */
  features(points) {
    const switchCode = firstCode(points, SWITCH_CODES);
    const brightnessCode = firstCode(points, BRIGHTNESS_CODES);
    const temperatureCode = firstCode(points, TEMPERATURE_CODES);
    const colourCode = firstCode(points, COLOUR_CODES);
    const hasWorkMode = points.has(WORK_MODE_CODE);
    const colours = colourCode ? colourRanges(points, colourCode) : null;
    const brightness = brightnessCode
      ? rangeOf(points.get(brightnessCode), defaultBrightness(brightnessCode))
      : null;
    const temperature = temperatureCode
      ? rangeOf(points.get(temperatureCode), defaultTemperature(temperatureCode))
      : null;

    const inColourMode = (status) =>
      Boolean(colourCode) &&
      (!brightnessCode || (hasWorkMode && status.get(WORK_MODE_CODE) === 'colour'));
    // Switching the lamp on along with a brightness change, like a dimmer.
    const switchOn = (status) =>
      switchCode && status.get(switchCode) !== true ? [{ code: switchCode, value: true }] : [];

    const descriptors = [];
    if (switchCode) {
      descriptors.push({
        key: 'binary',
        code: switchCode,
        name: 'On/Off',
        category: DEVICE_FEATURE_CATEGORIES.LIGHT,
        type: DEVICE_FEATURE_TYPES.LIGHT.BINARY,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
        keep_history: true,
        read: (status) => (status.has(switchCode) ? (status.get(switchCode) ? 1 : 0) : undefined),
        write: (value) => [{ code: switchCode, value: Number(value) >= 1 }],
      });
    }

    if (brightnessCode || colourCode) {
      descriptors.push({
        key: 'brightness',
        code: brightnessCode ?? colourCode,
        name: 'Brightness',
        category: DEVICE_FEATURE_CATEGORIES.LIGHT,
        type: DEVICE_FEATURE_TYPES.LIGHT.BRIGHTNESS,
        unit: DEVICE_FEATURE_UNITS.PERCENT,
        min: 0,
        max: 100,
        read_only: false,
        has_feedback: true,
        keep_history: true,
        read: (status) => {
          if (inColourMode(status)) {
            const colour = parseColour(status.get(colourCode));
            return colour ? toPercent(colour.v, colours.v) : undefined;
          }
          return status.has(brightnessCode)
            ? toPercent(status.get(brightnessCode), brightness)
            : undefined;
        },
        write: (value, status) => {
          const percent = Number(value);
          if (percent <= 0) {
            return switchCode ? [{ code: switchCode, value: false }] : [];
          }
          if (inColourMode(status)) {
            const colour = parseColour(status.get(colourCode)) ?? {
              h: colours.h.min,
              s: colours.s.min,
            };
            const v = fromPercent(percent, colours.v);
            return [
              ...switchOn(status),
              { code: colourCode, value: JSON.stringify({ h: colour.h, s: colour.s, v }) },
            ];
          }
          return [
            ...switchOn(status),
            { code: brightnessCode, value: fromPercent(percent, brightness) },
          ];
        },
      });
    }

    if (temperatureCode) {
      descriptors.push({
        key: 'temperature',
        code: temperatureCode,
        name: 'Color temperature',
        category: DEVICE_FEATURE_CATEGORIES.LIGHT,
        type: DEVICE_FEATURE_TYPES.LIGHT.TEMPERATURE,
        min: MIN_MIRED,
        max: MAX_MIRED,
        read_only: false,
        has_feedback: true,
        keep_history: false,
        read: (status) =>
          status.has(temperatureCode)
            ? toMired(status.get(temperatureCode), temperature)
            : undefined,
        write: (value) => [
          ...(hasWorkMode ? [{ code: WORK_MODE_CODE, value: 'white' }] : []),
          { code: temperatureCode, value: fromMired(Number(value), temperature) },
        ],
      });
    }

    if (colourCode) {
      descriptors.push({
        key: 'color',
        code: colourCode,
        name: 'Color',
        category: DEVICE_FEATURE_CATEGORIES.LIGHT,
        type: DEVICE_FEATURE_TYPES.LIGHT.COLOR,
        min: 0,
        max: 0xffffff,
        read_only: false,
        has_feedback: true,
        keep_history: false,
        // The color alone, at full value: the brightness is its own feature.
        read: (status) => {
          const colour = parseColour(status.get(colourCode));
          return colour
            ? hsvToRgbInt(colour.h, Math.min(1, Math.max(0, ratio(colour.s, colours.s))), 1)
            : undefined;
        },
        write: (value, status) => {
          const { h, s } = rgbIntToHsv(Number(value));
          const current = parseColour(status.get(colourCode));
          // Keep the current colour brightness; a lamp leaving white mode
          // takes the brightness it had in white.
          let v = colours.v.max;
          if (current && current.v > colours.v.min) {
            v = current.v;
          } else if (brightnessCode && status.has(brightnessCode)) {
            v = fromPercent(toPercent(status.get(brightnessCode), brightness), colours.v);
          }
          return [
            ...(hasWorkMode ? [{ code: WORK_MODE_CODE, value: 'colour' }] : []),
            {
              code: colourCode,
              value: JSON.stringify({ h: scale(h / 360, colours.h), s: scale(s, colours.s), v }),
            },
          ];
        },
      });
    }

    return descriptors;
  },
};
