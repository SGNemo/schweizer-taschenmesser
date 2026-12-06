import { NowStrip } from '@/core/modules/NowStrip';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { bus } from '@/core/events';
import { useModuleStates } from '@/core/modules/activation';
import { offerEnableModule } from '@/core/modules/offerEnable';
import { whenServicesSettled } from '@/core/modules/servicesReady';
import { useSettings } from '@/core/settings/settings';
import { today } from '@/core/time/dates';
import { changeWithUndo } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { SignatureMark } from '@/ui/identity';
import { t } from '@/strings';
import {
  Badge,
  Button,
  EmptyState,
  Icon,
  IconButton,
  ItemList,
  ItemRow,
  PageAction,
  PageHeader,
  Tabs,
  useAdvancedMenuItem,
  useOpenParam,
} from '@/ui';
import { usePageWidthAtLeast } from '@/ui/pageWidth';
import { ItemEditor, type ItemTarget } from '../components/ItemEditor';
import {
  applyFilter,
  crossedMinimum,
  expiryState,
  expiryText,
  findByEan,
  needsRestock,
  sortItems,
  type Filter,
} from '../logic';
import { ScanDialog } from '../components/ScanDialog';
import { LowBadge, RestockButton } from '../components/OnList';
import { PantryHead, type ShelfCounts } from '../components/PantryHead';
import { itemRepo } from '../repo';
import { PLACES } from '../schema';
import { settings as moduleSettings, settingsSchema } from '../settings';
import styles from '@/pages/Page.module.css';
import lamp from './PantryPage.module.css';
import { tPantry } from '@/strings.pantry';

