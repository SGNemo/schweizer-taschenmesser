import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  APK_ALLOW_LIST,
  PAYMENT_NOTE_PACKAGES,
  checkMergedManifest,
  parseManifest,
} from './apkManifest';

const NS = 'xmlns:android="http://schemas.android.com/apk/res/android"';

/** A merged manifest as `apkanalyzer manifest print` shows it (invented, trimmed). */
function manifest({
  permissions = ['android.permission.INTERNET'],
  application = 'android:allowBackup="false"',
  components = '',
}: { permissions?: string[]; application?: string; components?: string } = {}): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<manifest ${NS} package="io.example.app" android:versionCode="1">
  <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36" />
${permissions.map((p) => `  <uses-permission android:name="${p}" />`).join('\n')}
  <application android:label="App" ${application}>
    <activity android:name="io.example.app.MainActivity" android:exported="true">
      <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LAUNCHER" />
      </intent-filter>
    </activity>
${components}
  </application>
</manifest>`;
}

const allow = {
  permissions: ['android.permission.INTERNET'],
  exported: ['io.example.app.MainActivity'],
};

describe('merged APK manifest (NS4)', () => {
  it('parses permissions, application flags and exported components', () => {
    const m = parseManifest(
      manifest({
        permissions: ['android.permission.INTERNET', 'android.permission.CAMERA'],
        components:
          '    <receiver android:name="x.R" android:exported="false" />\n    <service android:name="x.S"><intent-filter><action android:name="a" /></intent-filter></service>',
      }),
    );
    expect(m.permissions).toEqual(['android.permission.INTERNET', 'android.permission.CAMERA']);
    expect(m.application['android:allowBackup']).toBe('false');
    // no explicit exported + intent filter = exported (the old Android default)
    expect(m.exported).toEqual(['io.example.app.MainActivity', 'x.S']);
  });

  it('passes a manifest that matches the allow-list', () => {
    expect(checkMergedManifest(manifest(), allow)).toEqual([]);
  });

  it('fails on a permission that is not on the list', () => {
    expect(
      checkMergedManifest(
        manifest({
          permissions: ['android.permission.INTERNET', 'android.permission.READ_CONTACTS'],
        }),
        allow,
      ),
    ).toEqual([
      {
        file: 'AndroidManifest.xml',
        rule: 'permission-not-allowed',
        detail: 'android.permission.READ_CONTACTS',
      },
    ]);
  });

  it('fails on an exported component that is not on the list', () => {
    expect(
      checkMergedManifest(
        manifest({ components: '    <provider android:name="x.Files" android:exported="true" />' }),
        allow,
      ),
    ).toEqual([{ file: 'AndroidManifest.xml', rule: 'exported-not-allowed', detail: 'x.Files' }]);
  });

  it('fails on cleartext, backup, debuggable and a network security config', () => {
    const rules = (application: string) =>
      checkMergedManifest(manifest({ application }), allow).map((f) => f.rule);
    expect(rules('android:allowBackup="false" android:usesCleartextTraffic="true"')).toEqual([
      'cleartext-allowed',
    ]);
    expect(rules('android:allowBackup="true"')).toEqual(['backup-allowed']);
    expect(rules('')).toEqual(['backup-allowed']);
    expect(rules('android:allowBackup="false" android:debuggable="true"')).toEqual(['debuggable']);
    expect(rules('android:allowBackup="false" android:networkSecurityConfig="@xml/nsc"')).toEqual([
      'network-security-config',
    ]);
    expect(rules('android:allowBackup="false" android:usesCleartextTraffic="false"')).toEqual([]);
  });

  it('an exported component is listed with the permission that guards it', () => {
    const guarded =
      '    <receiver android:name="x.R" android:exported="true" android:permission="android.permission.DUMP" />';
    expect(parseManifest(manifest({ components: guarded })).exported).toContain(
      'x.R (android.permission.DUMP)',
    );
    // listed with its guard: passes; the same name without the guard fails
    const withGuard = { ...allow, exported: [...allow.exported, 'x.R (android.permission.DUMP)'] };
    expect(checkMergedManifest(manifest({ components: guarded }), withGuard)).toEqual([]);
    expect(
      checkMergedManifest(
        manifest({ components: '    <receiver android:name="x.R" android:exported="true" />' }),
        withGuard,
      ).map((f) => f.detail),
    ).toEqual(['x.R']);
  });

  it('a location permission is never allowed, whatever the list says', () => {
    expect(
      checkMergedManifest(manifest({ permissions: ['android.permission.ACCESS_FINE_LOCATION'] }), {
        ...allow,
        permissions: ['android.permission.ACCESS_FINE_LOCATION'],
      }).map((f) => f.rule),
    ).toEqual(['permission-not-allowed']);
  });

  it('an unreadable manifest is a finding', () => {
    expect(checkMergedManifest('not xml', allow).map((f) => f.rule)).toEqual([
      'manifest-unreadable',
    ]);
  });
  describe('typed intent filters (finance package 4b: bank files)', () => {
    const TYPES = [
      'text/csv',
      'text/comma-separated-values',
      'application/xml',
      'text/xml',
      'application/x-ofx',
      'application/octet-stream',
    ];
    const data = (types: string[], scheme?: string) =>
      [
        ...(scheme ? [`<data android:scheme="${scheme}" />`] : []),
        ...types.map((t) => `<data android:mimeType="${t}" />`),
      ].join('');
    /** MainActivity as the share-intent plugin merges it: text, then the two bank-file filters. */
    const main = (extra = '') => `<?xml version="1.0" encoding="utf-8"?>
