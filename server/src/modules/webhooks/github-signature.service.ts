import { createHmac, timingSafeEqual } from 'node:crypto';

export function isValidGitHubSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  const match = /^sha256=([a-f0-9]{64})$/i.exec(signatureHeader ?? '');

  if (!match?.[1]) {
    return false;
  }

  const receivedSignature = Buffer.from(match[1], 'hex');
  const expectedSignature = createHmac('sha256', secret).update(rawBody).digest();

  return timingSafeEqual(receivedSignature, expectedSignature);
}
