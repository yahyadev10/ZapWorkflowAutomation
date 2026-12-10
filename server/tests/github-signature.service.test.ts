import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { isValidGitHubSignature } from '../src/modules/webhooks/github-signature.service.js';

const secret = 'test-webhook-secret';
const rawBody = Buffer.from('{"action":"opened"}', 'utf8');

function sign(body: Buffer): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

describe('GitHub webhook signature', () => {
  it('accepts a valid signature computed from the exact raw body', () => {
    expect(isValidGitHubSignature(rawBody, sign(rawBody), secret)).toBe(true);
  });

  it('rejects a signature computed with another secret', () => {
    expect(isValidGitHubSignature(rawBody, sign(rawBody), 'wrong-secret')).toBe(false);
  });

  it('rejects missing or malformed signatures', () => {
    expect(isValidGitHubSignature(rawBody, undefined, secret)).toBe(false);
    expect(isValidGitHubSignature(rawBody, 'sha256=invalid', secret)).toBe(false);
  });

  it('rejects a signature when the body has been reserialized', () => {
    const formattedBody = Buffer.from('{\n  "action": "opened"\n}', 'utf8');
    const reserializedBody = Buffer.from(JSON.stringify(JSON.parse(formattedBody.toString())));

    expect(isValidGitHubSignature(formattedBody, sign(formattedBody), secret)).toBe(true);
    expect(isValidGitHubSignature(reserializedBody, sign(formattedBody), secret)).toBe(false);
  });
});
