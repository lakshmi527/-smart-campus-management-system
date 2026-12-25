import { createApp } from './app.js';
import { closeDatabasePool } from './config/database.js';
import { env } from './config/env.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log('------------------------------------------------------------');
  console.log(' Smart Campus Utility Hub - Backend API');
  console.log(` Environment : ${env.NODE_ENV}`);
  console.log(` Server URL  : http://localhost:${env.PORT}`);
  console.log(` Health API  : http://localhost:${env.PORT}/api/health`);
  console.log(` DB Health   : http://localhost:${env.PORT}/api/health/database`);
  console.log(` CORS Origin : ${env.CORS_ORIGIN}`);
  console.log('------------------------------------------------------------');
});

async function shutdown(signal: string): Promise<void> {
  console.log(`\nReceived ${signal}. Closing server and database pool gracefully...`);
  server.close(async () => {
    try {
      await closeDatabasePool();
      console.log('Server and database pool closed.');
      process.exit(0);
    } catch (error) {
      console.error('Error while closing database pool:', error);
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
