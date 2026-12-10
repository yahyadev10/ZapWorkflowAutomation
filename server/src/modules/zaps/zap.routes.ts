import { Request, Router } from 'express';

import { requireAuth } from '../../middleware/auth.middleware.js';
import { AppError } from '../../middleware/error-handler.js';
import { validateBody } from '../../middleware/validation.js';
import {
  createUserZap,
  deleteUserZap,
  getUserZap,
  listUserZaps,
  updateUserZap,
} from './zap.service.js';
import {
  ZapCreateInput,
  ZapPatchInput,
  zapCreateSchema,
  zapPatchSchema,
} from './zap.validation.js';

export const zapRouter = Router();

function getUserId(request: Request): string {
  if (!request.authUser) {
    throw new AppError(401, 'Authentication required');
  }

  return String(request.authUser._id);
}

function getZapId(request: Request): string {
  const zapId = request.params.id;

  if (typeof zapId !== 'string' || !zapId) {
    throw new AppError(400, 'Invalid Zap identifier');
  }

  return zapId;
}

zapRouter.use(requireAuth);

zapRouter.get('/', async (request, response) => {
  response.json(await listUserZaps(getUserId(request)));
});

zapRouter.post('/', validateBody(zapCreateSchema), async (request, response) => {
  const input = request.body as ZapCreateInput;
  const zap = await createUserZap(getUserId(request), input);

  response.status(201).json(zap);
});

zapRouter.get('/:id', async (request, response) => {
  response.json(await getUserZap(getUserId(request), getZapId(request)));
});

zapRouter.patch('/:id', validateBody(zapPatchSchema), async (request, response) => {
  const input = request.body as ZapPatchInput;

  response.json(await updateUserZap(getUserId(request), getZapId(request), input));
});

zapRouter.delete('/:id', async (request, response) => {
  await deleteUserZap(getUserId(request), getZapId(request));
  response.status(204).send();
});
