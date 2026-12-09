// End-to-end: the real wiring (src/app.js) against the SDK's fake Gladys and
// the in-memory cloud of test/fakeCloud.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { DEVICE_TRANSPORTS, validateWidgetContent } from '@gladysassistant/integration-sdk';
import { registerHandlers } from '../src/app.js';
import { MESSAGES, OVERVIEW_WIDGET, TRIGGERS } from '../src/service.js';
import { createFakeCloud, dimmableBulb, meteringPlug, rgbwBulb } from './fakeCloud.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

const CONFIG = { access_id: 'id', access_secret: 'secret', region: 'eu', poll_frequency: 120 };

/** A connected integration, its service, the fake cloud. Stopped after the test. */
async function start(t, { config = CONFIG, cloud = createFakeCloud() } = {}) {
  const gladys = createFakeGladys({ config });
  const service = registerHandlers(gladys, { fetch: cloud.fetch, sleep: async () => {} });
  t.after(() => service.stop());
  await gladys.connect();
  return { gladys, service, cloud };
}

const ids = (gladys, type, id) => gladys.externalIds(type, id);
const bulbIds = (gladys) => ids(gladys, 'light', rgbwBulb().id);
const plugIds = (gladys) => ids(gladys, 'plug', meteringPlug().id);
const hallIds = (gladys) => ids(gladys, 'light', dimmableBulb().id);

test('on connection, the supported devices, their states and badges are published', async (t) => {
  const { gladys } = await start(t);
  const names = gladys.fake.discoveredDevices.map((device) => device.name);
  assert.deepEqual(
    names,
    ['Living room bulb', 'Hall bulb', 'TV plug'],
    'the thermometer is skipped',
  );
  assert.equal(gladys.fake.lastState(bulbIds(gladys).feature('binary')), 1);
  assert.equal(gladys.fake.lastState(bulbIds(gladys).feature('brightness')), 100);
  assert.equal(gladys.fake.lastState(plugIds(gladys).feature('power')), 52.3);
  assert.equal(gladys.fake.lastState(hallIds(gladys).feature('binary')), 0);
  assert.deepEqual(
    gladys.fake.transports.map((entry) => entry.transport),
    [DEVICE_TRANSPORTS.CLOUD, DEVICE_TRANSPORTS.CLOUD, DEVICE_TRANSPORTS.CLOUD],
  );
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first read fires no trigger');
});

test('without credentials, the Configuration screen says what to fill in', async (t) => {
  const { gladys, cloud } = await start(t, { config: {} });
  assert.equal(cloud.calls.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.NOT_CONFIGURED);
});

test('refused credentials are reported, then the new config is applied', async (t) => {
  const cloud = createFakeCloud();
  cloud.nextError = { code: 1004, msg: 'sign invalid' };
  const { gladys } = await start(t, { cloud });
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.BAD_CREDENTIALS);

  await gladys.fake.configUpdated({ ...CONFIG, access_secret: 'fixed' });
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.equal(gladys.fake.discoveredDevices.length, 3);
});

test('a Gladys command reaches the cloud and its state comes back', async (t) => {
  const { gladys, cloud } = await start(t);
  const device = gladys.fake.discoveredDevices.find((d) => d.name === 'Hall bulb');
  const brightness = device.features.find((f) => f.external_id.endsWith(':brightness'));
  const ack = await gladys.fake.setValue(device, brightness, 100);
  assert.equal(ack.success, true);
  assert.deepEqual(cloud.commands().at(-1).body.commands, [
    { code: 'switch_led', value: true },
    { code: 'bright_value', value: 255 },
  ]);
  assert.equal(gladys.fake.lastState(hallIds(gladys).feature('binary')), 1);
  assert.equal(gladys.fake.lastState(hallIds(gladys).feature('brightness')), 100);
});

test('a command to an offline device, or a read-only feature, is acked as failed', async (t) => {
  const cloud = createFakeCloud();
  cloud.device(rgbwBulb().id).online = false;
  const { gladys } = await start(t, { cloud });
  const bulb = gladys.fake.discoveredDevices.find((d) => d.name === 'Living room bulb');
  const ack = await gladys.fake.setValue(bulb, bulb.features[0], 0);
  assert.equal(ack.success, false);
  assert.match(ack.error, /offline/);

  const plug = gladys.fake.discoveredDevices.find((d) => d.name === 'TV plug');
  const power = plug.features.find((f) => f.external_id.endsWith(':power'));
  assert.equal((await gladys.fake.setValue(plug, power, 1)).success, false);
  assert.equal(cloud.commands().length, 0);
});

