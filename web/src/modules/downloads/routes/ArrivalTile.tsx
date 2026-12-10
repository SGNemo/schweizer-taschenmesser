import { useNavigate } from 'react-router';
import { dateTimeFormat } from '@/core/i18n/format';
import type { ArrivalGroup } from '@/core/modules/arrivals';
import type { Arrival } from '@/core/modules/types';
import { Button, Icon, IconButton, type MetaChip } from '@/ui';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { tDownloads } from '@/strings.downloads';
import type { FileDetailContent } from '../components/FileDetail';
import { FileTile, type TileTone } from '../components/FileTile';
import { extensionOf, kindOf } from '../components/fileKind';
import { formatBytes, percent } from '../lib/format';
import { fileToVault, refusalWords } from '../lib/toVault';

/** An arrival's tone is its state: the tile reads the same as a download's. */
export const ARRIVAL_TONE: Record<Arrival['state'], TileTone> = {
  run: 'run',
  wait: 'wait',
  done: 'done',
  problem: 'problem',
};

function stateWords(item: Arrival): string {
  const word = item.asks ? tDownloads.arrival.state.asks : tDownloads.arrival.state[item.state];
  if (item.state !== 'run' || item.size <= 0) return word;
  return tDownloads.tile.share(word, t.ui.rowPieces.percent(percent(item.done, item.size)));
}

function whenOf(item: Arrival): string {
  return dateTimeFormat({ dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.at));
}

/** The source's actions by its own handle; a refusal (the shell's check, a moved file) is said, not swallowed. */
function act(run: () => Promise<void>) {
  void run().catch(() => useUiStore.getState().toast(tDownloads.arrival.failed));
}

/**
 * A file another module received (L1 „Eingang“, the exchange today): the device as the source line, the size as the
 * one fact, its next steps as icons. Accepting a large file and everything else stay on the source's own page.
 */
export function ArrivalTile({
  group,
  item,
  current,
  onOpen,
}: {
  group: ArrivalGroup;
  item: Arrival;
  current: boolean;
  onOpen: () => void;
}) {
  const navigate = useNavigate();
  const { source } = group;
  const facts: MetaChip[] =
    item.state === 'done'
      ? [{ icon: 'file', label: formatBytes(item.size) }]
      : [
          {
            icon: 'download',
            label: tDownloads.row.progress(formatBytes(item.done), formatBytes(item.size)),
          },
        ];
  return (
    <FileTile
      source={{ icon: 'smartphone', label: item.from ?? tDownloads.arrival.someDevice }}
      name={item.name}
      kind={kindOf(item.name)}
      pct={item.size > 0 ? percent(item.done, item.size) : null}
      tone={ARRIVAL_TONE[item.state]}
      state={stateWords(item)}
      stateIcon={item.state === 'wait' ? 'clock' : undefined}
      facts={facts}
      current={current}
      onOpen={onOpen}
      testId="arrival-tile"
      actions={
        <>
          {item.state === 'problem' ? (
            // why it did not arrive and what helps (a full disk, a refused file) is said on the source's own page
            <Button
              aria-label={`${tDownloads.arrival.inExchange}: ${item.name}`}
              onClick={() => void navigate(source.page)}
            >
              {tDownloads.arrival.inExchange}
            </Button>
          ) : null}
          {item.asks ? (
            // accepting stays the user's act on the exchange page (docs/rules/device-exchange.md)
            <Button
              aria-label={`${tDownloads.arrival.accept}: ${item.name}`}
              onClick={() => void navigate(source.page)}
            >
              {tDownloads.arrival.accept}
            </Button>
          ) : null}
          {item.canOpen ? (
            <IconButton
              label={`${tDownloads.actions.open}: ${item.name}`}
              onClick={() => act(() => source.open(item.key))}
            >
              <Icon name="external" />
            </IconButton>
          ) : null}
          {item.state === 'done' ? (
            <IconButton
              label={`${tDownloads.actions.reveal}: ${item.name}`}
              onClick={() => act(() => source.reveal(item.key))}
            >
              <Icon name="folder" />
            </IconButton>
          ) : null}
        </>
      }
      menuLabel={tDownloads.actions.more}
      menu={[
        // L1b: a copy into the documents, only when the source can read it and it may go there
        ...(item.canFile && source.read
          ? [
              {
                id: 'toVault',
                label: tDownloads.toVault.action,
                onSelect: () => void toVault(group, item, (to) => void navigate(to)),
              },
            ]
          : []),
        {
          id: 'source-page',
          label: tDownloads.arrival.inExchange,
          onSelect: () => void navigate(source.page),
        },
      ]}
    />
  );
}

/** „Zu Unterlagen …“ for an arrival: the source reads the bytes by its own key. */
function toVault(group: ArrivalGroup, item: Arrival, navigate: (to: string) => void) {
  const read = group.source.read;
  if (!read) return;
  return fileToVault(item.name, () => read(item.key), navigate);
}

/** The detail of an arrival: kind, size, who sent it and when; never a path (the source keeps it). */
export function arrivalDetail(
  group: ArrivalGroup,
  item: Arrival,
  toPage: () => void,
  navigate: (to: string) => void,
): FileDetailContent {
  const { source } = group;
  const kind = kindOf(item.name);
  const ext = extensionOf(item.name);
  const kindWords = ext
    ? tDownloads.detail.eyebrow(tDownloads.kinds[kind], ext)
    : tDownloads.kinds[kind];
  return {
    eyebrow: tDownloads.arrival.eyebrow(kindWords),
    title: item.name,
    figure: formatBytes(item.size),
    facts: [
      { label: tDownloads.detail.state, value: stateWords(item) },
      { label: tDownloads.arrival.from, value: item.from ?? tDownloads.arrival.someDevice },
      ...(item.state === 'done' ? [{ label: tDownloads.arrival.at, value: whenOf(item) }] : []),
      // L1b: a done file that may not go into the documents says why
      ...(item.state === 'done' && !item.canFile && refusalWords(item.name, item.size)
        ? [{ label: tDownloads.toVault.why, value: refusalWords(item.name, item.size) ?? '' }]
        : []),
    ],
    long: [],
    actions: (
      <>
        {item.canOpen ? (
          <Button onClick={() => act(() => source.open(item.key))}>
            <Icon name="external" size={18} />
            {tDownloads.actions.open}
          </Button>
        ) : null}
        {item.canFile && source.read ? (
          <Button onClick={() => void toVault(group, item, navigate)}>
            <Icon name="file" size={18} />
            {tDownloads.toVault.action}
          </Button>
        ) : null}
        {item.state === 'done' ? (
          <Button onClick={() => act(() => source.reveal(item.key))}>
            <Icon name="folder" size={18} />
            {tDownloads.actions.reveal}
          </Button>
        ) : null}
        {/* a waiting file says what the source page is for: accepting it there */}
        <Button variant={item.asks ? 'secondary' : 'ghost'} onClick={toPage}>
          {item.asks ? tDownloads.arrival.accept : tDownloads.arrival.inExchange}
        </Button>
      </>
    ),
  };
}
