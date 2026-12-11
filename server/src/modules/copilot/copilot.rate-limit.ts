import { NextFunction, Request, RequestHandler, Response } from 'express';

import { AppError } from '../../middleware/error-handler.js';

const WINDOW_DURATION_MS = 60_000;
const REQUEST_LIMIT = 5;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export function createCopilotRateLimiter(now: () => number = Date.now): RequestHandler {
  const buckets = new Map<string, RateLimitBucket>();

  return (request: Request, response: Response, next: NextFunction): void => {
    if (!request.authUser) {
      throw new AppError(401, 'Authentication required');
    }

    const userId = String(request.authUser._id);
    const timestamp = now();

    if (buckets.size > 1000) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= timestamp) {
          buckets.delete(key);
        }
      }
    }

    const bucket = buckets.get(userId);

    if (!bucket || bucket.resetAt <= timestamp) {
      buckets.set(userId, { count: 1, resetAt: timestamp + WINDOW_DURATION_MS });
      next();
      return;
    }

    if (bucket.count >= REQUEST_LIMIT) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - timestamp) / 1000));
      response.setHeader('Retry-After', retryAfterSeconds);
      response.status(429).json({ error: 'Too many AI draft requests. Please try again later.' });
      return;
    }

    bucket.count += 1;
    next();
  };
}

export const copilotRateLimiter = createCopilotRateLimiter();
