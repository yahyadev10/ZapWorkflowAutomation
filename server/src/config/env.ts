function readRequired(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function readUrl(name: string): string {
  const value = readRequired(name);
  const url = new URL(value);

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${name} must use HTTP or HTTPS.`);
  }

  return value.replace(/\/$/, '');
}

function readPort(): number {
  const port = Number(process.env.PORT ?? '3000');

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port.');
  }

  return port;
}

const sessionSecret = readRequired('SESSION_SECRET');

if (sessionSecret.length < 32) {
  throw new Error('SESSION_SECRET must contain at least 32 characters.');
}

export const env = {
  isProduction: process.env.NODE_ENV === 'production',
  port: readPort(),
  mongodbUri: readRequired('MONGODB_URI'),
  frontendUrl: readUrl('FRONTEND_URL'),
  githubClientId: readRequired('GITHUB_CLIENT_ID'),
  githubClientSecret: readRequired('GITHUB_CLIENT_SECRET'),
  githubCallbackUrl: readUrl('GITHUB_CALLBACK_URL'),
  githubWebhookSecret: readRequired('GITHUB_WEBHOOK_SECRET'),
  groqApiKey: process.env.GROQ_API_KEY?.trim() || null,
  sessionSecret,
  tokenEncryptionKey: readRequired('TOKEN_ENCRYPTION_KEY'),
} as const;
