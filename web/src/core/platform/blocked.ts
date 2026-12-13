/**
 * The desktop/phone shell refused a request to this device or the local network: the user said no
 * to the native question, or it was not asked (three questions per run, an address of Nemo's own).
 * It asks again at the next start, so callers show their own calm text and do not retry on a timer.
 */
export class BlockedError extends Error {
  constructor() {
    super('blocked');
    this.name = 'BlockedError';
  }
}

export const isBlocked = (e: unknown): boolean => e instanceof BlockedError;
