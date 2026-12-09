import { useMemo, useState, type ReactNode } from 'react';
import { dateTimeFormat } from '@/core/i18n/format';
import type { ExchangeDevice, ExchangeService } from '@/core/platform/types';
import { Button, Icon, LeadPlate, type IconName } from '@/ui';
import { useUiStore } from '@/stores/ui';
import { refreshPc } from '../services';
import styles from '../exchange.module.css';
import { tExchange } from '@/strings.exchange';

/**
 * X1 (CONCEPT ui-ideas-2026-12): the first run as three pictured steps, the four kinds of what can travel, and the
 * device stage with its drop zone. Nothing here grants anything: a step counts as done only by what the shell reports
 * (paired devices, `enabled`, a device's `on`), and every widening still goes through `ex.setEnabled` /
 * `ex.setDevice`, which the shell confirms in its own native dialog.
 */

/** How the two devices are joined, drawn between them. */
export type Bond = 'none' | 'paired' | 'open' | 'away' | 'paused';

const BOND_ICON: Record<Bond, IconName> = {
  none: 'qr',
  paired: 'lock',
  open: 'swap',
  away: 'swap',
  paused: 'pause',
};

/**
 * The phone and the PC with the state of their bond in between (P2: the picture is the state). Hidden from screen
 * readers: the same state stands beside it in words; gone with „Bilder: Aufgeräumt“.
 */
export function PairPicture({
  bond,
  side,
  phoneName,
}: {
  bond: Bond;
  side: 'pc' | 'phone';
  phoneName?: string;
}) {
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const phone = side === 'pc' ? phoneName || tExchange.peer.phone : tExchange.stage.thisPhone;
  const pc = side === 'pc' ? tExchange.stage.thisPc : tExchange.peer.pc;
  // „Bilder: Aufgeräumt“: the picture goes, the state stays in words beside it
  if (tidy) return null;
  return (
    <div className={styles.pair} data-bond={bond} aria-hidden="true">
      <span className={styles.pairEnd}>
        <span className={styles.pairPlate}>
          <Icon name="smartphone" size={32} />
        </span>
        <span className={styles.pairName}>{phone}</span>
      </span>
      <span className={styles.pairBond}>
        <span className={styles.pairLine} />
        <span className={styles.pairKnot}>
          <Icon name={BOND_ICON[bond]} size={18} />
        </span>
        <span className={styles.pairLine} />
      </span>
      <span className={styles.pairEnd}>
        <span className={styles.pairPlate}>
          <Icon name="monitor" size={32} />
        </span>
        <span className={styles.pairName}>{pc}</span>
      </span>
    </div>
  );
}

type StepState = 'done' | 'now' | 'next';

const STEP_ICON: Record<1 | 2 | 3, IconName> = { 1: 'qr', 2: 'lock', 3: 'swap' };

/**
 * The first run: pair the phone → allow at the PC → share. `current` comes from the shell's state; the current step
 * holds its one action (`children`). Under the steps, the four kinds of what can travel.
 */
export function FirstRun({
  side,
  current,
  phoneName,
  hubOff = false,
  children,
}: {
  side: 'pc' | 'phone';
  current: 1 | 2;
  phoneName?: string;
  /** PC: the home-network hub is off, so pairing cannot start yet. */
  hubOff?: boolean;
  children: ReactNode;
}) {
  const f = tExchange.firstRun;
  const steps: { n: 1 | 2 | 3; title: string; line: string }[] = [
    {
      n: 1,
      title: f.pair.title,
      line: hubOff ? f.pair.hubOff : side === 'pc' ? f.pair.pc : f.pair.phone,
    },
    { n: 2, title: f.allow.title, line: side === 'pc' ? f.allow.pc : f.allow.phone },
    { n: 3, title: f.share.title, line: f.share.line },
  ];
  const stateOf = (n: number): StepState => (n < current ? 'done' : n === current ? 'now' : 'next');
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  return (
    <section
      className={styles.firstRun}
      aria-labelledby="exchange-setup"
      data-tidy={tidy ? '' : undefined}
    >
      <h2 id="exchange-setup" className={styles.firstRunTitle}>
        {side === 'pc' && current === 2 ? tExchange.pc.setupTitle : f.title}
      </h2>
      <PairPicture bond={current === 1 ? 'none' : 'paired'} side={side} phoneName={phoneName} />
      <ol className={styles.steps}>
        {steps.map((s) => {
          const state = stateOf(s.n);
          return (
            <li key={s.n} className={styles.step} data-state={state}>
              <span className={styles.stepHead}>
                <span className={styles.stepPlate}>
                  <Icon name={state === 'done' ? 'check' : STEP_ICON[s.n]} size={24} />
                </span>
                <span className={styles.stepNo}>{f.stepOf(s.n)}</span>
                <span className={styles.stepState}>{f.state[state]}</span>
              </span>
              <h3 className={styles.stepTitle}>{s.title}</h3>
              <p className={styles.stepLine}>{s.line}</p>
              {state === 'now' ? <div className={styles.stepAct}>{children}</div> : null}
            </li>
          );
        })}
      </ol>
      <KindTiles />
    </section>
  );
}

