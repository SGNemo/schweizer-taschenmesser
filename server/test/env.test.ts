import { describe, expect, it } from 'vitest';
import { intEnv, numericSettings } from '../src/env.js';

describe('numeric environment settings', () => {
  it('uses the defaults when unset or empty', () => {
    expect(numericSettings({})).toEqual({
      port: 8787,
      rateLimit: undefined,
      authFailureLimit: undefined,
    });
    expect(numericSettings({ PORT: '', RATE_LIMIT: '  ' }).port).toBe(8787);
  });

  it('reads whole numbers', () => {
    expect(numericSettings({ PORT: '9000', RATE_LIMIT: '600', AUTH_FAILURE_LIMIT: ' 5 ' })).toEqual(
      {
        port: 9000,
        rateLimit: 600,
        authFailureLimit: 5,
      },
    );
  });

  it.each([
    ['PORT', 'abc'],
    ['PORT', '0'],
    ['PORT', '70000'],
    ['PORT', '80.5'],
    ['RATE_LIMIT', '6OO'],
    ['RATE_LIMIT', '0'],
    ['RATE_LIMIT', '-1'],
    ['RATE_LIMIT', '1e3'],
    ['AUTH_FAILURE_LIMIT', 'NaN'],
    ['AUTH_FAILURE_LIMIT', '0'],
  ])('refuses %s=%s with a message naming the variable', (name, value) => {
    expect(() => numericSettings({ [name]: value })).toThrow(new RegExp(`^${name} must be`));
  });

  it('checks the range it is given', () => {
    expect(intEnv({ X: '3' }, 'X', { min: 1, max: 3 })).toBe(3);
    expect(() => intEnv({ X: '4' }, 'X', { min: 1, max: 3 })).toThrow('from 1 to 3 (got "4")');
  });
});
