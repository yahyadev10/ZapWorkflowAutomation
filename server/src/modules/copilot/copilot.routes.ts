import { Router } from 'express';

import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validateBody } from '../../middleware/validation.js';
import { copilotRateLimiter } from './copilot.rate-limit.js';
import { CopilotService } from './copilot.service.js';
import { CopilotPromptInput, copilotPromptSchema } from './copilot.validation.js';

export const copilotRouter = Router();
const copilotService = new CopilotService(env.groqApiKey);

copilotRouter.post(
  '/zap-draft',
  requireAuth,
  copilotRateLimiter,
  validateBody(copilotPromptSchema),
  async (request, response) => {
    const { prompt } = request.body as CopilotPromptInput;
    const draft = await copilotService.generateDraft(prompt);

    response.json({ draft });
  },
);
