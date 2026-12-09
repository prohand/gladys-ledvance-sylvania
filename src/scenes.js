// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), registered by src/app.js with
// `gladys.onSceneAction(key, ...)`.
//
// `fields` arrive RESOLVED (scene variables substituted, defaults applied,
// validated by the core); each handler resolves the declared `outputs`.
// Throwing fails this action only: the scene logs it and continues.
//
// The scene TRIGGERS are fired by the refresh loop (src/service.js), from
// what the cloud reports, never as a consequence of these actions.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read the fleet now instead of waiting for the next refresh: the states,
  // and the counts for the following actions of the scene.
  async refresh_devices(service) {
    logger.info('Scene action refresh_devices');
    const summary = await service.refresh();
    return {
      online_count: summary.online,
      offline_count: summary.offline,
      lights_on: summary.lightsOn,
    };
  },

  // "Leaving home" / "good night": every light off, the plugs too on demand.
  async turn_off_all(service, { fields }) {
    logger.info(`Scene action turn_off_all <- ${fields.scope}`);
    const switchedOff = await service.turnOffAll(fields.scope === 'all' ? 'all' : 'lights');
    return { switched_off: switchedOff };
  },

  // Visual notification: the light blinks, then gets back to its state.
  async flash_light(service, { fields }) {
    logger.info(`Scene action flash_light <- ${fields.device} x${fields.times}`);
    const flashes = await service.flash(fields.device, fields.times ?? 3);
    return { flashes };
  },
};
