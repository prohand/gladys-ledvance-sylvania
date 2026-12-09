// -----------------------------------------------------------------------------
// LEDVANCE / SYLVANIA SMART+ WiFi cloud client.
//
// The SMART+ WiFi range runs on the Tuya IoT platform: the LEDVANCE and
// SYLVANIA apps, like Smart Life, are Tuya apps. The documented way in for a
// third party is the Tuya Cloud OpenAPI: the user creates a cloud project on
// platform.tuya.com, links the app account holding the lamps, and gives the
// project's Access ID / Access Secret to the integration.
//
// Every request is signed (HMAC-SHA256, "new" signature algorithm):
//   sign = HMAC(secret, client_id [+ access_token] + t + nonce + stringToSign)
//   stringToSign = METHOD \n SHA256(body) \n <signed headers> \n path?sorted_query
// The secret never leaves this module and is never logged.
// -----------------------------------------------------------------------------

import { createHash, createHmac } from 'node:crypto';

// Data centers of the Tuya cloud projects: the user picks the one their
// project was created in (shown on platform.tuya.com, "Data Center").
export const REGIONS = {
  eu: 'https://openapi.tuyaeu.com',
  weu: 'https://openapi-weaz.tuyaeu.com',
  us: 'https://openapi.tuyaus.com',
  eus: 'https://openapi-ueaz.tuyaus.com',
  cn: 'https://openapi.tuyacn.com',
  in: 'https://openapi.tuyain.com',
};

// Error codes the platform answers when the access token is no longer valid:
// get a fresh one and replay the request once.
const TOKEN_INVALID_CODES = new Set([1010, 1011]);

// Renew the token a minute before the platform expires it.
const TOKEN_MARGIN_MS = 60_000;

const REQUEST_TIMEOUT_MS = 10_000;
const PAGE_SIZE = 100;
// A runaway pagination (a has_more that never clears) must not loop forever.
const MAX_PAGES = 20;

const EMPTY_BODY_SHA256 = createHash('sha256').update('').digest('hex');

/** Error answered by the cloud (`success: false`), with its numeric code. */
export class CloudError extends Error {
  constructor(code, message) {
    super(`LEDVANCE cloud error ${code}: ${message}`);
    this.name = 'CloudError';
    this.code = code;
  }
}

/**
 * Build the signed path of a request: the path, then the query sorted by key,
 * NOT url-encoded (the platform signs the raw values).
 */
export function signedUrl(path, query = {}, encode = (value) => value) {
  const keys = Object.keys(query)
    .filter((key) => query[key] !== undefined && query[key] !== null)
    .sort();
  if (keys.length === 0) {
    return path;
  }
  return `${path}?${keys.map((key) => `${key}=${encode(String(query[key]))}`).join('&')}`;
}

/**
 * Compute the `sign` header of a request. `signedHeaders` are the headers
 * listed in a `Signature-Headers` header, in order (none in this client).
 */
export function sign({
  clientId,
  secret,
  accessToken = '',
  t,
  nonce = '',
  method,
  url,
  body = '',
  signedHeaders = {},
}) {
  const bodyHash = body ? createHash('sha256').update(body).digest('hex') : EMPTY_BODY_SHA256;
  const headers = Object.entries(signedHeaders)
    .map(([key, value]) => `${key}:${value}\n`)
    .join('');
  const stringToSign = `${method}\n${bodyHash}\n${headers}\n${url}`;
  return createHmac('sha256', secret)
    .update(`${clientId}${accessToken}${t}${nonce}${stringToSign}`)
    .digest('hex')
    .toUpperCase();
}

