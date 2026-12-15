/**
 * Provider details for the imprint and privacy pages. They are NOT in the repository: the build reads
 * them from environment variables (Cloudflare Pages → Settings → Environment variables), so a change of
 * address is a variable edit plus a redeploy, never a commit.
 *
 *   IMPRESSUM_NAME          full name
 *   IMPRESSUM_STREET        street and number
 *   IMPRESSUM_POSTCODE_CITY postcode and city
 *   IMPRESSUM_COUNTRY       optional, default "Deutschland" / "Germany" (language of the page)
 *
 * A production build on Cloudflare Pages (branch `main`, or the one named in
 * `PRODUCTION_BRANCH`) fails when one of the three is missing, so the site can never go live with an empty imprint. Local, CI and preview builds
 * show a visible note instead and keep working.
 *
 * Cloudflare's "Production" is `main` (since 1.0.0, 2026-12-14: the site goes live with each release);
 * `develop` and PR branches build as *Preview* and show the note, so the three variables are needed in
 * Production only.
 */
const REQUIRED = ['IMPRESSUM_NAME', 'IMPRESSUM_STREET', 'IMPRESSUM_POSTCODE_CITY'];

/** @returns {{ name: string, street: string, postcodeCity: string, country: { de: string, en: string }, complete: boolean }} */
export function provider(env = process.env) {
  const missing = REQUIRED.filter((key) => !env[key]?.trim());
  const branches = env.PRODUCTION_BRANCH ? [env.PRODUCTION_BRANCH] : ['main'];
  const production = env.CF_PAGES === '1' && branches.includes(env.CF_PAGES_BRANCH);
  if (missing.length > 0 && production) {
    // The variables must exist in the environment that builds the branch named here (Production for `main`).
    throw new Error(
      `Imprint details missing in the build of branch "${env.CF_PAGES_BRANCH}": set ${missing.join(', ')} in the Cloudflare Pages environment variables of the environment that builds this branch (Production for the production branch, otherwise Preview; see site/README.md).`,
    );
  }
  const value = (key) => env[key]?.trim() || '(nicht gesetzt / not set)';
  const country = env.IMPRESSUM_COUNTRY?.trim();
  return {
    name: value('IMPRESSUM_NAME'),
    street: value('IMPRESSUM_STREET'),
    postcodeCity: value('IMPRESSUM_POSTCODE_CITY'),
    country: { de: country || 'Deutschland', en: country || 'Germany' },
    complete: missing.length === 0,
  };
}
