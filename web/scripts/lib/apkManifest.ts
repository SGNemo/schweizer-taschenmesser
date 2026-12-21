/**
 * Check of the merged manifest inside the built APK (NS4): what Android really installs, after Gradle
 * merged the app manifest with every library and plugin manifest. `scripts/android-manifest.mjs` only
 * edits the app's own manifest before the build; this check reads the result (`apkanalyzer manifest
 * print`) and compares it with an allow-list kept here, so a new permission or exported component from
 * a dependency update fails the build until someone reviews it and adds it.
 * Erasable TypeScript, used by `../apk-manifest-check.mjs` and its unit test.
 */
import type { Finding } from './audit';

export interface MergedManifest {
  permissions: string[];
  /** Permissions the app itself declares (`<permission>`), with their protection level. */
  declared: { name: string; protectionLevel: string }[];
  /** Attributes of `<application>`. */
  application: Record<string, string>;
  /**
   * Components another app can start or bind (explicitly exported, or with an intent filter and no
   * `exported`), as `name` or `name (permission)` when `android:permission` guards it. A provider's
   * `readPermission`/`writePermission` is not read: such a provider is listed unguarded (fails closed).
   */
  exported: string[];
  /**
   * The typed intent filters of the exported components (those with a `mimeType`), one entry per
   * action × scheme × type: `MainActivity SEND * text/csv`, `MainActivity VIEW content text/csv`
   * (the component's simple name, the action's last word, `*` for no scheme). Filters without a
   * type (launcher, `nemo://` links) are not listed.
   */
  filters: string[];
  /** The packages the app may see (`<queries><package android:name="…"/>`); `<intent>` queries are not listed. */
  queries: string[];
}

export interface ManifestAllowList {
  permissions: readonly string[];
  exported: readonly string[];
  /** Every typed filter an exported component may have (see `MergedManifest.filters`). */
  filters?: readonly string[];
  /** Exactly these `<queries>` packages, no more and no fewer (see `MergedManifest.queries`). */
  queries?: readonly string[];
}

/**
 * The posting packages of the apps whose payment notifications can become suggestions (finance package 5,
 * `plugins/payment-notes`: `parsers/Parsers.kt` and the plugin's `<queries>`). An app joins only with the
 * maintainer's sample texts (CONCEPT-INTAKE §4.5); a shared system package (Google Play services) never does.
 * None yet.
 */
export const PAYMENT_NOTE_PACKAGES: readonly string[] = [];

/** The file types a bank export can come as (finance package 4b, CONCEPT-INTAKE §3). */
const BANK_TYPES = [
  'text/csv',
  'text/comma-separated-values',
  'application/xml',
  'text/xml',
  'application/x-ofx',
  'application/octet-stream',
] as const;

/**
 * Taken from the merged manifest of the release APK (dry run of `release.yml` on 2026-11-22, printed
 * by the check step) and reviewed entry by entry. Adding or changing an entry is a security review:
 * say in the PR why the app needs it. Exported components carry their guarding permission.
 */
