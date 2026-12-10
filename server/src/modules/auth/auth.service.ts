import { Octokit } from 'octokit';

import { env } from '../../config/env.js';
import { AppError } from '../../middleware/error-handler.js';
import { UserDocument, UserModel } from '../../models/user.model.js';
import { TokenEncryptionService } from './token-encryption.service.js';

interface GitHubProfile {
  githubId: string;
  username: string;
  avatarUrl?: string;
}

const tokenEncryptionService = new TokenEncryptionService(env.tokenEncryptionKey);

export function getGitHubAuthorizationUrl(state: string): string {
  const authorizationUrl = new URL('https://github.com/login/oauth/authorize');
  authorizationUrl.searchParams.set('client_id', env.githubClientId);
  authorizationUrl.searchParams.set('redirect_uri', env.githubCallbackUrl);
  authorizationUrl.searchParams.set('scope', 'read:user public_repo');
  authorizationUrl.searchParams.set('state', state);

  return authorizationUrl.toString();
}

async function exchangeCodeForToken(code: string): Promise<string> {
  try {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: env.githubClientId,
        client_secret: env.githubClientSecret,
        code,
        redirect_uri: env.githubCallbackUrl,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new AppError(502, 'GitHub authentication failed');
    }

    const payload: unknown = await response.json();
    const accessToken =
      typeof payload === 'object' && payload !== null && 'access_token' in payload
        ? payload.access_token
        : undefined;

    if (typeof accessToken !== 'string' || !accessToken) {
      throw new AppError(502, 'GitHub did not return a valid access token');
    }

    return accessToken;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(502, 'GitHub authentication service is unavailable');
  }
}

async function getGitHubProfile(accessToken: string): Promise<GitHubProfile> {
  try {
    const octokit = new Octokit({ auth: accessToken });
    const { data } = await octokit.request('GET /user', {
      request: { signal: AbortSignal.timeout(10_000) },
    });

    return {
      githubId: String(data.id),
      username: data.login,
      avatarUrl: data.avatar_url,
    };
  } catch {
    throw new AppError(502, 'Unable to retrieve the GitHub profile');
  }
}

export async function authenticateWithGitHub(code: string): Promise<UserDocument> {
  const accessToken = await exchangeCodeForToken(code);
  const profile = await getGitHubProfile(accessToken);
  const accessTokenEncrypted = tokenEncryptionService.encrypt(accessToken);

  const user = await UserModel.findOneAndUpdate(
    { githubId: profile.githubId },
    {
      $set: {
        username: profile.username,
        avatarUrl: profile.avatarUrl,
        accessTokenEncrypted,
      },
      $setOnInsert: { githubId: profile.githubId },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  ).exec();

  if (!user) {
    throw new AppError(500, 'Unable to persist the GitHub user');
  }

  return user;
}
