import { Router } from 'express';

import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { AppError } from '../../middleware/error-handler.js';
import { UserModel } from '../../models/user.model.js';
import { TokenEncryptionService } from '../auth/token-encryption.service.js';
import { gitHubStatusService } from './github-status.service.js';

export const githubRouter = Router();
const tokenEncryptionService = new TokenEncryptionService(env.tokenEncryptionKey);

githubRouter.get('/status', requireAuth, async (request, response) => {
  if (!request.authUser) {
    throw new AppError(401, 'Authentication required');
  }

  const user = await UserModel.findById(request.authUser._id)
    .select('+accessTokenEncrypted')
    .exec();

  if (!user?.accessTokenEncrypted) {
    response.json({ status: 'not_configured' });
    return;
  }

  const accessToken = tokenEncryptionService.decrypt(user.accessTokenEncrypted);
  const status = await gitHubStatusService.checkConnection(accessToken);

  response.json({ status });
});