export const APK_ALLOW_LIST: ManifestAllowList = {
  permissions: [
    'android.permission.INTERNET', // sync, AI providers, update checks
    'android.permission.CAMERA', // QR scanning (androidManifest.ts withCamera)
    'android.permission.ACCESS_NETWORK_STATE', // home-network sync: Wi-Fi callback (withLanWatch)
    'android.permission.CHANGE_WIFI_MULTICAST_STATE', // home-network sync: hub search
    'android.permission.REQUEST_INSTALL_PACKAGES', // plugins/apk-installer: in-app update
    'android.permission.RECEIVE_BOOT_COMPLETED', // tauri-plugin-notification: reminders after a restart
    'android.permission.WAKE_LOCK', // tauri-plugin-notification: deliver a scheduled reminder
    'android.permission.POST_NOTIFICATIONS', // reminders
    'android.permission.USE_BIOMETRIC', // plugins/secure-store: biometric unlock
    'android.permission.USE_FINGERPRINT', // androidx.biometric, for Android versions before 9
    // plugins/clip-clear: clear a copied password on time while Nemo is in the background (Sven's call, 2026-12-13).
    // Both are granted without a prompt: USE_EXACT_ALARM at install on Android 13+ (an alarm/reminder app, sideloaded),
    // SCHEDULE_EXACT_ALARM by default on Android 12 (the plugin declares it with maxSdkVersion 32; this list checks
    // names only).
    'android.permission.USE_EXACT_ALARM',
    'android.permission.SCHEDULE_EXACT_ALARM',
    // androidx.core: signature-level permission of the app itself for its non-exported receivers
    'io.github.sgnemo.taschenmesser.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
  ],
  exported: [
    'io.github.sgnemo.taschenmesser.MainActivity', // launcher, share target, nemo:// links, + bank files
    // Quick Settings tile "Erfassen"; only the system can bind it
    'io.github.sgnemo.taschenmesser.shareintent.CaptureTileService (android.permission.BIND_QUICK_SETTINGS_TILE)',
    // androidx.profileinstaller; only shell/adb (DUMP) can send to it
    'androidx.profileinstaller.ProfileInstallReceiver (android.permission.DUMP)',
    // Payment notifications as suggestions (finance package 5); only the system binds it, after the user's own
    // grant on Android's page; its first statement drops every app that is not ticked (empty by default)
    'io.github.sgnemo.taschenmesser.paymentnotes.PaymentNoteListener (android.permission.BIND_NOTIFICATION_LISTENER_SERVICE)',
    // Home-screen widgets „Schnellzugriff“, „Heute“, „Wetter“, „Kalender“, „E-Mail“, „KI-Chat“ (plugins/home-widgets,
    // Sven's yes 2026-12-20/21): a widget provider
    // must be exported for the launcher's APPWIDGET_UPDATE. Both read nothing from the broadcast; they redraw from the
    // app's private snapshot and fixed resources, and a tap only starts the app with a fixed screen name.
    'io.github.sgnemo.taschenmesser.homewidgets.QuickWidget',
    'io.github.sgnemo.taschenmesser.homewidgets.TodayWidget',
    'io.github.sgnemo.taschenmesser.homewidgets.WeatherWidget',
    'io.github.sgnemo.taschenmesser.homewidgets.CalendarWidget',
    'io.github.sgnemo.taschenmesser.homewidgets.MailWidget',
    'io.github.sgnemo.taschenmesser.homewidgets.ChatWidget',
  ],
  filters: [
    'MainActivity SEND * text/plain', // shared text and links (quick capture)
    // + bank files (finance package 4b): "Teilen" and "Öffnen mit", only content:// for VIEW
    ...BANK_TYPES.map((type) => `MainActivity SEND * ${type}`),
    ...BANK_TYPES.map((type) => `MainActivity VIEW content ${type}`),
    // + device exchange package 3 (maintainer's yes, 2026-12-01): photos and any other file, one or several, shared
    // to Nemo to go to the paired PC. Read only after the person picks „An deinen PC senden“ on the share page.
    'MainActivity SEND * image/*',
    'MainActivity SEND * */*',
    'MainActivity SEND_MULTIPLE * image/*',
    'MainActivity SEND_MULTIPLE * */*',
  ],
  queries: PAYMENT_NOTE_PACKAGES,
};

/** Never acceptable, whatever the list says: home-network sync must not read the Wi-Fi name. */
const NEVER = /^android\.permission\.ACCESS_(FINE|COARSE|BACKGROUND)_LOCATION$/;

const COMPONENTS = new Set(['activity', 'activity-alias', 'service', 'receiver', 'provider']);
const PERMISSION_TAGS = new Set([
  'uses-permission',
  'uses-permission-sdk-23',
  'uses-permission-sdk-m',
]);

function attributes(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of raw.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) out[m[1]!] = m[2]!;
  return out;
}

