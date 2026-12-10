import mongoose from 'mongoose';

import { app } from './app.js';
import { connectDatabase } from './config/database.js';

const port = Number.parseInt(process.env.PORT ?? '3000', 10);
const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  console.error('MONGODB_URI is required.');
  process.exit(1);
}

try {
  await connectDatabase(mongoUri);

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`API server listening on port ${port}.`);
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
