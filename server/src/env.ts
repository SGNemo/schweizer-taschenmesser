/**
 * Numbers from the environment. A typo must stop the start with a clear message: `Number('6OO')`
 * is NaN, and NaN or 0 as a limit would silently switch a protection off (or block everybody).
 */
export function intEnv(
  env: Record<string, string | undefined>,
  name: string,
  range: { min: number; max: number },
): number | undefined {
  const raw = env[name]?.trim();
  if (raw === undefined || raw === '') return undefined;
  const value = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(value) || value < range.min || value > range.max) {
    throw new Error(
      `${name} must be a whole number from ${range.min} to ${range.max} (got "${raw}").`,
    );
  }
  return value;
}

/** The numeric settings of `index.ts`; throws with a message naming the bad variable. */
export function numericSettings(env: Record<string, string | undefined>) {
  return {
    port: intEnv(env, 'PORT', { min: 1, max: 65_535 }) ?? 8787,
    rateLimit: intEnv(env, 'RATE_LIMIT', { min: 1, max: 1_000_000 }),
    authFailureLimit: intEnv(env, 'AUTH_FAILURE_LIMIT', { min: 1, max: 1_000_000 }),
  };
}
