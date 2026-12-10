import type { UserDocument } from '../models/user.model.js';

declare global {
  namespace Express {
    interface Request {
      authUser?: UserDocument;
    }
  }
}

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    oauthState?: string;
  }
}

export {};
