import cors from 'cors';
import express from 'express';
import swaggerUi from 'swagger-ui-express';

import { env } from './config/env.js';
import { sessionMiddleware } from './config/session.js';
import { openApiDocument } from './config/swagger.js';
import { errorHandler } from './middleware/error-handler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { copilotRouter } from './modules/copilot/copilot.routes.js';
import { githubRouter } from './modules/github/github.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { githubWebhookRouter } from './modules/webhooks/github-webhook.routes.js';
import { zapRouter } from './modules/zaps/zap.routes.js';

export const app = express();

app.disable('x-powered-by');

if (env.isProduction) {
  app.set('trust proxy', 1);
}

app.use(
  '/api/webhooks/github',
  express.raw({ type: 'application/json', limit: '1mb' }),
  githubWebhookRouter,
);

app.use(cors({ origin: env.frontendUrl, credentials: true }));
app.use(express.json());
app.use(sessionMiddleware);

app.use('/api/auth', authRouter);
app.use('/api/copilot', copilotRouter);
app.use('/api/github', githubRouter);
app.use('/api/health', healthRouter);
app.use('/api/zaps', zapRouter);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.use((_request, response) => {
  response.status(404).json({ error: 'Not found' });
});

app.use(errorHandler);
