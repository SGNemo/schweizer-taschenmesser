/**
 * Site-wide constants. Plain JS (not TS) so astro.config.mjs can import it too.
 *
 * SITE_URL: the public origin (production). Cloudflare Pages may override it with the SITE_URL
 * environment variable; preview deployments use Cloudflare's CF_PAGES_URL so canonical links point
 * at the preview itself. Cloudflare sets CF_PAGES_URL in production too (to the address of that one
 * deployment), so it must not count there.
 */
export function siteUrl(env = process.env) {
  const preview = env.CF_PAGES === '1' && env.CF_PAGES_BRANCH !== (env.PRODUCTION_BRANCH || 'main');
  return env.SITE_URL || (preview && env.CF_PAGES_URL) || 'https://nemo.nemo-adhd-helper.online';
}
export const SITE_URL = siteUrl();

export const REPO = 'SGNemo/schweizer-taschenmesser';
export const REPO_URL = `https://github.com/${REPO}`;
export const RELEASES_URL = `${REPO_URL}/releases`;
export const CHANGELOG_URL = `${REPO_URL}/blob/main/CHANGELOG.md`;
export const ROADMAP_URL = `${REPO_URL}/blob/develop/docs/ROADMAP.md`;
// User docs: English source `<name>.md`; the German translation `<name>.de.md` is linked from there.
export const INSTALL_DOCS_URL = `${REPO_URL}/blob/develop/docs/user/installation.md`;
export const SECURITY_DOCS_URL = `${REPO_URL}/blob/develop/docs/user/security.md`;
export const SUPPORTER_DOCS_URL = `${REPO_URL}/blob/develop/docs/howto/supporter.md`;

/** Same value as web/src/pages/settings/supporterLinks.ts (SUPPORT_PAGE_URL); kept in step by scripts/links.test.mjs. */
export const KOFI_URL = 'https://ko-fi.com/nemojr';

/** Stable asset names of a release (web/scripts/lib/releaseAssets.ts). */
export const ASSETS = {
  windows: 'Nemo-Portable.exe',
  android: 'Nemo.apk',
};
export const DEV_PREVIEW = {
  windows: `${REPO_URL}/releases/download/dev-preview/Nemo-Portable-dev.exe`,
  android: `${REPO_URL}/releases/download/dev-preview/Nemo-dev.apk`,
};
/** The hosted PWA of the latest stable release (docs/howto/web-app-hosting.md). */
export const WEB_APP_URL = 'https://app.nemo-adhd-helper.online';

export const downloadUrl = (name) => `${REPO_URL}/releases/latest/download/${name}`;
