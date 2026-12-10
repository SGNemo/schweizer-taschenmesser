import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { hasStartData } from '@/core/dataapi/onboarding';
import { StartDataButton } from '@/core/importer/StartDataButton';
import { useModuleStates } from '@/core/modules/activation';
import { availableManifests, useCatalogManifests } from '@/core/modules/available';
import { t } from '@/strings';
import { tComfort } from '@/strings.comfort';
import { tLibraryV3 } from '@/strings.libraryV3';
import { Badge, Card, EmptyState, Switch } from '@/ui';
import { STATUS_LOOK } from '../settings/categoryLook';
import { hasModulePage } from '../settings/hasModulePage';
import { SettingsTitle } from '../settings/components/SettingsTitle';
import { useModuleSwitch } from './useModuleSwitch';
import { WidgetMiniature } from './WidgetMiniature';
import styles from './LibraryDetail.module.css';

/**
 * `/library/<id>`: a mini version of the module (identity v3): its head in its own colours, the sketch of its
 * widget large, the facts that decide whether to switch it on, and the same switch as the card.
 */
export function LibraryDetail() {
  const { moduleId } = useParams();
  const states = useModuleStates();
  const sw = useModuleSwitch();
  const v3 = tLibraryV3.use();
  // The same set as the library (a preview module stays hidden while "In Arbeit anzeigen" is off, unless it is on).
  const catalog = useCatalogManifests(states);
  // After the person switched the module here, a preview module leaves the catalogue; the page stays (with its undo toast).
  const [switchedId, setSwitchedId] = useState<string>();
  const manifest = (switchedId === moduleId ? availableManifests() : catalog).find(
    (m) => m.id === moduleId,
  );
  if (!states) return null;

  if (!manifest) {
    return (
      <>
        <SettingsTitle
          {...STATUS_LOOK}
          icon="grid"
          eyebrow={v3.eyebrow}
          title={t.library.title}
          testId="library-detail-missing"
        />
        <EmptyState compact title={v3.detail.notFound}>
          <Link to="/library">{v3.detail.back}</Link>
        </EmptyState>
      </>
    );
  }

  const m = manifest;
  const enabled = states[m.id] ?? false;
  const d = v3.detail;
  const platforms = m.platforms?.length
    ? m.platforms.map((p) => d.platformNames[p]).join(', ')
    : d.allPlatforms;
  return (
    <div data-testid="library-detail" data-module={m.id}>
      {/* The way back takes the plate's place beside the title (U41: no back row above the head, so the head starts at
          the edge every page head starts at). The module's description is the page's first paragraph, whole. */}
      <SettingsTitle
        hue={m.identity.hue}
        area={m.area ?? 'system'}
        icon={m.icon}
        eyebrow={v3.eyebrow}
        title={m.name}
        description={m.description}
        wholeDescription
        back={{ to: '/library', label: d.back }}
        testId="library-detail-head"
      />
      <div className={styles.body}>
        <Card className={styles.preview} data-hue={m.identity.hue}>
          <WidgetMiniature variant={m.identity.widget} signature={m.identity.signature} size="lg" />
          <p className={styles.caption}>{d.widget}</p>
        </Card>
        <Card className={styles.facts}>
          <dl>
            <div>
              <dt>{d.area}</dt>
              <dd>{m.area ? t.nav.areas[m.area] : t.library.other}</dd>
            </div>
            <div>
              <dt>{d.status}</dt>
              <dd>
                <Badge>{enabled ? d.statusOn : d.statusOff}</Badge>
              </dd>
            </div>
            <div>
              <dt>{d.maturity}</dt>
              <dd>{m.maturity === 'preview' ? d.preview : d.stable}</dd>
            </div>
            <div>
              <dt>{d.platforms}</dt>
              <dd>{platforms}</dd>
            </div>
          </dl>
          <div className={styles.actions}>
            <Switch
              label={tComfort.get().library.toggle(m.name, enabled)}
              checked={enabled}
              onChange={(on) => {
                setSwitchedId(m.id);
                sw.set(m, on);
              }}
            />
            {enabled && hasStartData(m) ? (
              <StartDataButton moduleId={m.id} setupLink={false} />
            ) : null}
            {enabled && hasModulePage(m) ? (
              <Link to={`/settings/modules/${m.id}`} className={styles.link}>
                {d.settings}
              </Link>
            ) : null}
          </div>
        </Card>
      </div>
      {sw.node}
    </div>
  );
}
