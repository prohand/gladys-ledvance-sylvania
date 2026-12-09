// -----------------------------------------------------------------------------
// Entry point of the LEDVANCE / SYLVANIA integration for Gladys Assistant.
//
// The SDK reads GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN and
// GLADYS_INTEGRATION_SELECTOR from the container environment. The handlers
// are registered by src/app.js, before connect().
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { registerHandlers } from './src/app.js';

const gladys = new GladysIntegration();
const service = registerHandlers(gladys);

// SIGTERM/SIGINT: stop the refresh loop, disconnect cleanly, exit 0.
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  service.stop();
});

logger.info('Starting the LEDVANCE / SYLVANIA integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
