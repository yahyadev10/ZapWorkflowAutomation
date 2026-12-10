import { NextFunction, Request, Response } from 'express';

import { sessionCookieClearOptions, sessionCookieName } from '../config/session.js';
import { UserModel } from '../models/user.model.js';
import { destroySession } from '../modules/auth/session.helpers.js';

export async function requireAuth(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = request.session.userId;

    if (!userId) {
      response.status(401).json({ error: 'Authentication required' });
      return;
    }

    const user = await UserModel.findById(userId).exec();

    if (!user) {
      await destroySession(request);
      response.clearCookie(sessionCookieName, sessionCookieClearOptions);
      response.status(401).json({ error: 'Authentication required' });
      return;
    }

    request.authUser = user;
    next();
  } catch (error) {
    next(error);
  }
}
