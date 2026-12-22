import { describe, expect, it } from 'vitest';
import { parsePublicIp } from './usePublicIp';

describe('parsePublicIp', () => {
  it('takes IPv4 and IPv6 addresses', () => {
    expect(parsePublicIp({ ip: '203.0.113.7' })).toBe('203.0.113.7');
    expect(parsePublicIp({ ip: '2001:db8::1' })).toBe('2001:db8::1');
  });
  it('refuses anything else', () => {
    for (const body of [null, undefined, {}, { ip: 1 }, { ip: '' }, { ip: '<b>1.1.1.1</b>' }, 'x'])
      expect(parsePublicIp(body)).toBeNull();
  });
});
