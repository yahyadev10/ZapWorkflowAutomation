import MongoStore from 'connect-mongo';
import session from 'express-session';

import { env } from './env.js';

const sessionDurationSeconds = 60 * 60 * 24 * 7;

export const sessionCookieName = 'workflow.sid';
export const sessionCookieClearOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax' as const,
};

export const sessionMiddleware = session({
  name: sessionCookieName,
  secret: env.sessionSecret,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  store: MongoStore.create({
    mongoUrl: env.mongodbUri,
    collectionName: 'sessions',
    ttl: sessionDurationSeconds,
  }),
  cookie: {
    ...sessionCookieClearOptions,
    maxAge: sessionDurationSeconds * 1000,
  },
});
