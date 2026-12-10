import { randomBytes } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { TokenEncryptionService } from '../src/modules/auth/token-encryption.service.js';

const encryptionKey = randomBytes(32).toString('base64');
const service = new TokenEncryptionService(encryptionKey);

describe('TokenEncryptionService', () => {
  it('encrypts and decrypts a token without changing its value', () => {
    const encrypted = service.encrypt('test-github-token');

    expect(encrypted).not.toContain('test-github-token');
    expect(service.decrypt(encrypted)).toBe('test-github-token');
  });

  it('uses a different initialization vector for each encryption', () => {
    const first = service.encrypt('test-github-token');
    const second = service.encrypt('test-github-token');

    expect(first).not.toBe(second);
  });

  it('rejects a modified ciphertext', () => {
    const encrypted = service.encrypt('test-github-token');
    const [iv, tag, ciphertext] = encrypted.split(':');
    const modifiedCiphertext = Buffer.from(ciphertext ?? '', 'base64');
    modifiedCiphertext[0] = (modifiedCiphertext[0] ?? 0) ^ 1;
    const modified = [iv, tag, modifiedCiphertext.toString('base64')].join(':');

    expect(() => service.decrypt(modified)).toThrow('Unable to decrypt the GitHub token.');
  });

  it('rejects a key that is not 32 bytes long', () => {
    expect(() => new TokenEncryptionService(Buffer.from('short-key').toString('base64'))).toThrow(
      'TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.',
    );
  });
});
