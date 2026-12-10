import express from 'express';
import swaggerUi from 'swagger-ui-express';

import { openApiDocument } from './config/swagger.js';
import { healthRouter } from './modules/health/health.routes.js';

export const app = express();

app.disable('x-powered-by');
app.use(express.json());

app.use('/api/health', healthRouter);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.use((_request, response) => {
  response.status(404).json({ error: 'Not found' });
});
