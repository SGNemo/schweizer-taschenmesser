import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useModuleStates } from '@/core/modules/activation';
import { availableManifests, pcOnlyManifests, useCatalogManifests } from '@/core/modules/available';
import { libraryBadges, markLibrarySeen } from '@/core/modules/librarySeen';
import { normalize } from '@/core/text/normalize';
import { hasStartData } from '@/core/dataapi/onboarding';
import { StartDataButton } from '@/core/importer/StartDataButton';
import { AREAS, type AreaId, type ModuleManifest } from '@/core/modules/types';
import { SetupLink } from '@/layout/setup/SetupLink';
import { t } from '@/strings';
import { tComfort } from '@/strings.comfort';
import { tLibraryV3 } from '@/strings.libraryV3';
import {
  Badge,
  Button,
  LibraryCard,
  SelectField,
  Segmented,
  Switch,
  TextField,
  Toolbar,
  useHashTarget,
} from '@/ui';
import { useUiStore } from '@/stores/ui';
import { SettingsTitle } from './settings/components/SettingsTitle';
import { useModuleSwitch } from './library/useModuleSwitch';
import { WidgetMiniature } from './library/WidgetMiniature';
import library from './library/Library.module.css';
import styles from './Page.module.css';

type Filter = 'all' | 'active' | 'off' | 'news';
type AreaFilter = AreaId | 'other' | 'all';

interface LibraryGroup {
  id: string;
  area: AreaId | undefined;
  label: string;
  manifests: ModuleManifest[];
}

/** What a search matches: name, description and the settings words of the module. */
const haystack = (m: ModuleManifest) =>
  normalize([m.name, m.description, ...(m.settings.keywords ?? [])].join(' '));

/** The available modules grouped by navigation area (same order and names as the sidebar); modules without an area come last. */
function libraryGroups(catalog: readonly ModuleManifest[]): LibraryGroup[] {
  const groups: LibraryGroup[] = AREAS.map((id) => ({
    id,
    area: id,
    label: t.nav.areas[id],
    manifests: catalog.filter((m) => m.area === id),
  }));
  groups.push({
    id: 'other',
    area: undefined,
    label: t.library.other,
    manifests: catalog.filter((m) => !m.area),
  });
  return groups.filter((g) => g.manifests.length > 0);
}

