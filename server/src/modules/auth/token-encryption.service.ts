import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export class TokenEncryptionService {
  private readonly key: Buffer;

  constructor(encodedKey: string) {
    const key = Buffer.from(encodedKey, 'base64');

    if (key.length !== 32) {
      throw new Error('TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');
    }

    this.key = key;
  }

  encrypt(value: string): string {
    if (!value) {
      throw new Error('Cannot encrypt an empty value.');
    }

    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    const authenticationTag = cipher.getAuthTag();

    return [iv, authenticationTag, ciphertext]
      .map((part) => part.toString('base64'))
      .join(':');
  }

  decrypt(payload: string): string {
    const [ivValue, tagValue, ciphertextValue, extraPart] = payload.split(':');

    if (!ivValue || !tagValue || !ciphertextValue || extraPart) {
      throw new Error('Invalid encrypted token format.');
    }

    try {
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.key,
        Buffer.from(ivValue, 'base64'),
      );
      decipher.setAuthTag(Buffer.from(tagValue, 'base64'));

      return Buffer.concat([
        decipher.update(Buffer.from(ciphertextValue, 'base64')),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new Error('Unable to decrypt the GitHub token.');
    }
  }
}
