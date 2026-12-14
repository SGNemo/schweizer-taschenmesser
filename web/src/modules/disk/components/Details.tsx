import { formatBytes } from '@/core/i18n/format';
import type { DenyReason, DiskNode, SteamGame } from '@/core/platform/disk';
import { now } from '@/core/time/now';
import { Button } from '@/ui';
import { formatCount, percent } from '../format';
import { AGE_VAR, ageDays, ageShares, oldBytes } from '../logic/age';
import { kindShares } from '../logic/tree';
import { formatDate } from './NodeList';
import { AgeSwatch, Swatch } from './Legend';
import styles from './Details.module.css';
import { tDisk } from '@/strings.disk';

interface Props {
  node: DiskNode;
  /** The folder currently shown (denominator of the share). */
  current: DiskNode;
  path: string;
  /** The scan trusts access times: show "Zuletzt geöffnet". */
  accessTracked?: boolean;
  /** Biggest entries of the current folder, offered while the folder itself is shown. */
  biggest: readonly DiskNode[];
  onOpen: (node: DiskNode) => void;
  onSelect: (node: DiskNode) => void;
  /** Set when the entry is a Steam game's install folder. */
  game?: SteamGame;
  /** Lists what has not been changed for a long time inside this folder. */
  onShowOld?: (node: DiskNode) => void;
  /** Actions on the entry; `undefined` hides them (scan root, aggregates). */
  actions?: {
    /** The block list's verdict: `undefined` while loading, `null` = may be deleted. */
    denied: DenyReason | null | undefined;
    inBasket: boolean;
    onReveal: () => void;
    onCopyPath: () => void;
    onBasket: () => void;
    onDelete: () => void;
  };
}

