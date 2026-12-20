import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useModuleStates } from '@/core/modules/activation';
import { availableManifests, pcOnlyManifests, useCatalogManifests } from '@/core/modules/available';
import { libraryBadges, markLibrarySeen } from '@/core/modules/librarySeen';
import { normalize } from '@/core/text/normalize';
import { hasStartData } from '@/core/dataapi/onboarding';
import { StartDataButton } from '@/core/importer/StartDataButton';
import type { AreaId, ModuleManifest } from '@/core/modules/types';
import { SetupLink } from '@/layout/setup/SetupLink';
import { t } from '@/strings';
import { tComfort } from '@/strings.comfort';
import { tLibraryV3 } from '@/strings.libraryV3';
import {
  Badge,
  Button,
  ListSurface,
  SelectField,
  Segmented,
  TextField,
  Toolbar,
  useHashTarget,
} from '@/ui';
import { useUiStore } from '@/stores/ui';
import { SettingsTitle } from './settings/components/SettingsTitle';
import { LibraryRow } from './library/LibraryRow';
import { libraryGroups } from './library/libraryGroups';
import { useModuleSwitch } from './library/useModuleSwitch';
import library from './library/Library.module.css';
import tools from './tools/ToolLibrary.module.css';
import styles from './Page.module.css';

type Filter = 'all' | 'active' | 'off' | 'news';
type AreaFilter = AreaId | 'other' | 'all';

/** What a search matches: name, description and the settings words of the module. */
const haystack = (m: ModuleManifest) =>
  normalize([m.name, m.description, ...(m.settings.keywords ?? [])].join(' '));

export function ModuleLibrary() {
  const states = useModuleStates();
  // Preview modules only with "In Arbeit anzeigen" or when already on (core/modules/available.ts).
  const catalog = useCatalogManifests(states);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('all');
  const sw = useModuleSwitch();
  // Rows the person just switched: they stay in the list until a filter or the search changes, so the row
  // (and the keyboard focus on its switch) does not vanish mid-action under the "Aktiv" / "Aus" filter.
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const release = () => setHeld(new Set());
  const text = tComfort.get().library;
  const v3 = tLibraryV3.use();
  // The marks shown now; the library counts as looked at when it is left.
  const badges = useMemo(() => libraryBadges(availableManifests()), []);
  useEffect(() => () => markLibrarySeen(availableManifests()), []);
  // `/library#module-<id>` (from the palette or a link) scrolls to that row and marks it.
  useHashTarget(states !== undefined);

  const isOn = (m: ModuleManifest) => states?.[m.id] ?? false;
  const activeCount = catalog.filter(isOn).length;
  const newsCount = catalog.filter((m) => badges[m.id]).length;
  // A preview module that was just switched off leaves the catalogue; its row stays until a filter changes.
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
            <strong>{activeCount}</strong> {v3.figures.ofTotal(catalog.length)}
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
      {/* Per area a heading and one surface of rows: the same group and row as Einstellungen → Module and /tools. */}
      <div className={library.groups}>
        {groups.map((g) => {
          const total = allGroups.find((x) => x.id === g.id)?.manifests ?? [];
          return (
            <section
              key={g.id}
              className={tools.group}
              data-area={g.area}
              aria-labelledby={`lib-${g.id}`}
            >
              <h2 id={`lib-${g.id}`} className={tools.groupHead}>
                {g.label}
                {total.length > 0 ? (
                  <span className={tools.groupCount}>
                    {v3.section(total.filter(isOn).length, total.length)}
                  </span>
                ) : null}
              </h2>
              <ListSurface>
                {g.manifests.map((m) => {
                  if (isPcOnly(m)) {
                    return (
                      <li
                        key={m.id}
                        id={`module-${m.id}`}
                        // Not `module-…`: that test id names a row with its switch, this one has none.
                        data-testid={`pc-only-${m.id}`}
                        data-hue={m.identity.hue}
                        className={tools.item}
                      >
                        <LibraryRow
                          hue={m.identity.hue}
                          icon={m.icon}
                          name={m.name}
                          description={m.description}
                          plate="lg"
                          clamp
                          note={t.library.pcOnlyHint}
                          badges={<Badge>{t.library.pcOnly}</Badge>}
                        />
                      </li>
                    );
                  }
                  const enabled = isOn(m);
                  return (
                    <li
                      key={m.id}
                      id={`module-${m.id}`}
                      data-testid={`module-${m.id}`}
                      data-hue={m.identity.hue}
                      className={tools.item}
                    >
                      <LibraryRow
                        hue={m.identity.hue}
                        icon={m.icon}
                        name={m.name}
                        description={m.description}
                        plate="lg"
                        clamp
                        badges={
                          <>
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
                        on={enabled}
                        switchLabel={m.name}
                        switchTone="neutral"
                        disabled={!states}
                        onToggle={(on) => {
                          setHeld((h) => new Set(h).add(m.id));
                          sw.set(m, on);
                        }}
                        // "Details" also for a module that is off: reading about it first is the library's point.
                        link={
                          <Link
                            to={`/library/${m.id}`}
                            className={library.details}
                            aria-label={v3.detailsOf(m.name)}
                          >
                            {v3.details}
                          </Link>
                        }
                        action={
                          hasStartData(m) ? (
                            <StartDataButton moduleId={m.id} setupLink={false} />
                          ) : undefined
                        }
                      />
                    </li>
                  );
                })}
              </ListSurface>
            </section>
          );
        })}
      </div>
      {sw.node}
    </>
  );
}
