// -----------------------------------------------------------------------------
// In-memory LEDVANCE cloud, served through an injected `fetch`: the tests
// never touch the network. It answers the few OpenAPI routes the client
// uses, applies the commands to the device status, and records every call.
// -----------------------------------------------------------------------------

const json = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status === 200 ? 'OK' : 'Error',
  json: async () => body,
});

const spec = (functions, status = []) => ({ category: 'dj', functions, status });
const integer = (min, max, scale = 0) => JSON.stringify({ min, max, scale, step: 1 });

// A colour + tunable white bulb (current `_v2` codes), lit in white mode.
export const rgbwBulb = () => ({
  id: 'bf1a2b3c4d5e6f7a8b9c',
  name: 'Living room bulb',
  category: 'dj',
  product_name: 'SMART+ WiFi Classic Multicolour',
  online: true,
  status: [
    { code: 'switch_led', value: true },
    { code: 'work_mode', value: 'white' },
    { code: 'bright_value_v2', value: 1000 },
    { code: 'temp_value_v2', value: 0 },
    { code: 'colour_data_v2', value: '{"h":0,"s":1000,"v":1000}' },
  ],
});

export const rgbwSpec = () =>
  spec([
    { code: 'switch_led', type: 'Boolean', values: '{}' },
    { code: 'work_mode', type: 'Enum', values: '{"range":["white","colour","scene","music"]}' },
    { code: 'bright_value_v2', type: 'Integer', values: integer(10, 1000) },
    { code: 'temp_value_v2', type: 'Integer', values: integer(0, 1000) },
    {
      code: 'colour_data_v2',
      type: 'Json',
      values: JSON.stringify({
        h: { min: 0, max: 360, scale: 0, step: 1 },
        s: { min: 0, max: 1000, scale: 0, step: 1 },
        v: { min: 0, max: 1000, scale: 0, step: 1 },
      }),
    },
  ]);

// An older dimmable bulb (0-255 codes), switched off, whose specifications
// the cloud refuses: the standard ranges apply.
export const dimmableBulb = () => ({
  id: 'bf9f8e7d6c5b4a3f2e1d',
  name: 'Hall bulb',
  category: 'dj',
  online: true,
  status: [
    { code: 'switch_led', value: false },
    { code: 'bright_value', value: 140 },
  ],
});

// A plug with power metering.
export const meteringPlug = () => ({
  id: 'bf0011223344556677aa',
  name: 'TV plug',
  category: 'cz',
  online: true,
  status: [
    { code: 'switch_1', value: true },
    { code: 'cur_power', value: 523 },
    { code: 'cur_voltage', value: 2301 },
    { code: 'cur_current', value: 245 },
  ],
});

export const plugSpec = () =>
  spec(
    [{ code: 'switch_1', type: 'Boolean', values: '{}' }],
    [
      { code: 'switch_1', type: 'Boolean', values: '{}' },
      { code: 'cur_power', type: 'Integer', values: integer(0, 50000, 1) },
      { code: 'cur_voltage', type: 'Integer', values: integer(0, 5000, 1) },
      { code: 'cur_current', type: 'Integer', values: integer(0, 30000) },
    ],
  );

// A device of another kind: not handled by the integration.
export const thermometer = () => ({
  id: 'bfthermo000000000001',
  name: 'Thermometer',
  category: 'wsdcg',
  online: true,
  status: [{ code: 'va_temperature', value: 215 }],
});

export function createFakeCloud({
  devices = [rgbwBulb(), dimmableBulb(), meteringPlug(), thermometer()],
  specs = { [rgbwBulb().id]: rgbwSpec(), [meteringPlug().id]: plugSpec() },
} = {}) {
  const cloud = {
    devices,
    specs,
    calls: [],
    // { code, msg } answered by the next request (then cleared).
    nextError: null,
    // HTTP status answered by every request (network trouble).
    httpStatus: null,
    tokens: 0,
  };

  cloud.device = (id) => cloud.devices.find((device) => device.id === id);
  cloud.status = (id, code) => cloud.device(id).status.find((entry) => entry.code === code)?.value;
  cloud.commands = () => cloud.calls.filter((call) => call.path.endsWith('/commands'));

  cloud.fetch = async (url, init = {}) => {
    const { pathname, searchParams } = new URL(url);
    const call = {
      method: init.method ?? 'GET',
      path: pathname,
      query: Object.fromEntries(searchParams),
      headers: init.headers ?? {},
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    cloud.calls.push(call);
    if (cloud.httpStatus) {
      return json({}, cloud.httpStatus);
    }
    if (cloud.nextError) {
      const { code, msg } = cloud.nextError;
      cloud.nextError = null;
      return json({ success: false, code, msg, t: 0 });
    }
    if (pathname === '/v1.0/token') {
      cloud.tokens += 1;
      return json({
        success: true,
        result: { access_token: `token-${cloud.tokens}`, expire_time: 7200, uid: 'u1' },
      });
    }
    if (!call.headers.access_token) {
      return json({ success: false, code: 1010, msg: 'token invalid' });
    }
    if (pathname === '/v1.0/iot-01/associated-users/devices') {
      return json({
        success: true,
        result: { devices: structuredClone(cloud.devices), has_more: false, last_row_key: '' },
      });
    }
    const match = pathname.match(/^\/v1\.0\/devices\/([^/]+)\/(specifications|status|commands)$/);
    const device = match && cloud.device(match[1]);
    if (!device) {
      return json({ success: false, code: 2001, msg: 'device is offline or not exist' });
    }
    if (match[2] === 'specifications') {
      return cloud.specs[device.id]
        ? json({ success: true, result: cloud.specs[device.id] })
        : json({ success: false, code: 1106, msg: 'permission deny' });
    }
    if (match[2] === 'status') {
      return json({ success: true, result: device.status });
    }
    for (const { code, value } of call.body.commands) {
      const entry = device.status.find((item) => item.code === code);
      if (entry) {
        entry.value = value;
      } else {
        device.status.push({ code, value });
      }
    }
    return json({ success: true, result: true });
  };

  return cloud;
}
