import { createElement, Fragment, Suspense, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useParams } from 'react-router';
import { CopySchemaButton } from '@/core/dataapi/CopySchemaButton';
import { JSON_IMPORTER_ID } from '@/core/dataapi/importer';
import { hasStartData, importersOf } from '@/core/dataapi/onboarding';
import { StartDataButton } from '@/core/importer/StartDataButton';
import { useModuleStates } from '@/core/modules/activation';
import { lazyComponent, preloadComponent } from '@/core/modules/lazy';
import { availableManifests, useCatalogManifests } from '@/core/modules/available';
import { settingsExtras, type ModuleManifest } from '@/core/modules/types';
import { settingFieldsFailed, settingFieldsOf, settingFieldsPending } from '@/core/settings/fields';
import { useSettingFields } from '@/core/settings/loadFields';
import { changedKeys, fieldBlocks } from '@/core/settings/moduleBlocks';
import { settingsPath } from '@/core/settings/registry/paths';
import { getSettings, useSettings } from '@/core/settings/settings';
import { t } from '@/strings';
import { tOnboarding } from '@/strings.onboarding';
import { tSettings2 } from '@/strings.settings2';
import { tSettingsV3 } from '@/strings.settingsV3';
import { usePictureShown, useUiStore } from '@/stores/ui';
import { tComfort } from '@/strings.comfort';
import {
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  ListSurface,
  SettingRow,
  SettingsGroup,
  Switch,
  useMediaQuery,
} from '@/ui';
import { FieldRow, FieldsFailedRow } from './ModuleSection';
import { STATUS_LOOK } from './categoryLook';
import { hasKitPicture, hasModulePage } from './hasModulePage';
import { WIDE_QUERY } from './wide';
import { LibraryRow } from '../library/LibraryRow';
import { libraryGroups } from '../library/libraryGroups';
import { useModuleSwitch } from '../library/useModuleSwitch';
import tools from '../tools/ToolLibrary.module.css';
import { SettingsTitle } from './components/SettingsTitle';
import styles from './ModuleSettingsPage.module.css';
import settingsStyles from './settings.module.css';

/** How many settings of each module differ from their default (live), by module id. */
function useChangedCounts(
  manifests: readonly ModuleManifest[],
): Record<string, number> | undefined {
  const ids = manifests.map((m) => m.id).join(',');
  // Lazy rows (core/settings/fields.ts): loaded outside the query (no foreign await inside a live query);
  // their arrival re-runs it. While they load, no count rather than a wrong 0.
  const fields = useSettingFields(true);
  return useLiveQuery(async () => {
    if (settingFieldsPending(manifests)) return undefined;
    const out: Record<string, number> = {};
    for (const m of manifests) {
      if (settingFieldsFailed(m)) continue; // rows missing: no count rather than a false "unchanged"
      const v = await getSettings(`module.${m.id}`, m.settings.schema, m.settings.defaults);
      out[m.id] = changedKeys(
        settingFieldsOf(m),
        v as Record<string, unknown>,
        m.settings.defaults,
      ).length;
    }
    return out;
  }, [ids, fields]);
}

/** Module identity in the page head (identity v3.1): tinted head in the module's hues with its area pattern, icon plate and the signature at size S. */
function ModuleHead({ manifest }: { manifest: ModuleManifest }) {
  const o = tSettings2.use().modulePage;
  const v3 = tSettingsV3.use();
  // Phone: the button beside the title leads back to the list of modules (no back row above the page).
  const wide = useMediaQuery(WIDE_QUERY);
  return (
    <SettingsTitle
      hue={manifest.identity.hue}
      area={manifest.area ?? 'system'}
      icon={manifest.icon}
      eyebrow={v3.modulesEyebrow}
      title={manifest.name}
      titleId={`module-${manifest.id}`}
      description={manifest.description}
      back={wide ? undefined : { to: settingsPath('module'), label: o.all }}
      testId="module-settings-head"
      // Phone: the link to the library is the last row of the page, so the head stays two lines.
      actions={wide ? <LibraryLink manifest={manifest} /> : undefined}
    />
  );
}

/** "In der Bibliothek ansehen": beside the description on the desktop, the page's last row on the phone. */
function LibraryLink({ manifest }: { manifest: ModuleManifest }) {
  const o = tSettings2.use().modulePage;
  return (
    <Link to={`/library#module-${manifest.id}`} className={styles.libraryLink}>
      {o.library}
    </Link>
  );
}

/** The head of a module route that has no module page (unknown, off, loading): the settings title, nothing more. */
function PlainHead() {
  const wide = useMediaQuery(WIDE_QUERY);
  const o = tSettings2.use().modulePage;
  return (
    <SettingsTitle
      {...STATUS_LOOK}
      back={wide ? undefined : { to: settingsPath('module'), label: o.all }}
      icon="settings"
      eyebrow={tSettingsV3.use().modulesEyebrow}
      title={t.settings.title}
    />
  );
}