export class LedvanceCloud {
  /**
   * @param {object} options
   * @param {string} options.accessId     Access ID of the cloud project
   * @param {string} options.accessSecret Access Secret of the cloud project
   * @param {string} options.region       key of REGIONS
   * @param {typeof fetch} [options.fetch] injected in the tests
   * @param {() => number} [options.now]   injected in the tests
   */
  constructor({ accessId, accessSecret, region, fetch: fetchImpl = fetch, now = Date.now }) {
    this.accessId = accessId;
    this.accessSecret = accessSecret;
    this.baseUrl = REGIONS[region] ?? REGIONS.eu;
    this.fetch = fetchImpl;
    this.now = now;
    this.token = null;
    this.tokenExpiresAt = 0;
    // In-flight token request, shared by the requests that need one at once.
    this.tokenRequest = null;
  }

  get configured() {
    return Boolean(this.accessId && this.accessSecret);
  }

  async request(method, path, { query, body, auth = true, retried = false } = {}) {
    if (!this.configured) {
      throw new CloudError('not_configured', 'Access ID and Access Secret are missing');
    }
    const accessToken = auth ? await this.getToken() : '';
    const url = signedUrl(path, query);
    const payload = body === undefined ? '' : JSON.stringify(body);
    const t = String(this.now());
    const headers = {
      client_id: this.accessId,
      t,
      sign_method: 'HMAC-SHA256',
      sign: sign({
        clientId: this.accessId,
        secret: this.accessSecret,
        accessToken,
        t,
        method,
        url,
        body: payload,
      }),
    };
    if (accessToken) {
      headers.access_token = accessToken;
    }
    if (payload) {
      headers['Content-Type'] = 'application/json';
    }

    // Signed raw, sent url-encoded (a pagination key may hold '+' or '=').
    const response = await this.fetch(
      `${this.baseUrl}${signedUrl(path, query, encodeURIComponent)}`,
      {
        method,
        headers,
        body: payload || undefined,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
    if (!response.ok) {
      throw new CloudError(`http_${response.status}`, response.statusText || 'HTTP error');
    }
    const json = await response.json();
    if (json.success) {
      return json.result;
    }
    if (auth && !retried && TOKEN_INVALID_CODES.has(json.code)) {
      this.token = null;
      return this.request(method, path, { query, body, auth, retried: true });
    }
    throw new CloudError(json.code, json.msg ?? 'unknown error');
  }

  async getToken() {
    if (this.token && this.now() < this.tokenExpiresAt) {
      return this.token;
    }
    this.tokenRequest ??= this.request('GET', '/v1.0/token', {
      query: { grant_type: 1 },
      auth: false,
    })
      .then((result) => {
        this.token = result.access_token;
        this.tokenExpiresAt = this.now() + result.expire_time * 1000 - TOKEN_MARGIN_MS;
        return this.token;
      })
      .finally(() => {
        this.tokenRequest = null;
      });
    return this.tokenRequest;
  }

  /**
   * Every device of the app accounts linked to the cloud project, with their
   * `online` flag and current `status` ([{ code, value }]): one call refreshes
   * the whole fleet.
   */
  async listDevices() {
    const devices = [];
    let lastRowKey;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const result = await this.request('GET', '/v1.0/iot-01/associated-users/devices', {
        query: { size: PAGE_SIZE, last_row_key: lastRowKey },
      });
      devices.push(...(result?.devices ?? []));
      if (!result?.has_more || !result.last_row_key) {
        break;
      }
      lastRowKey = result.last_row_key;
    }
    return devices;
  }

  /** Current status of one device: [{ code, value }]. */
  async getStatus(deviceId) {
    return this.request('GET', `/v1.0/devices/${deviceId}/status`);
  }

  /**
   * Instruction set of a device: `functions` (writable codes) and `status`
   * (readable codes), each `{ code, type, values }`, `values` a JSON string
   * holding the range ({ min, max, scale, step }) or the options.
   */
  async getSpecifications(deviceId) {
    return this.request('GET', `/v1.0/devices/${deviceId}/specifications`);
  }

  /** Send standard instructions: [{ code, value }]. */
  async sendCommands(deviceId, commands) {
    return this.request('POST', `/v1.0/devices/${deviceId}/commands`, { body: { commands } });
  }
}