<manifest ${NS} package="io.github.sgnemo.taschenmesser">
  <uses-permission android:name="android.permission.INTERNET" />
  <application android:allowBackup="false">
    <activity android:name="io.github.sgnemo.taschenmesser.MainActivity" android:exported="true">
      <intent-filter><action android:name="android.intent.action.MAIN" /><category android:name="android.intent.category.LAUNCHER" /></intent-filter>
      <intent-filter><action android:name="android.intent.action.VIEW" /><data android:scheme="nemo" /></intent-filter>
      <intent-filter><action android:name="android.intent.action.SEND" /><category android:name="android.intent.category.DEFAULT" />${data(['text/plain'])}</intent-filter>
      <intent-filter><action android:name="android.intent.action.SEND" /><category android:name="android.intent.category.DEFAULT" />${data(TYPES)}</intent-filter>
      <intent-filter><action android:name="android.intent.action.VIEW" /><category android:name="android.intent.category.DEFAULT" />${data(TYPES, 'content')}</intent-filter>
      ${extra}
    </activity>
  </application>
</manifest>`;

    it('lists one entry per action, scheme and type; untyped filters are left out', () => {
      const m = parseManifest(main());
      expect(m.filters).toHaveLength(13);
      expect(m.filters).toContain('MainActivity SEND * text/plain');
      expect(m.filters).toContain('MainActivity SEND * application/x-ofx');
      expect(m.filters).toContain('MainActivity VIEW content text/csv');
      expect(m.filters.some((f) => f.includes('nemo'))).toBe(false);
    });

    it("the app's own list passes exactly the text share and the bank files", () => {
      expect(
        checkMergedManifest(main(), APK_ALLOW_LIST).filter((f) => f.rule === 'filter-not-allowed'),
      ).toEqual([]);
    });

    it('fails on any other type, and on VIEW for file://', () => {
      const other = `<intent-filter><action android:name="android.intent.action.SEND" />${data(['image/*', 'application/pdf'])}</intent-filter>
      <intent-filter><action android:name="android.intent.action.VIEW" />${data(['text/csv'], 'file')}</intent-filter>
      <intent-filter><action android:name="android.intent.action.SEND_MULTIPLE" />${data(['text/csv'])}</intent-filter>`;
      expect(
        checkMergedManifest(main(other), APK_ALLOW_LIST)
          .filter((f) => f.rule === 'filter-not-allowed')
          .map((f) => f.detail),
      ).toEqual([
        'MainActivity SEND * image/*',
        'MainActivity SEND * application/pdf',
        'MainActivity VIEW file text/csv',
        'MainActivity SEND_MULTIPLE * text/csv',
      ]);
    });
  });

  describe('payment notifications (finance package 5)', () => {
    const LISTENER = 'io.github.sgnemo.taschenmesser.paymentnotes.PaymentNoteListener';
    const GUARD = 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE';
    /** The app's merged manifest with the plugin's service and its `<queries>` (as the plugin declares them). */
    const merged = (
      packages: readonly string[],
      extra = '',
    ) => `<?xml version="1.0" encoding="utf-8"?>
