import { randomBytes, timingSafeEqual } from 'node:crypto';

export function createOAuthState(): string {
  return randomBytes(32).toString('base64url');
}

export function isValidOAuthState(
  expectedState: string | undefined,
  receivedState: string | undefined,
): boolean {
  if (!expectedState || !receivedState) {
    return false;
  }

  const expected = Buffer.from(expectedState);
  const received = Buffer.from(receivedState);

  return expected.length === received.length && timingSafeEqual(expected, received);
}
