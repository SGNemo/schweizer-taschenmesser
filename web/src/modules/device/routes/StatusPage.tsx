import { useState } from 'react';
import { Link } from 'react-router';
import { BackupExportDialog } from '@/core/backup/BackupExport';
import { useModuleStates } from '@/core/modules/activation';
import { getPlatform } from '@/core/platform';
import { t } from '@/strings';
import { Button, PageHeader } from '@/ui';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import DesktopFacts from '../components/DesktopFacts';
import PhoneFacts from '../components/PhoneFacts';
import { SpecsBlock } from '../components/Specs';
import { StateScene } from '../components/StateScene';
import { StatusCardLine } from '../components/StatusCardLine';
import { lookCount, useDeviceStatus } from '../useDeviceStatus';
import { useLiveSystem, usePaused } from '../useLive';
import styles from './StatusPage.module.css';
import { tBackup } from '@/strings.backup';
import { tDevice } from '@/strings.device';

/**
 * `/device`: how this device is doing. On top the device's specs as one compact block („Ausstattung“), then a state scene (a band whose ground follows the state, a dial with one
 * segment per line, the head's sentence and a link per line that needs a look), then the lines in four group cards. Every line is a link to the settings page where the
 * thing is set; nothing is switched here. The one action is "Backup herunterladen" under the backup lines (follow-up
 * 16 of 0b-8): it opens the settings' export form in a dialog (password recommended, readable file only as the
 * second button there), never a file in one click, and it stays calm (secondary, no colour, no reminder).
 * The phone shows the same page without the desktop's lines. Under the lines: live load, programs, drives and a
 * hardware passport on the PC (`DesktopFacts`), battery and a short passport on the phone (`PhoneFacts`).
 */
export default function StatusPage() {
  const { groups, look, noBackup, ready } = useDeviceStatus();
  // This page shows and explains (live load, drives, passport); acting – cleaning up, finding big folders – is
  // "Dieser PC"'s job, so the desktop page points there.
  const kind = getPlatform().kind;
  const desktop = kind === 'desktop';
  const diskOn = useModuleStates()?.disk === true;
  // The one live reading of the page (desktop only): the scene's vitals and the tiles below read the same values, and
  // "Anhalten" pauses both.
  const [paused, setPaused] = usePaused();
  const live = useLiveSystem(desktop && getPlatform().system.supported, paused);
  const [exporting, setExporting] = useState(false);
  return (
    <>
      <PageHeader title={t.device.meta.name} />
      {/* Head and lines wait for the first reads and then come together (no line fills in, no "Kein Backup" first). */}
      {ready ? (
        <HeroSlot area="figure">
          {/* QA 7 K3: the figure is the count of lines that need a look, and a missing backup is one of them (QA 8 O12:
              head and card count the same); the context line says the rest – the calm words while all is well (or
              while only the backup is missing: said, never red), else which lines. */}
          <div data-testid="device-summary">
            <HeroFigure
              value={String(lookCount(look, noBackup))}
              unit={tDevice.page.figureUnit(lookCount(look, noBackup))}
              detail={
                look.length > 0
                  ? look.map((l) => l.title).join(', ')
                  : noBackup
                    ? tDevice.summary.noBackup
                    : tDevice.summary.ok
              }
            />
          </div>
        </HeroSlot>
      ) : null}
      <div className={styles.page} data-testid="device-status" aria-busy={!ready}>
        {ready ? (
          <>
            {/* What this device is, before how it is doing: processor, graphics, memory, mainboard, system. */}
            <SpecsBlock
              info={desktop ? live.info : null}
              desktop={desktop && getPlatform().system.supported}
              idle={paused || live.failed}
            />
            <StateScene
              lines={groups.flatMap((g) => g.lines)}
              look={look}
              noBackup={noBackup}
              vitals={desktop && !paused ? live.info : null}
            />
            <div className={styles.board}>
              {groups.map((group) => (
                // A card per group: its name as a small heading, the lines as rows with a badge (and a bar where a
                // line carries a number). The button follows the backup lines in the same card (no status line).
                <div key={group.id} className={styles.card}>
                  <h2 className={styles.cardTitle}>{group.title}</h2>
                  <ul
                    aria-label={group.title}
                    className={styles.lines}
                    data-testid={`device-group-${group.id}`}
                  >
                    {group.lines.map((line) => (
                      <li key={line.id}>
                        <StatusCardLine line={line} />
                      </li>
                    ))}
                  </ul>
                  {group.id === 'backup' ? (
                    <Button onClick={() => setExporting(true)} data-testid="device-backup-export">
                      {tBackup.export}
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
            <p className={styles.more}>{tDevice.page.note}</p>
            {desktop ? (
              <DesktopFacts live={live} paused={paused} setPaused={setPaused} />
            ) : kind === 'android' ? (
              <PhoneFacts />
            ) : null}
            {desktop ? (
              <p className={styles.more} data-testid="device-pc">
                {tDevice.page.pc}{' '}
                <Link to={diskOn ? '/disk?tab=system' : '/library'}>
                  {diskOn ? tDevice.page.pcOpen : tDevice.page.pcLibrary}
                </Link>
              </p>
            ) : null}
          </>
        ) : null}
      </div>
      <BackupExportDialog open={exporting} onClose={() => setExporting(false)} />
    </>
  );
}