<manifest ${NS} package="io.github.sgnemo.taschenmesser">
  <uses-permission android:name="android.permission.INTERNET" />
  <queries>
    <intent><action android:name="android.intent.action.VIEW" /><category android:name="android.intent.category.BROWSABLE" /><data android:scheme="https" /></intent>
${packages.map((p) => `    <package android:name="${p}" />`).join('\n')}
  </queries>
  <application android:allowBackup="false">
    <activity android:name="io.github.sgnemo.taschenmesser.MainActivity" android:exported="true">
      <intent-filter><action android:name="android.intent.action.MAIN" /><category android:name="android.intent.category.LAUNCHER" /></intent-filter>
    </activity>
    <service android:name="${LISTENER}" android:exported="true" android:label="@string/nemo_payment_notes" android:permission="${GUARD}">
      <intent-filter><action android:name="android.service.notification.NotificationListenerService" /></intent-filter>
    </service>
    ${extra}
  </application>
</manifest>`;

    it('lists the service with its guard and the <queries> packages; nothing else new', () => {
      const m = parseManifest(merged(['com.example.wallet']));
      expect(m.exported).toContain(`${LISTENER} (${GUARD})`);
      expect(m.queries).toEqual(['com.example.wallet']);
      // No new permission: the guard is the service's, not one the app uses.
      expect(m.permissions).toEqual(['android.permission.INTERNET']);
      expect(m.filters).toEqual([]);
      expect(checkMergedManifest(merged(PAYMENT_NOTE_PACKAGES), APK_ALLOW_LIST)).toEqual([]);
    });

    it('the allow-list has the service only with the system guard', () => {
      expect(APK_ALLOW_LIST.exported).toContain(`${LISTENER} (${GUARD})`);
      expect(APK_ALLOW_LIST.exported).not.toContain(LISTENER);
      expect(APK_ALLOW_LIST.permissions).not.toContain(GUARD);
      const unguarded = merged(PAYMENT_NOTE_PACKAGES).replace(` android:permission="${GUARD}"`, '');
      expect(checkMergedManifest(unguarded, APK_ALLOW_LIST).map((f) => f.detail)).toEqual([
        LISTENER,
      ]);
    });

    it('the <queries> packages are exactly the list: an extra one fails, a missing one too', () => {
      expect(
        checkMergedManifest(merged([...PAYMENT_NOTE_PACKAGES, 'com.example.chat']), APK_ALLOW_LIST),
      ).toEqual([
        { file: 'AndroidManifest.xml', rule: 'query-not-allowed', detail: 'com.example.chat' },
      ]);
      expect(
        checkMergedManifest(merged([]), { ...APK_ALLOW_LIST, queries: ['com.example.wallet'] }),
      ).toEqual([
        { file: 'AndroidManifest.xml', rule: 'query-missing', detail: 'com.example.wallet' },
      ]);
    });

    it("the plugin's own <queries> and Parsers.kt name exactly these packages", () => {
      const plugin = 'src-tauri/plugins/payment-notes/android/src/main';
      // The manifest's comment names no element, so every `<package` found is a real one.
      const xml = readFileSync(`${plugin}/AndroidManifest.xml`, 'utf8');
      const declared = [...xml.matchAll(/<package android:name="([^"]+)"/g)].map((m) => m[1]);
      expect(declared).toEqual([...PAYMENT_NOTE_PACKAGES]);
      const parsers = readFileSync(
        `${plugin}/java/io/github/sgnemo/taschenmesser/paymentnotes/parsers/Parsers.kt`,
        'utf8',
      );
      const list = parsers.split('val ALL: List<AppParser> = listOf(')[1]!.split(')')[0]!;
      expect(list.trim() === '').toBe(PAYMENT_NOTE_PACKAGES.length === 0);
    });

    it('a shared system package is never on the list', () => {
      expect(PAYMENT_NOTE_PACKAGES).not.toContain('com.google.android.gms');
    });
  });
});
