// -----------------------------------------------------------------------------
// Device type: PLUG (SMART+ plugs, power strips and wall switches).
//
// One on/off feature per outlet (`switch_1`, `switch_2`... or `switch`), plus
// the power metering of the models that have it: `cur_power` (W),
// `cur_voltage` (V) and `cur_current` (mA), integers with a decimal `scale`
// declared in the specifications.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { fromScaled } from './convert.js';
import { rangeOf } from './dataPoints.js';

const CATEGORIES = [
  'cz', // plug
  'pc', // power strip
  'kg', // wall switch
];

// Main outlet first: its feature keeps the plain `binary` key.
const MAIN_SWITCH_CODES = ['switch_1', 'switch'];
const EXTRA_SWITCH_CODES = ['switch_2', 'switch_3', 'switch_4', 'switch_5', 'switch_6'];

const METERS = [
  {
    key: 'power',
    code: 'cur_power',
    name: 'Power',
    type: DEVICE_FEATURE_TYPES.SWITCH.POWER,
    unit: DEVICE_FEATURE_UNITS.WATT,
    fallback: { min: 0, max: 50000, scale: 1 },
  },
  {
    key: 'voltage',
    code: 'cur_voltage',
    name: 'Voltage',
    type: DEVICE_FEATURE_TYPES.SWITCH.VOLTAGE,
    unit: DEVICE_FEATURE_UNITS.VOLT,
    fallback: { min: 0, max: 3000, scale: 1 },
  },
  {
    key: 'current',
    code: 'cur_current',
    name: 'Current',
    type: DEVICE_FEATURE_TYPES.SWITCH.CURRENT,
    unit: DEVICE_FEATURE_UNITS.MILLI_AMPERE,
    fallback: { min: 0, max: 30000, scale: 0 },
  },
];

function switchDescriptor(key, code, name) {
  return {
    key,
    code,
    name,
    category: DEVICE_FEATURE_CATEGORIES.SWITCH,
    type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
    min: 0,
    max: 1,
    read_only: false,
    has_feedback: true,
    keep_history: true,
    read: (status) => (status.has(code) ? (status.get(code) ? 1 : 0) : undefined),
    write: (value) => [{ code, value: Number(value) >= 1 }],
  };
}

export const plug = {
  key: 'plug',
  categories: CATEGORIES,

  /** Fallback for an unknown category: an outlet has a `switch_1`. */
  matches(points) {
    return MAIN_SWITCH_CODES.some((code) => points.has(code));
  },

  features(points) {
    const descriptors = [];
    const mainCode = MAIN_SWITCH_CODES.find((code) => points.has(code));
    if (mainCode) {
      descriptors.push(switchDescriptor('binary', mainCode, 'On/Off'));
    }
    EXTRA_SWITCH_CODES.filter((code) => points.has(code)).forEach((code) => {
      const index = code.split('_')[1];
      descriptors.push(switchDescriptor(`binary-${index}`, code, `On/Off ${index}`));
    });

    for (const meter of METERS.filter(({ code }) => points.has(code))) {
      const range = rangeOf(points.get(meter.code), meter.fallback);
      descriptors.push({
        key: meter.key,
        code: meter.code,
        name: meter.name,
        category: DEVICE_FEATURE_CATEGORIES.SWITCH,
        type: meter.type,
        unit: meter.unit,
        min: 0,
        max: fromScaled(range.max, range.scale),
        read_only: true,
        has_feedback: false,
        keep_history: true,
        read: (status) =>
          status.has(meter.code) ? fromScaled(status.get(meter.code), range.scale) : undefined,
      });
    }
    return descriptors;
  },
};
