import { useSetupHost } from '@/core/setup/host';
import { useAppHasEntries, useSetupState } from '@/core/setup/hooks';
import { dismissSetup, type SetupState } from '@/core/setup/state';
import { enableModule, loadModuleStates, useModuleStates } from '@/core/modules/activation';
import { getManifest } from '@/core/modules/registry';
import { getPlatform } from '@/core/platform';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Suspense, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Card } from '@/ui';
import { preloadTestDataOffer, TestDataOffer } from '../devTools';
import { useTestDataLoading } from './testDataLoading';
import styles from './WelcomeCard.module.css';

/**
 * „Tage einteilen“ (use case „Wochenende retten“, TARGET F1): switches on the planner and what it needs
 * (`requires`: the ToDos) – only on this tap, never anything off –, ends the offer like „Später“ (the setup stays
 * in the settings and the checklist; nothing but the status is stored) and keeps the „Planen“ group of the sidebar
 * open (W03). The card then opens the planner with its three-step sheet (`PLAN_DAYS_PATH`).
 */
const PLAN_DAYS_PATH = '/planner?start=1';

async function planDays(): Promise<void> {
  const planner = getManifest('planner');
  if (planner) {
    const states = await loadModuleStates();
    for (const id of [...(planner.requires ?? []), planner.id]) {
      const m = getManifest(id);
      if (m && !states[id]) await enableModule(m);
    }
    if (planner.area) useUiStore.getState().toggleAreaOpen(planner.area, false);
  }
  await dismissSetup();
}

/**
 * Discreet offer on the dashboard, only for a really empty app (`notStarted`; the start migration
 * marks every installation with data `dismissed`). "Später" ends the offer for good. One question
 * only (round 5, demo-a/demo-c): the reading aid is offered in the assistant's step "Fokus-Hilfen".
 * „Einrichtung starten“ stays the one primary button; „Tage einteilen“ beside it is secondary.
 */
export function WelcomeCard() {
  return <WelcomeOffer state={useSetupState()} hasEntries={useAppHasEntries()} />;
}

/**
 * The card with the setup state and „holds the app entries?“ given: the overview passes the answers it waits for
 * itself (`home/Home.tsx`), so the card stands in the same frame as the blocks and cards below it, never a moment
 * after them (it pushed the overview down, QA 8 Z3). `undefined` = not read yet: no card.
 */
export function WelcomeOffer({
  state,
  hasEntries,
}: {
  state: SetupState | null | undefined;
  hasEntries: boolean | undefined;
}) {
  const open = useSetupHost((s) => s.openWizard);
  const navigate = useNavigate();
  // „Tage einteilen“ was tapped: the planner opens once the app knows it is on. The routes are built from the
  // same live module states, so navigating right after the write could still find the „module is off“ route and
  // end in the library with „Dieses Modul ist nicht aktiv.“ instead of the sheet.
  const states = useModuleStates();
  const [opening, setOpening] = useState(false);
  const plannerOn = !!states?.planner;
  useEffect(() => {
    if (opening && plannerOn) void navigate(PLAN_DAYS_PATH);
  }, [opening, plannerOn, navigate]);
  // with entries (test data, a first ToDo) the offer has done its job (QA round 7, Ü3)
  // "Mit Testdaten ansehen" is writing: the card stays with its progress until every module is filled (QA 8, R2).
  const loadingTestData = useTestDataLoading();
  // The Dev-Preview's „Mit Testdaten ansehen“ is part of the card: its code loads from the overview's first commit on,
  // while the answers above are still read, so the card never grows by it after its first frame.
  useEffect(() => {
    void preloadTestDataOffer?.();
  }, []);
  // `opening`: the offer has ended (`dismissSetup` is written), gone in this commit, before the planner opens. The
  // live setup state would follow only after the navigation, and by then the overview is hidden behind the planner
  // (`layout/KeptOverview.tsx`: its live queries stop), so the way back showed the ended offer again.
  if (!loadingTestData && (opening || state?.status !== 'notStarted' || hasEntries !== false))
    return null;
  return (
    <div data-testid="setup-welcome" className={styles.card}>
      <Card>
        <h2>{t.setup.welcomeTitle}</h2>
        <p className={styles.text}>{t.setup.welcomeText}</p>
        {getPlatform().isNative ? null : (
          <p className={styles.text}>{t.setup.welcomeBrowserNote}</p>
        )}
        <div className={styles.buttons}>
          <Button variant="primary" onClick={() => open()}>
            {t.setup.start}
          </Button>
          {getManifest('planner') ? (
            <Button onClick={() => void planDays().then(() => setOpening(true))}>
              {t.setup.welcomePlanDays}
            </Button>
          ) : null}
          <Button variant="ghost" onClick={() => void dismissSetup()}>
            {t.setup.welcomeLater}
          </Button>
        </div>
        {TestDataOffer ? (
          <Suspense fallback={null}>
            <TestDataOffer />
          </Suspense>
        ) : null}
      </Card>
    </div>
  );
}