export function Details({
  node,
  current,
  path,
  accessTracked = false,
  biggest,
  onOpen,
  onSelect,
  game,
  onShowOld,
  actions,
}: Props) {
  const isDir = node.kind === 'dir';
  const kinds = kindShares(node);
  const ages = ageShares(node);
  const old = oldBytes(node);
  const showBiggest = node.id === current.id && biggest.length > 0;
  return (
    <section className={styles.details} aria-label={tDisk.details.title} data-testid="details">
      <h2 className={styles.title} aria-live="polite">
        {node.kind === 'small' ? tDisk.scan.smallFiles(node.files) : node.name || path}
      </h2>
      <p className={styles.type}>
        {node.kind === 'dir'
          ? tDisk.details.folder
          : node.kind === 'file'
            ? tDisk.details.file
            : tDisk.details.aggregate}
      </p>
      {node.kind !== 'small' ? (
        <>
          <h3 className={styles.label}>{tDisk.details.path}</h3>
          <p className={styles.path} data-testid="details-path">
            {path}
          </p>
        </>
      ) : null}
      <dl className={styles.grid}>
        <dt>{tDisk.details.used}</dt>
        <dd data-testid="details-size">{formatBytes(node.bytes)}</dd>
        <dt>{tDisk.details.fileSize}</dt>
        <dd>{formatBytes(node.logicalBytes)}</dd>
        <dt>{tDisk.details.shareOfFolder(current.id === 0 ? '' : current.name)}</dt>
        <dd>{tDisk.details.percent(percent(node.bytes, current.bytes))}</dd>
        <dt>{tDisk.details.files}</dt>
        <dd>{formatCount(node.files)}</dd>
        <dt>{isDir ? tDisk.details.modifiedFolder : tDisk.details.modified}</dt>
        <dd>
          {formatDate(node.modified)}
          {node.modified > 0 ? (
            <span className={styles.ago}> · {tDisk.age.ago(ageDays(node.modified, now()))}</span>
          ) : null}
        </dd>
        {accessTracked && node.accessed > 0 ? (
          <>
            <dt>{isDir ? tDisk.details.accessedFolder : tDisk.details.accessed}</dt>
            <dd data-testid="details-accessed">
              {formatDate(node.accessed)}
              <span className={styles.ago}> · {tDisk.age.ago(ageDays(node.accessed, now()))}</span>
            </dd>
          </>
        ) : null}
        {game ? (
          <>
            <dt>{tDisk.games.lastPlayed}</dt>
            <dd data-testid="details-played">
              {game.lastPlayed ? (
                <>
                  {formatDate(game.lastPlayed)}
                  <span className={styles.ago}>
                    {' '}
                    · {tDisk.age.ago(ageDays(game.lastPlayed, now()))}
                  </span>
                </>
              ) : (
                tDisk.games.unknown
              )}
            </dd>
          </>
        ) : null}
      </dl>
      {ages.length > 0 && node.kind !== 'file' ? (
        <>
          <h3 className={styles.label}>{tDisk.details.ages}</h3>
          <div className={styles.ageBar} role="img" aria-label={tDisk.details.ageBar}>
            {[...ages].reverse().map((a) => (
              <span
                key={a.index}
                style={{ flexGrow: a.bytes, background: `var(${AGE_VAR[a.index]})` }}
              />
            ))}
          </div>
          {old > 0 ? (
            <p className={styles.oldNote} data-testid="details-old">
              {(accessTracked ? tDisk.details.unusedShare : tDisk.details.oldShare)(
                formatBytes(old),
                percent(old, node.bytes),
              )}
            </p>
          ) : null}
          <ul className={styles.types}>
            {ages.map((a) => (
              <li key={a.index}>
                <AgeSwatch index={a.index} />
                <span className={styles.typeName}>{tDisk.age.buckets[a.index]}</span>
                <span>{formatBytes(a.bytes)}</span>
                <span className={styles.muted}>{Math.round(a.fraction * 100)} %</span>
              </li>
            ))}
          </ul>
          {isDir && onShowOld && old > 0 ? (
            <div className={styles.actions}>
              <Button onClick={() => onShowOld(node)}>{tDisk.details.showOld}</Button>
            </div>
          ) : null}
        </>
      ) : null}
      {kinds.length > 0 && node.kind !== 'file' ? (
        <>
          <h3 className={styles.label}>{tDisk.details.types}</h3>
          <ul className={styles.types}>
            {kinds.map((k) => (
              <li key={k.kind}>
                <Swatch kind={k.kind} />
                <span className={styles.typeName}>{tDisk.map.kind[k.kind]}</span>
                <span>{formatBytes(k.bytes)}</span>
                <span className={styles.muted}>{Math.round(k.fraction * 100)} %</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {node.kind !== 'small' && node.id !== current.id ? (
        <div className={styles.actions}>
          <Button onClick={() => onOpen(node)}>
            {isDir ? tDisk.details.open : tDisk.nav.open}
          </Button>
        </div>
      ) : null}
      {actions ? (
        <>
          <h3 className={styles.label}>{tDisk.actions.heading}</h3>
          <div className={styles.actionRow}>
            <Button onClick={actions.onReveal}>{tDisk.actions.reveal}</Button>
            <Button onClick={actions.onCopyPath}>{tDisk.actions.copyPath}</Button>
          </div>
          {actions.denied === undefined ? null : actions.denied === null ? (
            <div className={styles.actionRow}>
              <Button onClick={actions.onBasket} disabled={actions.inBasket}>
                {actions.inBasket ? tDisk.actions.inBasket : tDisk.actions.addBasket}
              </Button>
              <Button variant="danger" onClick={actions.onDelete}>
                {tDisk.actions.delete}
              </Button>
            </div>
          ) : (
            <p className={styles.protected} role="note" data-testid="protected-note">
              <strong>{tDisk.actions.protectedTitle}.</strong>{' '}
              {tDisk.actions.protectedText(tDisk.deny[actions.denied])}
            </p>
          )}
        </>
      ) : null}
      {showBiggest ? (
        <>
          <h3 className={styles.label}>{tDisk.details.biggest}</h3>
          <ul className={styles.biggest}>
            {biggest.slice(0, 8).map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => onSelect(n)}>
                  <span className={styles.bname}>
                    {n.kind === 'small' ? tDisk.scan.smallFiles(n.files) : n.name}
                  </span>
                  <span className={styles.muted}>{formatBytes(n.bytes)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
