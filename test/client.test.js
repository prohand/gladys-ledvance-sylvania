import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CloudError, LedvanceCloud, REGIONS, sign, signedUrl } from '../src/tuya/client.js';
import { createFakeCloud } from './fakeCloud.js';

const client = (cloud, options = {}) =>
  new LedvanceCloud({
    accessId: 'id',
    accessSecret: 'secret',
    region: 'eu',
    fetch: cloud.fetch,
    ...options,
  });

test('the signature matches the example of the cloud documentation', () => {
  // Example values of the platform's "Sign requests" documentation.
  const common = {
    clientId: '1KAD46OrT9HafiKdsXeg',
    secret: '4OHBOnWOqaEC1mWXOpVL3yV50s0qGSRC',
    t: '1588925778000',
    nonce: '5138cc3a9033d69856923fd07b491173',
    method: 'GET',
    signedHeaders: {
      area_id: '29a33e8796834b1efa6',
      call_id: '8afdb70ab2ed11eb85290242ac130003',
    },
  };
  assert.equal(
    sign({ ...common, url: '/v1.0/token?grant_type=1' }),
    '9E48A3E93B302EEECC803C7241985D0A34EB944F40FB573C7B5C2A82158AF13E',
  );
  assert.equal(
    sign({
      ...common,
      accessToken: '3f4eda2bdec17232f67c0b188af3eec1',
      url: '/v2.0/apps/schema/users?page_no=1&page_size=50',
    }),
    'AE4481C692AA80B25F3A7E12C3A5FD9BBF6251539DD78E565A1A72A508A88784',
  );
});

test('the signed url sorts the query and skips the empty values', () => {
  assert.equal(signedUrl('/v1.0/x'), '/v1.0/x');
  assert.equal(
    signedUrl('/v1.0/x', { size: 100, last_row_key: undefined, a: 'b' }),
    '/v1.0/x?a=b&size=100',
  );
});

test('requests are signed with a token fetched once and reused', async () => {
  const cloud = createFakeCloud();
  const api = client(cloud);
  await api.listDevices();
  await api.getStatus(cloud.devices[0].id);
  assert.equal(cloud.tokens, 1);
  assert.ok(cloud.calls[0].path.endsWith('/v1.0/token'));
  assert.ok(cloud.calls[0].headers.access_token === undefined);
  for (const call of cloud.calls.slice(1)) {
    assert.equal(call.headers.access_token, 'token-1');
    assert.equal(call.headers.client_id, 'id');
    assert.equal(call.headers.sign_method, 'HMAC-SHA256');
    assert.match(call.headers.sign, /^[0-9A-F]{64}$/);
  }
  assert.ok(!JSON.stringify(cloud.calls).includes('"secret"'), 'the secret is never sent');
});

test('parallel requests share one token request', async () => {
  const cloud = createFakeCloud();
  const api = client(cloud);
  await Promise.all([api.listDevices(), api.listDevices()]);
  assert.equal(cloud.tokens, 1);
});

test('an expired token is renewed, and the request replayed once', async () => {
  const cloud = createFakeCloud();
  let now = 0;
  const api = client(cloud, { now: () => now });
  await api.listDevices();
  now = 7200 * 1000; // past the expiry
  await api.listDevices();
  assert.equal(cloud.tokens, 2);

  cloud.nextError = { code: 1010, msg: 'token invalid' };
  const devices = await api.listDevices();
  assert.equal(devices.length, cloud.devices.length);
  assert.equal(cloud.tokens, 3);
});

test('cloud errors carry their code', async () => {
  const cloud = createFakeCloud();
  const api = client(cloud);
  cloud.nextError = { code: 1004, msg: 'sign invalid' };
  await assert.rejects(api.listDevices(), (err) => err instanceof CloudError && err.code === 1004);

  cloud.httpStatus = 503;
  await assert.rejects(api.listDevices(), (err) => err.code === 'http_503');
});

test('a client without credentials refuses to call the cloud', async () => {
  const cloud = createFakeCloud();
  const api = client(cloud, { accessId: '', accessSecret: '' });
  assert.equal(api.configured, false);
  await assert.rejects(api.listDevices(), (err) => err.code === 'not_configured');
  assert.equal(cloud.calls.length, 0);
});

test('the device list follows the pagination', async () => {
  const cloud = createFakeCloud();
  const pages = [
    { devices: [{ id: 'a' }], has_more: true, last_row_key: 'k1' },
    { devices: [{ id: 'b' }], has_more: false, last_row_key: '' },
  ];
  const queries = [];
  const fetchImpl = async (url, init) => {
    if (url.includes('/token')) {
      return cloud.fetch(url, init);
    }
    queries.push(Object.fromEntries(new URL(url).searchParams));
    return { ok: true, json: async () => ({ success: true, result: pages.shift() }) };
  };
  const devices = await client(cloud, { fetch: fetchImpl }).listDevices();
  assert.deepEqual(
    devices.map((device) => device.id),
    ['a', 'b'],
  );
  assert.equal(queries[1].last_row_key, 'k1');
});

test('the query is signed raw and sent url-encoded', async () => {
  const cloud = createFakeCloud();
  const urls = [];
  const fetchImpl = async (url, init) => {
    urls.push(url);
    return cloud.fetch(url, init);
  };
  await client(cloud, { fetch: fetchImpl }).request(
    'GET',
    '/v1.0/iot-01/associated-users/devices',
    {
      query: { last_row_key: 'a+b=c' },
    },
  );
  assert.ok(urls.at(-1).endsWith('/devices?last_row_key=a%2Bb%3Dc'));
  assert.equal(signedUrl('/v1.0/x', { last_row_key: 'a+b=c' }), '/v1.0/x?last_row_key=a+b=c');
});

test('the commands are posted as a JSON body', async () => {
  const cloud = createFakeCloud();
  const id = cloud.devices[0].id;
  await client(cloud).sendCommands(id, [{ code: 'switch_led', value: false }]);
  const [command] = cloud.commands();
  assert.equal(command.method, 'POST');
  assert.equal(command.headers['Content-Type'], 'application/json');
  assert.deepEqual(command.body, { commands: [{ code: 'switch_led', value: false }] });
  assert.equal(cloud.status(id, 'switch_led'), false);
});

test('every region is an https endpoint, the unknown one falls back to Europe', () => {
  for (const url of Object.values(REGIONS)) {
    assert.match(url, /^https:\/\//);
  }
  const cloud = createFakeCloud();
  assert.equal(client(cloud, { region: 'mars' }).baseUrl, REGIONS.eu);
});