/**
 * The head of `/settings/modules/<id>`, rendered by the settings layout in the same slot as the category heads (so the
 * search and the page do not jump between pages): the module's identity, or the plain settings head while the states
 * load and for a module that is unknown, off or has no settings page.
 */
export function ModuleRouteHead({ moduleId }: { moduleId: string }) {
  const states = useModuleStates();
  const manifest = availableManifests().find((m) => m.id === moduleId);
  if (!states || !manifest || !states[manifest.id] || !hasModulePage(manifest))
    return <PlainHead />;
  return <ModuleHead manifest={manifest} />;
}

/** `/settings/modules/<id>`: one module's settings in the same five blocks for every module (the head is the layout's). */
export function ModuleSettingsPage() {
  const { moduleId } = useParams();
  const states = useModuleStates();
  const o = tSettings2.use().modulePage;
  const manifest = availableManifests().find((m) => m.id === moduleId);
  if (!states) return null;
  if (!manifest || !states[manifest.id] || !hasModulePage(manifest)) {
    return (
      <EmptyState compact title={o.notFound}>
        <Link to={settingsPath('module')} className={styles.emptyLink}>
          {o.all}
        </Link>
      </EmptyState>
    );
  }
  return <ModuleSettingsBody manifest={manifest} />;
}

function ModuleSettingsBody({ manifest }: { manifest: ModuleManifest }) {
  const o = tSettings2.use().modulePage;
  const c = tSettings2.use().changed;
  const { schema, defaults } = manifest.settings;
  useSettingFields(manifest); // lazy rows (core/settings/fields.ts): load now, re-render once they arrived
  const fields = settingFieldsOf(manifest);
  const [values, patch] = useSettings(`module.${manifest.id}`, schema, defaults);
  const toast = useUiStore((st) => st.toast);
  const wide = useMediaQuery(WIDE_QUERY);
  // The module's own rows (`extra`) load with the page, not after it: a row that pops in later shifts what is below.
  const extras = settingsExtras(manifest.settings);
  const [extraReady, setExtraReady] = useState(extras.length === 0);
  useEffect(() => {
    const list = settingsExtras(manifest.settings);
    if (list.length > 0)
      void Promise.all(list.map((x) => preloadComponent(x.component))).then(() =>
        setExtraReady(true),
      );
  }, [manifest.settings]);
  // Rows that pop in later would shift the page: wait for them like for the extras.
  if (!values || !extraReady || settingFieldsPending([manifest])) return null;
  const v = values as Record<string, unknown>;
  const sectionId = `module-${manifest.id}`;
  const startData = hasStartData(manifest);
  const blocks = fieldBlocks(fields, startData);
  const changedList = changedKeys(fields, v, defaults);
  const changed = changedList.length;
  const resetAll = () => {
    const before = Object.fromEntries(changedList.map((k) => [k, v[k]]));
    void patch(Object.fromEntries(changedList.map((k) => [k, defaults[k]])));
    toast(tComfort.get().reset.done(manifest.name), {
      label: t.ui.undo,
      run: () => void patch(before),
    });
  };
  // A module's own quiet rows, each right after one of its fields (`ModuleSettings.extra`); `lazyComponent` keeps one
  // per loader. A key that names no field (renamed, mistyped) still shows the row: after the last field the page draws.
  const lastKey = blocks.at(-1)?.fields.at(-1)?.key;
  const extraRows = extras.map((x) => ({
    after: fields.some((f) => f.key === x.after) ? x.after : lastKey,
    Extra: lazyComponent(x.component),
  }));
  const rows = (list: typeof fields) =>
    list.map((f) => (
      <Fragment key={f.key}>
        <FieldRow
          sectionId={sectionId}
          field={f}
          value={v[f.key]}
          defaultValue={defaults[f.key]}
          onChange={(value) => void patch({ [f.key]: value })}
        />
        {extraRows
          .filter((x) => x.after === f.key)
          .map(({ Extra }, n) => (
            <Suspense key={n} fallback={null}>
              {createElement(Extra)}
            </Suspense>
          ))}
      </Fragment>
    ));
  return (
    <section
      aria-labelledby={sectionId}
      className={styles.page}
      data-testid={`module-settings-${manifest.id}`}
    >
      {settingFieldsFailed(manifest) ? <FieldsFailedRow manifest={manifest} /> : null}
      {changed ? (
        <div className={styles.changedRow}>
          <Badge>{o.changed(changed)}</Badge>
          <Button variant="ghost" onClick={resetAll} data-testid="module-reset-all">
            {c.resetModule}
          </Button>
        </div>
      ) : null}
      {blocks.map((b) => {
        const title = manifest.settings.blockTitles?.[b.group] ?? o.blocks[b.group];
        const body = (
          <>
            {rows(b.fields)}
            {b.group === 'data' && startData ? (
              <SettingRow
                id={`${sectionId}--startdata`}
                label={tOnboarding.rowLabel}
                description={tOnboarding.rowHint}
              >
                <span className={settingsStyles.row}>
                  {importersOf(manifest).some((i) => i.id === JSON_IMPORTER_ID) ? (
                    <CopySchemaButton manifest={manifest} />
                  ) : null}
                  <StartDataButton moduleId={manifest.id} setupLink={false} />
                </span>
              </SettingRow>
            ) : null}
          </>
        );
        return b.group === 'advanced' ? (
          <details key={b.group} className={styles.fold} data-testid="module-settings-advanced">
            <summary className={styles.foldSummary}>{title}</summary>
            <div className={styles.foldBody}>{body}</div>
          </details>
        ) : (
          <SettingsGroup key={b.group} id={`${sectionId}-${b.group}`} title={title}>
            {body}
          </SettingsGroup>
        );
      })}
      {hasKitPicture(manifest) ? <PictureRow manifest={manifest} /> : null}
      {wide ? null : <LibraryLink manifest={manifest} />}
    </section>
  );
}

