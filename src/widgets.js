// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`), registered by src/app.js with
// `gladys.onWidgetGet` / `gladys.onWidgetAction`.
//
// `ledvance_overview`: how many lights are on, how many devices are online,
// the state of each device, and two shortcuts (all lights off, refresh). The
// content is computed from the fleet the service keeps in memory; the service
// nudges the widget (requestWidgetRefresh) whenever that overview changes.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { OVERVIEW_WIDGET } from './service.js';

const logger = createLogger({ name: 'widgets' });

export { OVERVIEW_WIDGET };

export const OVERVIEW_ACTIONS = { TURN_OFF_ALL: 'turn_off_all', REFRESH: 'refresh' };

// The status list shows at most 10 rows.
const MAX_ROWS = 10;
const MAX_LABEL = 40;

const TEXT = {
  LIGHTS_ON: { en: 'Lights on', fr: 'Lampes allumées', de: 'Leuchten an', es: 'Luces encendidas' },
  ONLINE: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
  OFFLINE: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  ON: { en: 'On', fr: 'Allumé', de: 'An', es: 'Encendido' },
  OFF: { en: 'Off', fr: 'Éteint', de: 'Aus', es: 'Apagado' },
  ALL_OFF: { en: 'All lights off', fr: 'Tout éteindre', de: 'Alle aus', es: 'Apagar todo' },
  REFRESH: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  EMPTY: {
    en: 'No LEDVANCE device yet: fill in the configuration of the integration, then link the app account to the cloud project.',
    fr: "Aucun appareil LEDVANCE pour l'instant : remplissez la configuration de l'intégration, puis liez le compte de l'application au projet cloud.",
    de: 'Noch kein LEDVANCE-Gerät: Füllen Sie die Konfiguration der Integration aus und verknüpfen Sie dann das App-Konto mit dem Cloud-Projekt.',
    es: 'Aún no hay dispositivos LEDVANCE: complete la configuración de la integración y vincule la cuenta de la app al proyecto en la nube.',
  },
};

const LANGUAGES = ['en', 'fr', 'de', 'es'];

/** Multi-language text built per language: `(lang) => string`. */
const perLanguage = (build) => Object.fromEntries(LANGUAGES.map((lang) => [lang, build(lang)]));

function deviceStatus(device) {
  if (!device.online) {
    return { value: TEXT.OFFLINE, color: WIDGET_COLORS.DANGER };
  }
  if (!device.on) {
    return { value: TEXT.OFF, color: WIDGET_COLORS.NEUTRAL };
  }
  let detail = '';
  if (Number.isFinite(device.brightness)) {
    detail = ` · ${device.brightness} %`;
  } else if (Number.isFinite(device.power)) {
    detail = ` · ${Math.round(device.power * 10) / 10} W`;
  }
  return {
    value: perLanguage((lang) => `${TEXT.ON[lang]}${detail}`),
    color: WIDGET_COLORS.SUCCESS,
  };
}

/** Content of the overview widget, from the service summary. */
export function overviewContent(summary) {
  if (summary.total === 0) {
    return {
      ttl_seconds: 60,
      components: [{ type: 'text', variant: 'body', text: TEXT.EMPTY }],
    };
  }
  const rows = summary.devices.slice(0, MAX_ROWS).map((device) => ({
    label: device.name.slice(0, MAX_LABEL),
    icon: device.type === 'light' ? 'sun' : 'power',
    ...deviceStatus(device),
  }));
  return {
    // The service nudges the widget on every change: the TTL is a safety net.
    ttl_seconds: 300,
    components: [
      {
        type: 'value',
        label: TEXT.LIGHTS_ON,
        icon: 'sun',
        value: `${summary.lightsOn}/${summary.lights}`,
        color: summary.lightsOn > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
      },
      {
        type: 'value',
        label: TEXT.ONLINE,
        icon: 'wifi',
        value: `${summary.online}/${summary.total}`,
        color: summary.offline > 0 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.SUCCESS,
      },
      { type: 'status', items: rows },
      {
        type: 'button',
        label: TEXT.ALL_OFF,
        icon: 'power',
        style: 'secondary',
        action: { key: OVERVIEW_ACTIONS.TURN_OFF_ALL, confirm: true },
      },
      {
        type: 'button',
        label: TEXT.REFRESH,
        icon: 'refresh-cw',
        style: 'secondary',
        action: { key: OVERVIEW_ACTIONS.REFRESH },
      },
    ],
  };
}

export const WIDGETS = {
  [OVERVIEW_WIDGET]: {
    async get(service) {
      logger.debug(`onWidgetGet <- ${OVERVIEW_WIDGET}`);
      return overviewContent(service.summary());
    },

    // Resolves the toast. The core then drops the cached content and every
    // open dashboard refetches it.
    async action(service, { actionKey }) {
      logger.info(`onWidgetAction <- ${OVERVIEW_WIDGET}.${actionKey}`);
      if (actionKey === OVERVIEW_ACTIONS.TURN_OFF_ALL) {
        const count = await service.turnOffAll('lights');
        return {
          en: `${count} light(s) switched off`,
          fr: `${count} lampe(s) éteinte(s)`,
          de: `${count} Leuchte(n) ausgeschaltet`,
          es: `${count} luz(ces) apagada(s)`,
        };
      }
      if (actionKey === OVERVIEW_ACTIONS.REFRESH) {
        const { online, total } = await service.refresh();
        return {
          en: `${online}/${total} device(s) online`,
          fr: `${online}/${total} appareil(s) en ligne`,
          de: `${online}/${total} Gerät(e) online`,
          es: `${online}/${total} dispositivo(s) en línea`,
        };
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};
