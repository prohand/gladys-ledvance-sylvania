// -----------------------------------------------------------------------------
// LEDVANCE / SYLVANIA service: the cloud fleet as Gladys sees it.
//
// One refresh = one call to the cloud device list, which carries the `online`
// flag and the status of every device. From it the service:
//   - (re)publishes the discovered devices when the fleet changes;
//   - publishes the changed states only (publishChangedStates);
//   - publishes each device's transport badge (cloud, or unreachable when the
//     lamp is offline);
//   - fires the scene triggers: a device going offline / back online, a new
//     device appearing in the account.
// Commands (Gladys features, scene actions, widget buttons) go through the
// same in-memory fleet, so their result is visible without waiting for the
// next refresh.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { LedvanceCloud } from './tuya/client.js';
import { buildDiscoveredDevice, modelDevice, powerFeature, readStates } from './devices/index.js';
import { statusMap } from './devices/dataPoints.js';

const logger = createLogger({ name: 'ledvance' });

// Scene trigger keys, as declared in the manifest `scene_triggers`.
export const TRIGGERS = {
  CONNECTION_CHANGED: 'device_connection_changed',
  NEW_DEVICE: 'new_device_found',
};

// Widget key, as declared in the manifest `widgets` (nudged after a change).
export const OVERVIEW_WIDGET = 'ledvance_overview';

// Pause between two steps of a flash: long enough for the cloud to relay the
// command and for the eye to see it.
const FLASH_STEP_MS = 1500;

export const MESSAGES = {
  NOT_CONFIGURED: {
    en: 'Enter the Access ID and Access Secret of your cloud project.',
    fr: "Saisissez l'Access ID et l'Access Secret de votre projet cloud.",
    de: 'Geben Sie die Access ID und das Access Secret Ihres Cloud-Projekts ein.',
    es: 'Introduzca el Access ID y el Access Secret de su proyecto en la nube.',
  },
  BAD_CREDENTIALS: {
    en: 'Access ID or Access Secret refused: check them and the data center.',
    fr: 'Access ID ou Access Secret refusé : vérifiez-les, ainsi que le centre de données.',
    de: 'Access ID oder Access Secret abgelehnt: prüfen Sie sie und das Rechenzentrum.',
    es: 'Access ID o Access Secret rechazado: compruébelos, así como el centro de datos.',
  },
  NO_PERMISSION: {
    en: 'The cloud project has no access: renew the IoT Core service and link the app account.',
    fr: "Le projet cloud n'a pas d'accès : renouvelez le service IoT Core et liez le compte de l'application.",
    de: 'Das Cloud-Projekt hat keinen Zugriff: IoT Core verlängern und das App-Konto verknüpfen.',
    es: 'El proyecto en la nube no tiene acceso: renueve IoT Core y vincule la cuenta de la app.',
  },
  UNREACHABLE: {
    en: 'The LEDVANCE cloud cannot be reached, retrying at the next refresh.',
    fr: 'Le cloud LEDVANCE est injoignable, nouvel essai au prochain rafraîchissement.',
    de: 'Die LEDVANCE-Cloud ist nicht erreichbar, neuer Versuch bei der nächsten Aktualisierung.',
    es: 'No se puede acceder a la nube de LEDVANCE, se reintentará en la próxima actualización.',
  },
};

const CREDENTIAL_ERRORS = new Set([1001, 1004, 1005, 1013, 'http_401', 'http_403']);
const PERMISSION_ERRORS = new Set([1106, 28841002, 28841101, 28841105, 28841107]);