/**
 * "Bild zeigen" (living scenes, COPY §1): on the settings page of every module with a picture; off, that module's
 * cards behave as under "Aufgeräumt" and its things leave the panorama. Device-local (`tm-pictures-off`).
 */
function PictureRow({ manifest }: { manifest: ModuleManifest }) {
  const p = t.settings.pictures;
  const shown = usePictureShown(manifest.id);
  const set = useUiStore((s) => s.setPictureShown);
  return (
    <SettingsGroup id={`module-${manifest.id}-pictures`} title={p.title}>
      <SettingRow id={`module-${manifest.id}--picture`} label={p.module} description={p.moduleHint}>
        <Switch
          label={p.module}
          labelHidden
          checked={shown}
          onChange={(on) => set(manifest.id, on)}
        />
      </SettingRow>
    </SettingsGroup>
  );
}

/**
 * The "Module" category's list: every module of the catalogue as the same row as Werkzeugkasten (`LibraryRow`),
 * grouped by area like the library. The switch is the library's (`useModuleSwitch`); a module that is on and has a
 * page of its own links to it ("Einstellungen"); how many of its settings differ from the default is said only when
 * any do.
 */
export function ModuleList() {
  const states = useModuleStates();
  const o = tSettings2.use().modulePage;
  const toggle = tComfort.use().library.toggle;
  const catalog = useCatalogManifests(states);
  const sw = useModuleSwitch();
  // A preview module that was just switched off leaves the catalogue; its row stays while the page is open, so the
  // switch (and the keyboard focus on it) does not vanish mid-action.
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const pool = [
    ...catalog,
    ...availableManifests().filter((m) => held.has(m.id) && !catalog.includes(m)),
  ];
  const isOn = (m: ModuleManifest) => states?.[m.id] ?? false;
  const withPage = pool.filter((m) => isOn(m) && hasModulePage(m));
  const counts = useChangedCounts(withPage);
  if (!states) return null;
  return (
    <div className={styles.list} data-testid="module-list">
      {libraryGroups(pool).map((g) => (
        <section
          key={g.id}
          aria-labelledby={`module-list-${g.id}`}
          className={tools.group}
          data-area={g.area}
        >
          <h3 id={`module-list-${g.id}`} className={tools.groupHead}>
            {g.label}
            <span className={tools.groupCount}>
              {o.groupCount(g.manifests.filter(isOn).length, g.manifests.length)}
            </span>
          </h3>
          <ListSurface>
            {g.manifests.map((m) => {
              const on = isOn(m);
              const changed = on && hasModulePage(m) ? counts?.[m.id] : undefined;
              return (
                <li
                  key={m.id}
                  data-testid={`module-row-${m.id}`}
                  data-hue={m.identity.hue}
                  className={tools.item}
                >
                  <LibraryRow
                    hue={m.identity.hue}
                    icon={m.icon}
                    name={m.name}
                    description={m.description}
                    clamp
                    note={changed ? o.changed(changed) : undefined}
                    badges={
                      m.maturity === 'preview' ? <Badge>{t.settings.maturity.badge}</Badge> : null
                    }
                    on={on}
                    switchLabel={toggle(m.name, on)}
                    onToggle={(next) => {
                      setHeld((h) => new Set(h).add(m.id));
                      sw.set(m, next);
                    }}
                    action={
                      hasModulePage(m) ? (
                        <ButtonLink
                          to={`/settings/modules/${m.id}`}
                          aria-label={o.settingsOf(m.name)}
                          data-testid={`module-link-${m.id}`}
                        >
                          {o.settings}
                        </ButtonLink>
                      ) : undefined
                    }
                  />
                </li>
              );
            })}
          </ListSurface>
        </section>
      ))}
      <Link to="/library" className={settingsStyles.footLink} data-testid="module-list-all">
        {o.allModules}
      </Link>
      {sw.node}
    </div>
  );
}
