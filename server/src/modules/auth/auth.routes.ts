import { Router } from 'express';

import { env } from '../../config/env.js';
import { sessionCookieClearOptions, sessionCookieName } from '../../config/session.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { AppError } from '../../middleware/error-handler.js';
import { toUserResponse } from '../../models/user.model.js';
import { authenticateWithGitHub, getGitHubAuthorizationUrl } from './auth.service.js';
import { createOAuthState, isValidOAuthState } from './oauth-state.service.js';
import { destroySession, regenerateSession, saveSession } from './session.helpers.js';

export const authRouter = Router();

function getQueryValue(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

authRouter.get('/github', async (request, response) => {
  const state = createOAuthState();
  request.session.oauthState = state;
  await saveSession(request);

  response.redirect(getGitHubAuthorizationUrl(state));
});

authRouter.get('/github/callback', async (request, response, next) => {
  try {
    const receivedState = getQueryValue(request.query.state);

    if (!isValidOAuthState(request.session.oauthState, receivedState)) {
      throw new AppError(400, 'Invalid OAuth state');
    }

    delete request.session.oauthState;
    await saveSession(request);

    if (request.query.error) {
      response.redirect(`${env.frontendUrl}/login?error=oauth_denied`);
      return;
    }

    const code = getQueryValue(request.query.code);

    if (!code) {
      throw new AppError(400, 'Missing OAuth code');
    }

    const user = await authenticateWithGitHub(code);

    await regenerateSession(request);
    request.session.userId = String(user._id);
    await saveSession(request);

    response.redirect(`${env.frontendUrl}/dashboard`);
  } catch (error) {
    if (error instanceof AppError) {
      response.redirect(`${env.frontendUrl}/login?error=oauth_failed`);
      return;
    }

    next(error);
  }
});

authRouter.get('/me', requireAuth, (request, response) => {
  if (!request.authUser) {
    throw new AppError(401, 'Authentication required');
  }

  response.json(toUserResponse(request.authUser));
});

authRouter.post('/logout', requireAuth, async (request, response) => {
  await destroySession(request);
  response.clearCookie(sessionCookieName, sessionCookieClearOptions);
  response.status(204).send();
});