/** User-facing message of a cloud failure (multi-language). */
export function errorMessage(err) {
  if (err?.code === 'not_configured') {
    return MESSAGES.NOT_CONFIGURED;
  }
  if (CREDENTIAL_ERRORS.has(err?.code)) {
    return MESSAGES.BAD_CREDENTIALS;
  }
  if (PERMISSION_ERRORS.has(err?.code)) {
    return MESSAGES.NO_PERMISSION;
  }
  return MESSAGES.UNREACHABLE;
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class LedvanceService {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {object} [options] injected in the tests
   * @param {typeof fetch} [options.fetch]
   * @param {() => number} [options.now]
   * @param {(ms: number) => Promise<void>} [options.sleep]
   */
  constructor(gladys, { fetch: fetchImpl = fetch, now = Date.now, sleep = delay } = {}) {
    this.gladys = gladys;
    this.fetch = fetchImpl;
    this.now = now;
    this.sleep = sleep;
    this.config = null;
    this.cloud = null;
    this.timer = null;
    this.running = false;
    this.refreshing = null;
    this.resetFleet();
  }

  /**
   * Forget what was published: after a (re)connection, the devices, badges,
   * states, nudge and status are all sent again on the next refresh.
   */
  forgetPublished() {
    this.lastDiscovery = null;
    this.lastTransports = null;
    this.lastSummary = null;
    this.connected = null;
    this.gladys.forgetPublishedStates();
  }

  resetFleet() {
    // cloud device id → { model, online, status: Map code → value }
    this.devices = new Map();
    // cloud device id → specifications (null when the cloud refused them)
    this.specs = new Map();
    this.loaded = false;
    this.lastDiscovery = null;
    this.lastTransports = null;
    this.lastSummary = null;
    this.connected = null;
  }

  /** Apply a (normalized) config; a new account starts a new fleet. */
  configure(config) {
    const account = (c) => c && `${c.region}|${c.access_id}|${c.access_secret}`;
    const changed = account(config) !== account(this.config);
    this.config = config;
    if (changed) {
      this.cloud = new LedvanceCloud({
        accessId: config.access_id,
        accessSecret: config.access_secret,
        region: config.region,
        fetch: this.fetch,
        now: this.now,
      });
      this.resetFleet();
    }
    return changed;
  }

  // --- Refresh loop -----------------------------------------------------------

  /** Refresh now, then every `poll_frequency` seconds, until stop(). */
  start() {
    this.stop();
    this.running = true;
    const tick = async () => {
      try {
        await this.refresh();
      } catch (err) {
        logger.warn(`Refresh failed: ${err.message}`);
      }
      if (this.running) {
        this.timer = setTimeout(tick, this.config.poll_frequency * 1000);
        this.timer.unref?.();
      }
    };
    return tick();
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
    this.timer = null;
  }

  async setConnected(connected, message) {
    const key = connected ? 'ok' : JSON.stringify(message);
    if (this.connected === key) {
      return;
    }
    this.connected = key;
    await this.gladys.setConnectionStatus(connected, message);
  }

  async specFor(cloudDevice) {
    if (!this.specs.has(cloudDevice.id)) {
      try {
        this.specs.set(cloudDevice.id, await this.cloud.getSpecifications(cloudDevice.id));
      } catch (err) {
        // Not fatal: the device falls back to the standard ranges. Retried on
        // the next scan request.
        logger.warn(`No specifications for ${cloudDevice.id}: ${err.message}`);
        this.specs.set(cloudDevice.id, null);
      }
    }
    return this.specs.get(cloudDevice.id);
  }

  /**
   * Read the whole fleet from the cloud and publish what changed. Throws on a
   * cloud failure (after reporting it in the Configuration screen).
   *
   * Concurrent callers (the loop, a scene action, a widget button) share the
   * refresh in flight: two reads compared to the same previous fleet would
   * fire every transition twice.
   */
  refresh() {
    this.refreshing ??= this.readFleet().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  async readFleet() {
    let cloudDevices;
    try {
      if (!this.cloud?.configured) {
        const err = new Error('Access ID and Access Secret are missing');
        err.code = 'not_configured';
        throw err;
      }
      cloudDevices = await this.cloud.listDevices();
    } catch (err) {
      await this.setConnected(false, errorMessage(err)).catch(() => {});
      throw err;
    }

    const previous = this.devices;
    const next = new Map();
    const events = [];
    for (const cloudDevice of cloudDevices) {
      const model = modelDevice(this.gladys, cloudDevice, await this.specFor(cloudDevice));
      if (!model) {
        logger.debug(`Unsupported device ${cloudDevice.id} (category ${cloudDevice.category})`);
        continue;
      }
      const before = previous.get(model.id);
      const status = Array.isArray(cloudDevice.status)
        ? statusMap(cloudDevice.status)
        : (before?.status ?? new Map());
      const online = cloudDevice.online !== false;
      next.set(model.id, { model, online, status });

      // Transitions only: the first read of the account fires nothing.
      if (!before && this.loaded) {
        events.push([
          TRIGGERS.NEW_DEVICE,
          { device_type: model.type, device_name: model.name, online },
        ]);
      } else if (before && before.online !== online) {
        events.push([
          TRIGGERS.CONNECTION_CHANGED,
          {
            device: model.externalId,
            status: online ? 'online' : 'offline',
            device_name: model.name,
          },
        ]);
      }
    }
    this.devices = next;

    await this.publishDevices();
    await this.publishAllStates();
    await this.publishTransports();
    for (const [key, data] of events) {
      // Fired from the cloud read only: a scene reacting to it with one of
      // this integration's actions cannot loop, the transition is consumed.
      await this.gladys
        .publishSceneEvent(key, data)
        .catch((err) => logger.warn(`Scene event ${key} refused: ${err.message}`));
    }
    this.loaded = true;
    this.nudgeWidget();
    await this.setConnected(true);
    return this.summary();
  }

  async publishDevices({ force = false } = {}) {
    const discovered = [...this.devices.values()].map(({ model }) => buildDiscoveredDevice(model));
    const signature = JSON.stringify(discovered);
    if (force || signature !== this.lastDiscovery) {
      await this.gladys.publishDiscoveredDevices(discovered);
      this.lastDiscovery = signature;
    }
  }

  async publishAllStates() {
    const states = [...this.devices.values()].flatMap(({ model, status }) =>
      readStates(model, status),
    );
    if (states.length > 0) {
      await this.gladys.publishChangedStates(states);
    }
  }

  async publishTransports() {
    const entries = [...this.devices.values()].map(({ model, online }) => ({
      external_id: model.externalId,
      transport: online ? DEVICE_TRANSPORTS.CLOUD : DEVICE_TRANSPORTS.UNREACHABLE,
    }));
    const signature = JSON.stringify(entries);
    if (entries.length > 0 && signature !== this.lastTransports) {
      await this.gladys.publishTransports(entries);
      this.lastTransports = signature;
    }
  }

  /** Discovery screen: re-read everything, the failed specifications too. */
  async scan() {
    for (const [id, spec] of this.specs) {
      if (spec === null) {
        this.specs.delete(id);
      }
    }
    await this.refresh();
    await this.publishDevices({ force: true });
  }

  nudgeWidget() {
    const summary = JSON.stringify(this.summary());
    if (summary !== this.lastSummary) {
      this.lastSummary = summary;
      this.gladys.requestWidgetRefresh(OVERVIEW_WIDGET);
    }
  }

  // --- Commands ---------------------------------------------------------------

  entryByExternalId(externalId) {
    for (const entry of this.devices.values()) {
      if (entry.model.externalId === externalId) {
        return entry;
      }
    }
    return undefined;
  }

  requireOnline(externalId) {
    const entry = this.entryByExternalId(externalId);
    if (!entry) {
      throw new Error(`Unknown LEDVANCE device: ${externalId}`);
    }
    if (!entry.online) {
      throw new Error(`${entry.model.name} is offline`);
    }
    return entry;
  }

  /** Send the commands, then reflect them in the fleet and in Gladys. */
  async send(entry, commands) {
    if (commands.length === 0) {
      return;
    }
    await this.cloud.sendCommands(entry.model.id, commands);
    for (const { code, value } of commands) {
      entry.status.set(code, value);
    }
    await this.gladys.publishChangedStates(readStates(entry.model, entry.status));
  }

  /** A Gladys feature command (onSetValue). */
  async setValue(device, feature, value) {
    const entry = this.requireOnline(device.external_id);
    const descriptor = entry.model.features.find((f) => f.external_id === feature.external_id);
    if (typeof descriptor?.write !== 'function') {
      throw new Error(`Feature ${feature.external_id} cannot be controlled`);
    }
    await this.send(entry, descriptor.write(value, entry.status));
    this.nudgeWidget();
  }

  /**
   * Switch off every online light (and the plugs too with scope `all`) that
   * is on. Resolves the number of devices switched off.
   */
  async turnOffAll(scope = 'lights') {
    let count = 0;
    for (const entry of this.devices.values()) {
      const power = powerFeature(entry.model);
      if (
        !power ||
        !entry.online ||
        (scope !== 'all' && entry.model.type !== 'light') ||
        power.read(entry.status) !== 1
      ) {
        continue;
      }
      try {
        await this.send(entry, power.write(0, entry.status));
        count += 1;
      } catch (err) {
        logger.warn(`Could not switch off ${entry.model.name}: ${err.message}`);
      }
    }
    this.nudgeWidget();
    return count;
  }

  /**
   * Flash a light (or a plug) `times` times, then leave it as it was: a
   * visual notification, or a way to spot one lamp among identical ones.
   */
  async flash(externalId, times = 2) {
    const entry = this.requireOnline(externalId);
    const power = powerFeature(entry.model);
    if (!power) {
      throw new Error(`${entry.model.name} cannot be switched`);
    }
    const wasOn = power.read(entry.status) === 1 ? 1 : 0;
    const count = Math.min(5, Math.max(1, Math.round(Number(times) || 1)));
    for (let i = 0; i < count; i += 1) {
      await this.cloud.sendCommands(entry.model.id, power.write(1 - wasOn, entry.status));
      await this.sleep(FLASH_STEP_MS);
      await this.cloud.sendCommands(entry.model.id, power.write(wasOn, entry.status));
      if (i < count - 1) {
        await this.sleep(FLASH_STEP_MS);
      }
    }
    return count;
  }

  // --- Read model -------------------------------------------------------------

  /** Fleet overview, for the widget and the scene action outputs. */
  summary() {
    const devices = [...this.devices.values()].map(({ model, online, status }) => {
      const read = (key) => model.features.find((f) => f.key === key)?.read(status);
      return {
        externalId: model.externalId,
        name: model.name,
        type: model.type,
        online,
        on: read('binary') === 1,
        brightness: read('brightness'),
        power: read('power'),
      };
    });
    const lights = devices.filter((device) => device.type === 'light');
    return {
      total: devices.length,
      online: devices.filter((device) => device.online).length,
      offline: devices.filter((device) => !device.online).length,
      lights: lights.length,
      lightsOn: lights.filter((device) => device.online && device.on).length,
      devices,
    };
  }
}
