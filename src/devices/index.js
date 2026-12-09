// -----------------------------------------------------------------------------
// Device registry.
//
// Each device type lives in its own file and exposes the same shape:
//   - key                : short identifier, the `type` of the external ids
//   - categories         : cloud product categories it handles
//   - matches(points)    : fallback for a category it does not list
//   - features(points)   : feature descriptors built from the data points of
//     ONE device. A descriptor carries the Gladys feature fields (`name`,
//     `category`, `type`, `unit`, `min`, `max`, `read_only`, `has_feedback`:
//     all of them, Gladys stores them NOT NULL), its data point `code`,
//     `read(status)` → the Gladys value (undefined when unknown) and, for a
//     controllable feature, `write(value, status)` → the cloud commands.
//
// A device "model" is the type + descriptors of one cloud device, with its
// Gladys external ids (`gladys.externalIds(type, cloud device id)`: the id the
// platform gives the device, never its name).
// -----------------------------------------------------------------------------

import { light } from './light.js';
import { plug } from './plug.js';
import { describeDataPoints } from './dataPoints.js';

export const DEVICE_TYPES = [light, plug];

// Fields of a descriptor that make the published Gladys feature.
const FEATURE_FIELDS = [
  'name',
  'category',
  'type',
  'unit',
  'min',
  'max',
  'read_only',
  'has_feedback',
  'keep_history',
];

/** The device type handling a cloud device, or undefined (not supported). */
export function deviceTypeOf(cloudDevice, points) {
  return (
    DEVICE_TYPES.find((type) => type.categories.includes(cloudDevice.category)) ??
    DEVICE_TYPES.find((type) => type.matches(points))
  );
}

/**
 * Model of one cloud device, or null when it is not a supported light/plug.
 * @param {object} cloudDevice entry of the cloud device list
 * @param {object} [spec] its specifications (ranges); null when unavailable
 */
export function modelDevice(gladys, cloudDevice, spec) {
  if (!cloudDevice?.id) {
    return null;
  }
  const points = describeDataPoints(spec, cloudDevice.status);
  const type = deviceTypeOf(cloudDevice, points);
  if (!type) {
    return null;
  }
  const ids = gladys.externalIds(type.key, cloudDevice.id);
  const features = type
    .features(points)
    .map((descriptor) => ({ ...descriptor, external_id: ids.feature(descriptor.key) }));
  if (features.length === 0) {
    return null;
  }
  return {
    id: cloudDevice.id,
    type: type.key,
    externalId: ids.device,
    name: cloudDevice.name || cloudDevice.product_name || cloudDevice.id,
    features,
  };
}

/** Discovery payload of a device model. */
export function buildDiscoveredDevice(model) {
  return {
    name: model.name,
    external_id: model.externalId,
    features: model.features.map((descriptor) => {
      const feature = { external_id: descriptor.external_id };
      for (const field of FEATURE_FIELDS) {
        if (descriptor[field] !== undefined) {
          feature[field] = descriptor[field];
        }
      }
      return feature;
    }),
  };
}

/** States of a model from a status Map, in the publishStates format. */
export function readStates(model, status) {
  return model.features
    .map((descriptor) => ({
      device_feature_external_id: descriptor.external_id,
      state: descriptor.read(status),
    }))
    .filter(({ state }) => Number.isFinite(state));
}

/** The on/off descriptor of a model (`binary` key). */
export function powerFeature(model) {
  return model.features.find((descriptor) => descriptor.key === 'binary');
}
