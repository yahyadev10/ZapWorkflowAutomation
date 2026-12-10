import mongoose from 'mongoose';

import { app } from './app.js';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';

try {
  await connectDatabase(env.mongodbUri);

  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`API server listening on port ${env.port}.`);
  });

  const shutdown = (signal: string): void => {
    console.log(`${signal} received. Shutting down the API server.`);
    server.close(() => {
      void mongoose.disconnect().finally(() => process.exit(0));
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
} catch (error) {
  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(`Server startup failed: ${message}`);
  process.exit(1);
}