/** A small reader for the machine-written XML `apkanalyzer` prints; throws when it is not a manifest. */
export function parseManifest(xml: string): MergedManifest {
  const result: MergedManifest = {
    permissions: [],
    declared: [],
    application: {},
    exported: [],
    filters: [],
    queries: [],
  };
  interface El {
    tag: string;
    attrs: Record<string, string>;
    filter: boolean;
    /** intent-filter: its actions, schemes and types; component: its typed filters. */
    actions: string[];
    schemes: string[];
    types: string[];
    typed: string[];
  }
  const stack: El[] = [];
  let sawManifest = false;
  let sawApplication = false;
  const close = (el: El) => {
    if (el.tag === 'intent-filter') {
      const owner = stack.at(-1);
      if (!owner) return;
      for (const action of el.actions)
        for (const scheme of el.schemes.length ? el.schemes : ['*'])
          for (const type of el.types)
            owner.typed.push(`${action.split('.').at(-1)} ${scheme} ${type}`);
      return;
    }
    if (el.tag === 'action' || el.tag === 'data') {
      const f = stack.at(-1);
      if (f?.tag !== 'intent-filter') return;
      if (el.tag === 'action' && el.attrs['android:name']) f.actions.push(el.attrs['android:name']);
      if (el.tag === 'data' && el.attrs['android:scheme'])
        f.schemes.push(el.attrs['android:scheme']);
      if (el.tag === 'data' && el.attrs['android:mimeType'])
        f.types.push(el.attrs['android:mimeType']);
      return;
    }
    if (!COMPONENTS.has(el.tag) || stack.at(-1)?.tag !== 'application') return;
    const exported = el.attrs['android:exported'];
    if (exported === 'true' || (exported === undefined && el.filter)) {
      const name = el.attrs['android:name'] ?? '(unnamed)';
      const guard = el.attrs['android:permission'];
      result.exported.push(guard ? `${name} (${guard})` : name);
      const simple = name.split('.').at(-1) ?? name;
      for (const f of el.typed) result.filters.push(`${simple} ${f}`);
    }
  };
  for (const m of xml.matchAll(/<(\/?)([A-Za-z][\w.-]*)((?:[^>"]|"[^"]*")*?)(\/?)>/g)) {
    const [, closing, tag, raw, selfClosing] = m as unknown as [
      string,
      string,
      string,
      string,
      string,
    ];
    if (closing) {
      const el = stack.pop();
      if (!el || el.tag !== tag) throw new Error(`unbalanced </${tag}>`);
      close(el);
      continue;
    }
    const attrs = attributes(raw);
    if (tag === 'manifest') sawManifest = true;
    if (tag === 'application' && stack.at(-1)?.tag === 'manifest') {
      sawApplication = true;
      result.application = attrs;
    }
    if (PERMISSION_TAGS.has(tag) && stack.at(-1)?.tag === 'manifest' && attrs['android:name']) {
      result.permissions.push(attrs['android:name']);
    }
    if (tag === 'permission' && stack.at(-1)?.tag === 'manifest' && attrs['android:name']) {
      result.declared.push({
        name: attrs['android:name'],
        protectionLevel: attrs['android:protectionLevel'] ?? 'normal',
      });
    }
    // A permission tree lets the app add permissions at run time, with any protection level.
    if (tag === 'permission-tree' && stack.at(-1)?.tag === 'manifest') {
      result.declared.push({ name: attrs['android:name'] ?? '(tree)', protectionLevel: 'tree' });
    }
    if (
      tag === 'package' &&
      stack.at(-1)?.tag === 'queries' &&
      stack.at(-2)?.tag === 'manifest' &&
      attrs['android:name']
    ) {
      result.queries.push(attrs['android:name']);
    }
    if (tag === 'intent-filter') {
      const owner = stack.at(-1);
      if (owner) owner.filter = true;
    }
    const el: El = { tag, attrs, filter: false, actions: [], schemes: [], types: [], typed: [] };
    if (selfClosing) close(el);
    else stack.push(el);
  }
  if (!sawManifest || !sawApplication || stack.length > 0)
    throw new Error('not a complete manifest');
  return result;
}

const FILE = 'AndroidManifest.xml';

export function checkMergedManifest(
  xml: string,
  allow: ManifestAllowList = APK_ALLOW_LIST,
): Finding[] {
  let m: MergedManifest;
  try {
    m = parseManifest(xml);
  } catch {
    return [{ file: FILE, rule: 'manifest-unreadable' }];
  }
  const findings: Finding[] = [];
  for (const p of new Set(m.permissions)) {
    if (NEVER.test(p) || !allow.permissions.includes(p)) {
      findings.push({ file: FILE, rule: 'permission-not-allowed', detail: p });
    }
  }
  for (const c of m.exported) {
    if (!allow.exported.includes(c))
      findings.push({ file: FILE, rule: 'exported-not-allowed', detail: c });
  }
  if (allow.filters) {
    for (const f of new Set(m.filters)) {
      if (!allow.filters.includes(f))
        findings.push({ file: FILE, rule: 'filter-not-allowed', detail: f });
    }
  }
  if (allow.queries) {
    const seen = new Set(m.queries);
    for (const q of seen)
      if (!allow.queries.includes(q))
        findings.push({ file: FILE, rule: 'query-not-allowed', detail: q });
    for (const q of allow.queries)
      if (!seen.has(q)) findings.push({ file: FILE, rule: 'query-missing', detail: q });
  }
  // Another app must not be able to hold a permission the app declares for itself.
  for (const p of m.declared) {
    const level = p.protectionLevel;
    // apkanalyzer prints the name; a raw value is the flag word (base 0x2 = signature)
    const signature = /^0x/i.test(level)
      ? (Number.parseInt(level, 16) & 0xf) === 2
      : level.split('|').includes('signature');
    if (!signature) {
      findings.push({ file: FILE, rule: 'permission-not-signature', detail: p.name });
    }
  }
  const app = m.application;
  if (app['android:allowBackup'] !== 'false') findings.push({ file: FILE, rule: 'backup-allowed' });
  if (app['android:usesCleartextTraffic'] === 'true')
    findings.push({ file: FILE, rule: 'cleartext-allowed' });
  if (app['android:debuggable'] === 'true') findings.push({ file: FILE, rule: 'debuggable' });
  if (app['android:testOnly'] === 'true') findings.push({ file: FILE, rule: 'test-only' });
  // A network security config can allow cleartext per domain; none is expected.
  if (app['android:networkSecurityConfig'] !== undefined) {
    findings.push({ file: FILE, rule: 'network-security-config' });
  }
  return findings;
}