export function ModuleLibrary() {
  const states = useModuleStates();
  // Preview modules only with "In Arbeit anzeigen" or when already on (core/modules/available.ts).
  const catalog = useCatalogManifests(states);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('all');
  const sw = useModuleSwitch();
  // Cards the person just switched: they stay in the list until a filter or the search changes, so the card
  // (and the keyboard focus on its switch) does not vanish mid-action under the "Aktiv" / "Aus" filter.
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const release = () => setHeld(new Set());
  const text = tComfort.get().library;
  const v3 = tLibraryV3.use();
  // The marks shown now; the library counts as looked at when it is left.
  const badges = useMemo(() => libraryBadges(availableManifests()), []);
  useEffect(() => () => markLibrarySeen(availableManifests()), []);
  // `/library#module-<id>` (from the palette or a link) scrolls to that card and marks it.
  useHashTarget(states !== undefined);

  const isOn = (m: ModuleManifest) => states?.[m.id] ?? false;
  const activeCount = catalog.filter(isOn).length;
  const newsCount = catalog.filter((m) => badges[m.id]).length;
  // A preview module that was just switched off leaves the catalogue; its card stays until a filter changes.
  const pool = [
    ...catalog,
    ...availableManifests().filter((m) => held.has(m.id) && !catalog.includes(m)),
  ];

  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  const shown = pool.filter((m) => {
    const text = haystack(m);
    if (!tokens.every((tok) => text.includes(tok))) return false;
    if (held.has(m.id)) return true;
    if (filter === 'active' && !isOn(m)) return false;
    if (filter === 'off' && isOn(m)) return false;
    if (filter === 'news' && !badges[m.id]) return false;
    return true;
  });
  const allGroups = libraryGroups(pool);
  // An area that no longer exists in the list (its only module left the catalogue) counts as "all".
  const area = allGroups.some((g) => g.id === areaFilter) ? areaFilter : 'all';
  // Modules of the desktop app this platform has not got (M13): listed as „Nur am PC“ under „Alle“, never counted.
  const showPreview = useUiStore((s) => s.showPreview);
  const pcOnly = useMemo(() => pcOnlyManifests({ showPreview }), [showPreview]);
  const pcShown =
    filter === 'all' ? pcOnly.filter((m) => tokens.every((tok) => haystack(m).includes(tok))) : [];
  const isPcOnly = (m: ModuleManifest) => pcOnly.includes(m);
  const groups = libraryGroups([...shown, ...pcShown]).filter(
    (g) => area === 'all' || g.id === area,
  );

  return (
    <>
      <SettingsTitle
        hue="slate"
        area="system"
        icon="grid"
        eyebrow={v3.eyebrow}
        title={t.library.title}
        description={t.library.intro}
        testId="library-head"
      />
      {/* The context line under the head: the counts, and the way into the setup at its end (a button does not fit
          the head's one line, U41). */}
      <div className={library.contextRow}>
        <ul className={library.figures} aria-label={v3.figures.label} data-testid="library-figures">
          <li>
            <strong>{activeCount}</strong> {v3.figures.active}
          </li>
          <li>
            <strong>{catalog.length}</strong> {v3.figures.available}
          </li>
          {newsCount > 0 ? (
            <li>
              <strong>{newsCount}</strong> {v3.figures.news}
            </li>
          ) : null}
        </ul>
        <SetupLink />
      </div>
      <Toolbar>
        <div role="search" className={library.toolbarSearch}>
          <TextField
            label={text.search}
            labelHidden
            type="search"
            placeholder={text.searchPlaceholder}
            value={query}
            autoComplete="off"
            onChange={(e) => {
              release();
              setQuery(e.target.value);
            }}
          />
        </div>
        <div className={library.filterSeg}>
          <Segmented
            label={v3.filter.label}
            value={filter}
            onChange={(f) => {
              release();
              setFilter(f);
            }}
            options={[
              { value: 'all', label: v3.filter.all },
              { value: 'active', label: v3.filter.active },
              { value: 'off', label: v3.filter.off },
              ...(newsCount > 0 ? [{ value: 'news' as const, label: v3.filter.news }] : []),
            ]}
          />
        </div>
        <SelectField
          label={v3.filter.areaLabel}
          labelHidden
          value={area}
          onChange={(e) => {
            release();
            setAreaFilter(e.target.value as AreaFilter);
          }}
        >
          <option value="all">{v3.filter.allAreas}</option>
          {allGroups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </SelectField>
      </Toolbar>
      <div className={library.empty} data-shown={groups.length === 0}>
        <div role="status">
          {groups.length === 0 ? (
            <p className={styles.lead}>{query.trim() ? text.noResults : v3.filter.none}</p>
          ) : null}
        </div>
        {groups.length === 0 && (query.trim() || filter !== 'all' || area !== 'all') ? (
          <Button
            onClick={() => {
              release();
              setQuery('');
              setFilter('all');
              setAreaFilter('all');
            }}
          >
            {v3.filter.reset}
          </Button>
        ) : null}
      </div>
      {groups.map((g) => {
        const total = allGroups.find((x) => x.id === g.id)?.manifests ?? [];
        return (
          <section
            key={g.id}
            className={library.groupPlain}
            data-area={g.area}
            aria-labelledby={`lib-${g.id}`}
          >
            <h2 id={`lib-${g.id}`} className={library.groupHead}>
              {g.label}
              {total.length > 0 ? (
                <span className={library.groupCount}>
                  {v3.section(total.filter(isOn).length, total.length)}
                </span>
              ) : null}
            </h2>
            <ul className={library.cards}>
              {g.manifests.map((m) => {
                if (isPcOnly(m)) {
                  return (
                    <LibraryCard
                      key={m.id}
                      id={`module-${m.id}`}
                      // Not `module-…`: that test id names a card with its switch, this one has none.
                      testId={`pc-only-${m.id}`}
                      icon={m.icon}
                      name={m.name}
                      description={m.description}
                      hue={m.identity.hue}
                      plainHead
                      preview={
                        <WidgetMiniature
                          variant={m.identity.widget}
                          signature={m.identity.signature}
                        />
                      }
                      badges={<Badge>{t.library.pcOnly}</Badge>}
                    >
                      <span className={library.pcOnly}>{t.library.pcOnlyHint}</span>
                    </LibraryCard>
                  );
                }
                const enabled = isOn(m);
                return (
                  <LibraryCard
                    key={m.id}
                    id={`module-${m.id}`}
                    testId={`module-${m.id}`}
                    icon={m.icon}
                    name={m.name}
                    description={m.description}
                    hue={m.identity.hue}
                    plainHead
                    preview={
                      <WidgetMiniature
                        variant={m.identity.widget}
                        signature={m.identity.signature}
                      />
                    }
                    badges={
                      <>
                        {enabled ? <Badge>{t.library.active}</Badge> : null}
                        {badges[m.id] ? (
                          <Badge>
                            {badges[m.id] === 'new' ? text.badgeNew : text.badgeUpdated}
                          </Badge>
                        ) : null}
                        {m.devOnly ? <Badge>{t.library.devOnly}</Badge> : null}
                        {m.maturity === 'preview' ? (
                          <Badge>{t.settings.maturity.badge}</Badge>
                        ) : null}
                      </>
                    }
                  >
                    <Link
                      to={`/library/${m.id}`}
                      className={library.details}
                      aria-label={v3.detailsOf(m.name)}
                    >
                      {v3.details}
                    </Link>
                    {enabled && hasStartData(m) ? (
                      <span className={library.startData}>
                        <StartDataButton moduleId={m.id} setupLink={false} />
                      </span>
                    ) : null}
                    {/* U32: the switch always has its own row under "Details" (and "Importieren"), so every
                        card's foot has the same two rows. */}
                    <span className={library.switchRow}>
                      <Switch
                        tone="neutral"
                        label={text.toggle(m.name)}
                        checked={enabled}
                        disabled={!states}
                        onChange={(on) => {
                          setHeld((h) => new Set(h).add(m.id));
                          sw.set(m, on);
                        }}
                      />
                    </span>
                  </LibraryCard>
                );
              })}
            </ul>
          </section>
        );
      })}
      {sw.node}
    </>
  );
}
