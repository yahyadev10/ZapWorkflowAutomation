import { describe, expect, it } from 'vitest';

import { UserDocument, toUserResponse } from '../src/models/user.model.js';

describe('toUserResponse', () => {
  it('returns public profile fields without token data', () => {
    const user = {
      _id: 'user-id',
      githubId: 'github-id',
      username: 'octocat',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1',
      accessTokenEncrypted: 'encrypted-token-data',
    } as unknown as UserDocument;

    const response = toUserResponse(user);

    expect(response).toEqual({
      id: 'user-id',
      githubId: 'github-id',
      username: 'octocat',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1',
    });
    expect(response).not.toHaveProperty('accessTokenEncrypted');
  });
});