const KINDS: { key: 'text' | 'link' | 'file' | 'photo'; icon: IconName }[] = [
  { key: 'text', icon: 'note' },
  { key: 'link', icon: 'link' },
  { key: 'file', icon: 'file' },
  { key: 'photo', icon: 'image' },
];

/** What can travel, as four tiles (P8: explained by a picture, not a paragraph). */
export function KindTiles() {
  const k = tExchange.kinds;
  return (
    <div className={styles.kinds}>
      <h3 className={styles.kindsTitle}>{k.title}</h3>
      <ul className={styles.kindList}>
        {KINDS.map(({ key, icon }) => (
          <li key={key} className={styles.kind}>
            <LeadPlate icon={icon} />
            <span className={styles.kindText}>
              <span className={styles.kindName}>{k[key].name}</span>
              <span className={styles.kindLine}>{k[key].line}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Why widening failed, as a calm line. */
export function widenProblem(e: unknown): string {
  const code = e instanceof Error ? e.message : '';
  return code === 'cancelled'
    ? tExchange.pc.cancelled
    : code === 'busy-controlled'
      ? tExchange.pc.busyControlled
      : tExchange.pc.failed;
}

/** The short state word of a device at the PC. */
export function wordOf(d: ExchangeDevice): keyof typeof tExchange.stage.word {
  return !d.on ? 'off' : d.paused ? 'paused' : d.connected ? 'connected' : 'away';
}

/**
 * One paired device at the PC as a tile: plate, name, state word, last seen, and the one thing to do with it.
 * Switching on and resuming widen what it may do, so the shell asks in a native dialog; pausing never asks. With more
 * than one granted device the name picks the conversation (`onChoose`).
 */
export function DeviceTile({
  ex,
  device,
  chosen,
  onChoose,
  bare = false,
}: {
  ex: ExchangeService;
  device: ExchangeDevice;
  chosen: boolean;
  onChoose?: () => void;
  /** The only device: the picture above already shows it, so no plate and the name for screen readers only. */
  bare?: boolean;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fmt = useMemo(() => dateTimeFormat({ day: 'numeric', month: 'short' }), []);
  const name = device.name || tExchange.peer.phone;
  const word = wordOf(device);
  const long = !device.on ? tExchange.pc.deviceOff : device.paused ? tExchange.pc.paused : null;
  const seen =
    word === 'away' && device.lastSeen
      ? tExchange.pc.lastSeen(fmt.format(new Date(device.lastSeen * 1000)))
      : null;
  const [label, on, paused] = !device.on
    ? [tExchange.pc.enable, true, false]
    : device.paused
      ? [tExchange.pc.resume, true, false]
      : [tExchange.pc.pause, true, true];

  function act() {
    setBusy(true);
    setProblem(null);
    void ex
      .setDevice(device.id, on, paused)
      .then(() => refreshPc(ex))
      .catch((e: unknown) => setProblem(widenProblem(e)))
      .finally(() => setBusy(false));
  }

  return (
    <li
      className={styles.deviceTile}
      data-word={word}
      data-chosen={chosen ? '' : undefined}
      data-bare={bare ? '' : undefined}
      data-testid="exchange-device"
    >
      {bare ? null : <LeadPlate icon="smartphone" />}
      <span className={styles.deviceText}>
        {bare ? (
          <span className={styles.srOnly}>{name}</span>
        ) : onChoose ? (
          <button
            type="button"
            className={styles.deviceName}
            aria-pressed={chosen}
            aria-label={tExchange.stage.choose(name)}
            onClick={onChoose}
          >
            {name}
          </button>
        ) : (
          <span className={styles.deviceName}>{name}</span>
        )}
        <span className={styles.deviceWord}>
          <span className={styles.dot} aria-hidden="true" />
          {tExchange.stage.word[word]}
          {seen ? ` · ${seen}` : null}
        </span>
        {long ? <span className={styles.deviceLong}>{long}</span> : null}
        <span role="status" className={styles.deviceLong}>
          {problem}
        </span>
      </span>
      <Button variant="secondary" size="sm" disabled={busy} onClick={act}>
        {label}
      </Button>
    </li>
  );
}

/**
 * The PC's big drop target (P1): the whole conversation takes a drop, this zone shows where and opens the file
 * dialog on a click. While a drag is over the page it says „Loslassen zum Senden“.
 */
export function DropZone({ dragging, onPick }: { dragging: boolean; onPick: () => void }) {
  const d = tExchange.stage.drop;
  return (
    <button
      type="button"
      className={styles.dropZone}
      data-dragging={dragging ? '' : undefined}
      onClick={onPick}
      data-testid="exchange-drop-zone"
    >
      <span className={styles.dropPlate}>
        <Icon name="upload" size={28} />
      </span>
      <span className={styles.dropTitle}>{dragging ? d.release : d.title}</span>
      <span className={styles.dropLine}>{d.line}</span>
    </button>
  );
}
