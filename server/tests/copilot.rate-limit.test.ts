import { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { createCopilotRateLimiter } from '../src/modules/copilot/copilot.rate-limit.js';

function createRequest(userId: string): Request {
  return { authUser: { _id: userId } } as Request;
}

function createResponse() {
  return {
    setHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
}

describe('Copilot rate limiter', () => {
  it('allows five requests per user and rejects the sixth in the same window', () => {
    let now = 1_000_000;
    const limiter = createCopilotRateLimiter(() => now);
    const next = vi.fn();
    const response = createResponse();

    for (let index = 0; index < 5; index += 1) {
      limiter(createRequest('user-1'), response, next);
    }

    expect(next).toHaveBeenCalledTimes(5);

    limiter(createRequest('user-1'), response, next);

    expect(next).toHaveBeenCalledTimes(5);
    expect(response.status).toHaveBeenCalledWith(429);
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', 60);
  });

  it('tracks users independently and resets after the window', () => {
    let now = 1_000_000;
    const limiter = createCopilotRateLimiter(() => now);
    const next = vi.fn();
    const response = createResponse();

    for (let index = 0; index < 5; index += 1) {
      limiter(createRequest('user-1'), response, next);
    }

    limiter(createRequest('user-2'), response, next);
    expect(next).toHaveBeenCalledTimes(6);

    now += 60_001;
    limiter(createRequest('user-1'), response, next);
    expect(next).toHaveBeenCalledTimes(7);
  });
});
