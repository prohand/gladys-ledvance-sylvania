// -----------------------------------------------------------------------------
// Manifest actions: buttons of the Configuration screen, registered by
// src/app.js with `gladys.onAction(key, ...)`. The resolved message is shown
// under the button.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { errorMessage } from './service.js';

const logger = createLogger({ name: 'actions' });

const NO_DEVICE = {
  en: 'Connected, but no device found: link the app account to the cloud project.',
  fr: "Connecté, mais aucun appareil trouvé : liez le compte de l'application au projet cloud.",
  de: 'Verbunden, aber kein Gerät gefunden: Verknüpfen Sie das App-Konto mit dem Cloud-Projekt.',
  es: 'Conectado, pero sin dispositivos: vincule la cuenta de la app al proyecto en la nube.',
};

export const ACTIONS = {
  // Check the credentials and the link with the app account, and say what
  // the integration found.
  async test_connection(service) {
    try {
      const { lights, total } = await service.refresh();
      if (total === 0) {
        return NO_DEVICE;
      }
      const plugs = total - lights;
      return {
        en: `Connected: ${lights} light(s) and ${plugs} plug(s) or switch(es) found.`,
        fr: `Connecté : ${lights} lampe(s) et ${plugs} prise(s) ou interrupteur(s) trouvés.`,
        de: `Verbunden: ${lights} Leuchte(n) und ${plugs} Steckdose(n) oder Schalter gefunden.`,
        es: `Conectado: ${lights} luz(ces) y ${plugs} enchufe(s) o interruptor(es) encontrados.`,
      };
    } catch (err) {
      logger.warn(`Connection test failed: ${err.message}`);
      return errorMessage(err);
    }
  },
};