export default function PantryPage() {
  const items = useLiveQuery(() => itemRepo.active().toArray(), []);
  const [prefs] = useSettings('module.pantry', settingsSchema, moduleSettings.defaults as never);
  const soonDays = (prefs as { soonDays?: number } | undefined)?.soonDays ?? 3;
  const autoRestock = (prefs as { autoRestock?: boolean } | undefined)?.autoRestock ?? true;
  const [scanning, setScanning] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [target, setTarget] = useState<ItemTarget>(null);
  useOpenParam((id) => itemRepo.get(id), setTarget);
  const [params, setParams] = useSearchParams();
  const toast = useUiStore((s) => s.toast);
  const moduleStates = useModuleStates();
  const day = today();

  const openTarget = target ?? (params.get('new') ? { draft: true as const } : null);
  const close = () => {
    setTarget(null);
    if (params.get('new')) setParams({}, { replace: true });
  };

  /** Sends names to the shopping list and confirms once the list has stored them. */
  const requestRestock = (asked: { id: string; name: string }[]) => {
    const names = asked.map((i) => i.name);
    const send = async () => {
      // `ref`: the list entry links back to this entry („Auf der Einkaufsliste“).
      for (const i of asked)
        await bus.emit('shopping.requested', { name: i.name, ref: { module: 'pantry', id: i.id } });
      void toast(
        names.length === 1 ? tPantry.restocked(names[0]!) : tPantry.restockedMany(names.length),
      );
    };
    // Without the lists module nobody listens: say so and offer to switch it on (then the entries
    // are sent right away) instead of pretending.
    if (moduleStates?.lists !== true) return offerEnableModule('lists', tPantry.shoppingOff, send);
    // Confirm only after the shopping list has stored the items: wait for the services (the app
    // renders before they run), then for the handlers.
    void whenServicesSettled().then(send);
  };
  const low = (items ?? []).filter(needsRestock);

  /** One piece used: when that takes the stock down to its minimum the item goes on the shopping list by itself. */
  const consume = (i: NonNullable<typeof items>[number]) => {
    const next = Math.max(0, i.count - 1);
    void changeWithUndo(() => itemRepo.update(i.id, { count: next }));
    if (autoRestock && moduleStates?.lists === true && crossedMinimum(i, next))
      void whenServicesSettled()
        .then(() =>
          bus.emit('shopping.requested', { name: i.name, ref: { module: 'pantry', id: i.id } }),
        )
        .then(() => toast(tPantry.autoRestocked(i.name)));
  };

  /** A scanned number: the item that has it gets one more, an unknown number starts a new item with it. */
  const onCode = (code: string) => {
    setScanning(false);
    const known = findByEan(items ?? [], code);
    if (known) {
      void changeWithUndo(
        () => itemRepo.update(known.id, { count: Math.min(9999, known.count + 1) }),
        tPantry.scan.added(known.name),
      );
    } else setTarget({ draft: true, ean: code });
  };

  const counts = useMemo(() => {
    const out = Object.fromEntries(
      PLACES.map((p) => [p, { items: 0, expired: 0, soon: 0, low: 0 }]),
    ) as ShelfCounts;
    for (const i of items ?? []) {
      const c = out[i.place];
      c.items += 1;
      const state = expiryState(i, day, soonDays);
      if (state === 'expired') c.expired += 1;
      else if (state === 'soon') c.soon += 1;
      if (needsRestock(i)) c.low += 1;
    }
    return out;
  }, [items, day, soonDays]);

  const shown = useMemo(
    () => sortItems(applyFilter(items ?? [], filter, day, soonDays), day, soonDays),
    [items, filter, day, soonDays],
  );

  const narrow = usePageWidthAtLeast(48) === false;
  const expiryLine = (i: NonNullable<typeof items>[number]) =>
    expiryText(i, day, soonDays, { weekday: !narrow });
  const advancedItem = useAdvancedMenuItem('pantry');
  const none = !!items && items.length === 0;

  return (
    <>
      <PageHeader
        title={tPantry.title}
        // The page starts with a shelf heading: on the phone the "⋯" menu lies beside it.
        besideContent={shown.length > 0}
        views={
          <Tabs
            label={tPantry.filter}
            value={filter}
            options={[
              { value: 'all' as const, label: tPantry.filters.all },
              { value: 'expiring' as const, label: tPantry.filters.expiring },
              { value: 'restock' as const, label: tPantry.filters.restock },
            ]}
            onChange={setFilter}
          />
        }
      >
        {/* While the pantry is empty, the empty state holds the one filled step. */}
        <PageAction
          short={t.pantry.meta.quickAdd}
          variant={none ? 'secondary' : 'primary'}
          onClick={() => setTarget({ draft: true })}
        >
          <Icon name="plus" size={18} />
          {tPantry.add}
        </PageAction>
        {/* Scan, "restock all" and "Mehr Felder anzeigen" are occasional: they sit in the ⋯ menu. */}
        <StartDataMenu
          moduleId="pantry"
          items={[
            ...(low.length >= 2
              ? [
                  {
                    id: 'restock-all',
                    label: tPantry.restockAll(low.length),
                    onSelect: () => requestRestock(low),
                  },
                ]
              : []),
            { id: 'scan', label: tPantry.scan.open, onSelect: () => setScanning(true) },
            advancedItem,
          ]}
        />
      </PageHeader>
      <PantryHead counts={counts} />
      {/* When it shows, it is the page's first row: on the phone it ends before the "⋯" menu beside it. */}
      <div className={lamp.first}>
        <NowStrip modules={['pantry']} />
      </div>
      {none ? (
        <EmptyState
          title={tPantry.empty}
          testId="pantry-empty"
          motif={<SignatureMark id="shelf" size={64} />}
        >
          <Button variant="primary" onClick={() => setTarget({ draft: true })}>
            {tPantry.addFirst}
          </Button>
        </EmptyState>
      ) : null}
      {items && items.length > 0 && shown.length === 0 ? (
        <p className={styles.lead}>{tPantry.noMatch}</p>
      ) : null}
      {PLACES.map((place) => {
        const group = shown.filter((i) => i.place === place);
        if (group.length === 0) return null;
        return (
          <section
            key={place}
            id={`pantry-place-${place}`}
            aria-label={tPantry.places[place]}
            className={styles.section}
          >
            <h2>{tPantry.places[place]}</h2>
            <ItemList label={tPantry.places[place]} layout="grid">
              {group.map((i) => {
                const state = expiryState(i, day, soonDays);
                const text = expiryLine(i);
                const restockable = needsRestock(i);
                return (
                  <ItemRow
                    key={i.id}
                    className={lamp.label}
                    signatureBlock="pantry-label"
                    title={i.name}
                    meta={
                      <span className={lamp.meta}>
                        {/* The lamp stays with the words it stands for (never alone on a line). */}
                        {state !== 'none' && text ? (
                          <span className={lamp.state}>
                            <span className={lamp.dot} data-state={state} aria-hidden="true" />
                            {state === 'ok' ? (
                              text
                            ) : (
                              <Badge tone={state === 'expired' ? 'danger' : 'warning'}>
                                {text}
                              </Badge>
                            )}
                          </span>
                        ) : null}
                        {restockable ? <LowBadge id={i.id} /> : null}
                      </span>
                    }
                    onOpen={() => setTarget(i)}
                    onSwipeRight={restockable ? () => requestRestock([i]) : undefined}
                    swipeRightLabel={tPantry.restock}
                    end={
                      <span className={lamp.endCol}>
                        <span className={lamp.controls}>
                          {/* Fixed slot: every tile's end column has the same width, cart or not. */}
                          {restockable ? (
                            <RestockButton
                              id={i.id}
                              name={i.name}
                              onRestock={() => requestRestock([i])}
                            />
                          ) : (
                            <span className={lamp.slot} aria-hidden="true" />
                          )}
                          <span className={lamp.stepper} role="group" aria-label={tPantry.amount}>
                            <IconButton label={tPantry.minus(i.name)} onClick={() => consume(i)}>
                              <Icon name="minus" size={16} />
                            </IconButton>
                            {/* The amount sits between − and + (mono); a unit stays with it. */}
                            <span className={lamp.count}>
                              {i.unit ? `${i.count} ${i.unit}` : i.count}
                            </span>
                            <IconButton
                              label={tPantry.plus(i.name)}
                              onClick={() =>
                                void changeWithUndo(() =>
                                  itemRepo.update(i.id, { count: Math.min(9999, i.count + 1) }),
                                )
                              }
                            >
                              <Icon name="plus" size={16} />
                            </IconButton>
                          </span>
                        </span>
                      </span>
                    }
                  />
                );
              })}
            </ItemList>
          </section>
        );
      })}
      <ScanDialog open={scanning} onClose={() => setScanning(false)} onCode={onCode} />
      <ItemEditor target={openTarget} onClose={close} />
    </>
  );
}