test('a device going offline and back fires device_connection_changed', async (t) => {
  const { gladys, service, cloud } = await start(t);
  cloud.device(rgbwBulb().id).online = false;
  await service.refresh();
  cloud.device(rgbwBulb().id).online = true;
  await service.refresh();
  await service.refresh();

  const events = gladys.fake.sceneEvents.filter((e) => e.key === TRIGGERS.CONNECTION_CHANGED);
  assert.deepEqual(
    events.map((e) => e.data),
    [
      { device: bulbIds(gladys).device, status: 'offline', device_name: 'Living room bulb' },
      { device: bulbIds(gladys).device, status: 'online', device_name: 'Living room bulb' },
    ],
  );
  const offlineBadge = gladys.fake.transports.find(
    (entry) =>
      entry.device_external_id === bulbIds(gladys).device &&
      entry.transport === DEVICE_TRANSPORTS.UNREACHABLE,
  );
  assert.ok(offlineBadge, 'the offline bulb is shown unreachable');
});

test('a device added to the account fires new_device_found and is published', async (t) => {
  const { gladys, service, cloud } = await start(t);
  cloud.devices.push({
    id: 'bfnew000000000000001',
    name: 'Kitchen strip',
    category: 'dd',
    online: true,
    status: [{ code: 'switch_led', value: false }],
  });
  await service.refresh();
  const [event] = gladys.fake.sceneEvents;
  assert.deepEqual(event, {
    key: TRIGGERS.NEW_DEVICE,
    data: { device_type: 'light', device_name: 'Kitchen strip', online: true },
  });
  assert.equal(gladys.fake.discoveredDevices.length, 4);
});

