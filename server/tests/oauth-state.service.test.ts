import { describe, expect, it } from 'vitest';

import {
  createOAuthState,
  isValidOAuthState,
} from '../src/modules/auth/oauth-state.service.js';

describe('OAuth state validation', () => {
  it('accepts the exact state stored in the session', () => {
    const state = createOAuthState();

    expect(isValidOAuthState(state, state)).toBe(true);
  });

  it('rejects a different state', () => {
    expect(isValidOAuthState(createOAuthState(), createOAuthState())).toBe(false);
  });

  it('rejects missing state values', () => {
    const state = createOAuthState();

    expect(isValidOAuthState(undefined, state)).toBe(false);
    expect(isValidOAuthState(state, undefined)).toBe(false);
  });

  it('creates unique random state values', () => {
    expect(createOAuthState()).not.toBe(createOAuthState());
  });
});
