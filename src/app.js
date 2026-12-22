// -----------------------------------------------------------------------------
// SDK wiring: every handler is registered here, before connect().
//
// Kept apart from index.js so the tests run the very same wiring against the
// SDK's fake Gladys (createFakeGladys) with an injected fetch: no network.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { LedvanceService } from './service.js';
import { ACTIONS } from './actions.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS } from './widgets.js';

const logger = createLogger({ name: 'app' });

/**
 * Register the handlers of the integration on a Gladys client.
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {object} [options] `fetch`, `now`, `sleep`: injected in the tests
 * @returns {LedvanceService}
 */
export function registerHandlers(gladys, options = {}) {
  const service = new LedvanceService(gladys, options);
  service.configure(normalizeConfig(gladys.config ?? {}));

  // Discovery screen: re-read the account and publish the devices.
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> reading the LEDVANCE account');
    await service.scan();
  });

  // A feature command from Gladys (dashboard, scene, voice...). Throwing acks
  // it as failed, with the message.
  gladys.onSetValue(async (device, feature, value) => {
    logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
    await service.setValue(device, feature, value);
  });

  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(service, { fields }));
  }
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(service, { fields }));
  }
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(service, request));
    gladys.onWidgetAction(key, (actionKey, params, extra) =>
      widget.action(service, { actionKey, params, ...extra }),
    );
  }

  gladys.onConfigUpdated(async (config) => {
    logger.info('onConfigUpdated -> new configuration received');
    service.configure(normalizeConfig(config));
    // New credentials or a new interval: read now, then at the new pace.
    if (gladys.connected) {
      await service.start();
    }
  });

  // Nobody awaits this listener: an error escaping it would stop the container.
  // When Gladys refuses the read, the SDK still holds the configuration it read
  // just before emitting 'connected'.
  const onConnected = async () => {
    service.configure(normalizeConfig(await gladys.getConfig().catch(() => gladys.config)));
    // The nudges and states sent while disconnected were dropped: publish
    // everything again on every (re)connection.
    service.forgetPublished();
    await service.start();
  };
  gladys.on('connected', () =>
    onConnected().catch((err) => logger.error(`Start failed: ${err.message}`)),
  );

  gladys.on('disconnected', () => service.stop());

  return service;
}