test('the scene event data only carries the keys the triggers declare', async (t) => {
  const { gladys, service, cloud } = await start(t);
  cloud.device(meteringPlug().id).online = false;
  cloud.devices.push({
    id: 'n1',
    name: 'New',
    category: 'cz',
    online: true,
    status: [{ code: 'switch_1', value: false }],
  });
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 2);
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = declarationOf('scene_triggers', key);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}: data.${name} is not declared`);
      assert.ok(value === null || typeof value !== 'object');
    }
    for (const field of trigger.fields.filter((f) => f.options)) {
      const values = field.options.map((option) => option.value);
      assert.ok(values.includes(data[field.key]), `${key}: ${data[field.key]} is not an option`);
    }
  }
});

test('the scan request re-reads the account and re-publishes the devices', async (t) => {
  const { gladys, cloud } = await start(t);
  const before = cloud.calls.length;
  await gladys.fake.scanRequest();
  assert.ok(cloud.calls.length > before);
  // The refused specifications are asked again on a scan.
  const specs = cloud.calls.filter((c) => c.path.endsWith(`${dimmableBulb().id}/specifications`));
  assert.equal(specs.length, 2);
  assert.equal(gladys.fake.discoveredDevices.length, 3);
});

test('test_connection reports what was found, or why it failed', async (t) => {
  const { gladys, cloud } = await start(t);
  const ok = await gladys.fake.action('test_connection', {});
  assert.equal(ok.success, true);
  assert.match(ok.data.message.en, /2 light\(s\) and 1 plug/);
  assert.ok(ok.data.message.fr && ok.data.message.de && ok.data.message.es);

  cloud.nextError = { code: 28841002, msg: 'subscription expired' };
  const failed = await gladys.fake.action('test_connection', {});
  assert.deepEqual(failed.data.message, MESSAGES.NO_PERMISSION);

  cloud.devices.length = 0;
  const empty = await gladys.fake.action('test_connection', {});
  assert.match(empty.data.message.en, /no device found/);
});

test('scene action refresh_devices returns the declared counts', async (t) => {
  const { gladys, cloud } = await start(t);
  cloud.device(meteringPlug().id).online = false;
  const ack = await gladys.fake.sceneAction('refresh_devices', {});
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, { online_count: 2, offline_count: 1, lights_on: 1 });
  const declared = keysOf(declarationOf('scene_actions', 'refresh_devices').outputs);
  assert.deepEqual(Object.keys(ack.data.outputs).sort(), declared.sort());
});

test('scene action turn_off_all switches off the lights, the plugs on demand', async (t) => {
  const { gladys, cloud } = await start(t);
  const lights = await gladys.fake.sceneAction('turn_off_all', { scope: 'lights' });
  assert.deepEqual(lights.data.outputs, { switched_off: 1 });
  assert.equal(cloud.status(rgbwBulb().id, 'switch_led'), false);
  assert.equal(cloud.status(meteringPlug().id, 'switch_1'), true, 'the plug stays on');
  assert.equal(gladys.fake.lastState(bulbIds(gladys).feature('binary')), 0);

  const all = await gladys.fake.sceneAction('turn_off_all', { scope: 'all' });
  assert.deepEqual(all.data.outputs, { switched_off: 1 });
  assert.equal(cloud.status(meteringPlug().id, 'switch_1'), false);
});

test('scene action flash_light blinks the light and restores its state', async (t) => {
  const { gladys, cloud } = await start(t);
  const ack = await gladys.fake.sceneAction('flash_light', {
    device: bulbIds(gladys).device,
    times: 2,
  });
  assert.deepEqual(ack.data.outputs, { flashes: 2 });
  assert.deepEqual(
    cloud.commands().map((call) => call.body.commands[0].value),
    [false, true, false, true],
  );
  assert.equal(cloud.status(rgbwBulb().id, 'switch_led'), true);

  const unknown = await gladys.fake.sceneAction('flash_light', { device: 'ext:nope', times: 1 });
  assert.equal(unknown.success, false);
});

test('the overview widget fits the vocabulary and shows each device', async (t) => {
  const { gladys, cloud, service } = await start(t);
  cloud.device(meteringPlug().id).online = false;
  await service.refresh();
  const ack = await gladys.fake.widgetGet(OVERVIEW_WIDGET, { settings: {}, language: 'fr' });
  assert.equal(ack.success, true);
  const { content } = ack.data;
  assert.deepEqual(validateWidgetContent(content), []);
  const [lightsOn, online] = content.components;
  assert.equal(lightsOn.value, '1/2');
  assert.equal(online.value, '2/3');
  const rows = content.components.find((c) => c.type === 'status').items;
  assert.deepEqual(
    rows.map((row) => [row.label, row.value.en]),
    [
      ['Living room bulb', 'On · 100 %'],
      ['Hall bulb', 'Off'],
      ['TV plug', 'Offline'],
    ],
  );
  assert.ok(gladys.fake.widgetRefreshes.length > 0, 'the widget is nudged on changes');
});

test('the widget shows a hint before any device, and its buttons act', async (t) => {
  const empty = await start(t, { config: {} });
  const ack = await empty.gladys.fake.widgetGet(OVERVIEW_WIDGET, { settings: {} });
  const { content } = ack.data;
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');

  const { gladys, cloud } = await start(t);
  const off = await gladys.fake.widgetAction(OVERVIEW_WIDGET, 'turn_off_all', {}, {});
  assert.equal(off.success, true);
  assert.equal(cloud.status(rgbwBulb().id, 'switch_led'), false);
  const refresh = await gladys.fake.widgetAction(OVERVIEW_WIDGET, 'refresh', {}, {});
  assert.equal(refresh.success, true);
  assert.match(refresh.data.message.en, /3\/3/);
  const unknown = await gladys.fake.widgetAction(OVERVIEW_WIDGET, 'nope', {}, {});
  assert.equal(unknown.success, false);
});

test('concurrent refreshes share one cloud read and fire each transition once', async (t) => {
  const { gladys, service, cloud } = await start(t);
  cloud.device(rgbwBulb().id).online = false;
  const before = cloud.calls.length;
  await Promise.all([service.refresh(), service.refresh()]);
  assert.equal(cloud.calls.length - before, 1);
  assert.equal(gladys.fake.sceneEvents.length, 1);
});

test('a disconnection stops the refresh loop', async (t) => {
  const { gladys, service } = await start(t);
  assert.ok(service.timer);
  await gladys.disconnect();
  assert.equal(service.timer, null);
});
