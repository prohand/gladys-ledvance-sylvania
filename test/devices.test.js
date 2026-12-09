import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { buildDiscoveredDevice, modelDevice, readStates } from '../src/devices/index.js';
import { statusMap } from '../src/devices/dataPoints.js';
import { MAX_MIRED, MIN_MIRED } from '../src/devices/convert.js';
import {
  dimmableBulb,
  meteringPlug,
  plugSpec,
  rgbwBulb,
  rgbwSpec,
  thermometer,
} from './fakeCloud.js';

const gladys = createFakeGladys();
const keys = (model) => model.features.map((feature) => feature.key);
const feature = (model, key) => model.features.find((f) => f.key === key);
const stateOf = (model, status, key) =>
  readStates(model, status).find(
    (state) => state.device_feature_external_id === feature(model, key).external_id,
  )?.state;

test('a colour bulb gets on/off, brightness, temperature and color', () => {
  const model = modelDevice(gladys, rgbwBulb(), rgbwSpec());
  assert.equal(model.type, 'light');
  assert.equal(model.name, 'Living room bulb');
  assert.equal(model.externalId, gladys.externalIds('light', rgbwBulb().id).device);
  assert.deepEqual(keys(model), ['binary', 'brightness', 'temperature', 'color']);
  assert.equal(feature(model, 'binary').type, DEVICE_FEATURE_TYPES.LIGHT.BINARY);
  assert.equal(feature(model, 'brightness').unit, DEVICE_FEATURE_UNITS.PERCENT);
  assert.equal(feature(model, 'temperature').min, MIN_MIRED);
  assert.equal(feature(model, 'temperature').max, MAX_MIRED);

  const status = statusMap(rgbwBulb().status);
  assert.equal(stateOf(model, status, 'binary'), 1);
  assert.equal(stateOf(model, status, 'brightness'), 100);
  assert.equal(stateOf(model, status, 'temperature'), MAX_MIRED, 'temp 0 is the warm end');
  assert.equal(stateOf(model, status, 'color'), 0xff0000);
});

test('an older dimmable bulb without specifications uses the 25-255 scale', () => {
  const model = modelDevice(gladys, dimmableBulb(), null);
  assert.deepEqual(keys(model), ['binary', 'brightness']);
  const status = statusMap(dimmableBulb().status);
  assert.equal(stateOf(model, status, 'binary'), 0);
  assert.equal(stateOf(model, status, 'brightness'), 51);
  assert.deepEqual(feature(model, 'brightness').write(100, status), [
    { code: 'switch_led', value: true },
    { code: 'bright_value', value: 255 },
  ]);
});

test('a plug gets its outlet and its power metering, scaled', () => {
  const model = modelDevice(gladys, meteringPlug(), plugSpec());
  assert.equal(model.type, 'plug');
  assert.deepEqual(keys(model), ['binary', 'power', 'voltage', 'current']);
  assert.equal(feature(model, 'binary').category, DEVICE_FEATURE_CATEGORIES.SWITCH);
  assert.equal(feature(model, 'power').unit, DEVICE_FEATURE_UNITS.WATT);
  assert.equal(feature(model, 'power').max, 5000);
  assert.equal(feature(model, 'power').read_only, true);
  assert.equal(feature(model, 'power').write, undefined);
  const status = statusMap(meteringPlug().status);
  assert.equal(stateOf(model, status, 'power'), 52.3);
  assert.equal(stateOf(model, status, 'voltage'), 230.1);
  assert.equal(stateOf(model, status, 'current'), 245);
});

test('a power strip gets one feature per outlet', () => {
  const strip = {
    id: 'strip1',
    name: 'Strip',
    category: 'pc',
    status: [
      { code: 'switch_1', value: true },
      { code: 'switch_2', value: false },
      { code: 'switch_3', value: true },
    ],
  };
  const model = modelDevice(gladys, strip, null);
  assert.deepEqual(keys(model), ['binary', 'binary-2', 'binary-3']);
  assert.deepEqual(feature(model, 'binary-2').write(1), [{ code: 'switch_2', value: true }]);
});

test('an unknown category is recognized from its data points, other devices are skipped', () => {
  const lamp = { id: 'x', name: 'Lamp', category: 'zzz', status: [{ code: 'switch_led' }] };
  assert.equal(modelDevice(gladys, lamp, null).type, 'light');
  assert.equal(modelDevice(gladys, thermometer(), null), null);
  assert.equal(modelDevice(gladys, { name: 'no id' }, null), null);
});

test('the brightness follows the colour in colour mode', () => {
  const model = modelDevice(gladys, rgbwBulb(), rgbwSpec());
  const status = statusMap(rgbwBulb().status);
  status.set('work_mode', 'colour');
  status.set('colour_data_v2', '{"h":120,"s":1000,"v":495}');
  assert.equal(stateOf(model, status, 'brightness'), 50);
  assert.deepEqual(feature(model, 'brightness').write(100, status), [
    { code: 'colour_data_v2', value: '{"h":120,"s":1000,"v":1000}' },
  ]);
  assert.deepEqual(feature(model, 'brightness').write(0, status), [
    { code: 'switch_led', value: false },
  ]);
});

test('setting a color or a temperature switches the work mode', () => {
  const model = modelDevice(gladys, rgbwBulb(), rgbwSpec());
  const status = statusMap(rgbwBulb().status);
  // White mode at full brightness: the colour takes that brightness.
  assert.deepEqual(feature(model, 'color').write(0x0000ff, status), [
    { code: 'work_mode', value: 'colour' },
    { code: 'colour_data_v2', value: '{"h":240,"s":1000,"v":1000}' },
  ]);
  assert.deepEqual(feature(model, 'temperature').write(MIN_MIRED, status), [
    { code: 'work_mode', value: 'white' },
    { code: 'temp_value_v2', value: 1000 },
  ]);
});

test('every published feature carries name, min, max, read_only and has_feedback', () => {
  const models = [
    modelDevice(gladys, rgbwBulb(), rgbwSpec()),
    modelDevice(gladys, dimmableBulb(), null),
    modelDevice(gladys, meteringPlug(), plugSpec()),
  ];
  for (const model of models) {
    const device = buildDiscoveredDevice(model);
    assert.equal(device.external_id, model.externalId);
    for (const published of device.features) {
      assert.equal(typeof published.name, 'string');
      assert.ok(Number.isFinite(published.min) && Number.isFinite(published.max));
      assert.equal(typeof published.read_only, 'boolean');
      assert.equal(typeof published.has_feedback, 'boolean');
      assert.equal(published.read, undefined, 'the descriptor functions stay in the code');
      assert.ok(published.external_id.startsWith(`${model.externalId}:`));
    }
  }
});

test('the fake Gladys accepts the discovered devices', async () => {
  const fake = createFakeGladys();
  await fake.connect();
  await fake.publishDiscoveredDevices([
    buildDiscoveredDevice(modelDevice(fake, rgbwBulb(), rgbwSpec())),
    buildDiscoveredDevice(modelDevice(fake, meteringPlug(), plugSpec())),
  ]);
  assert.equal(fake.fake.discoveredDevices.length, 2);
});
