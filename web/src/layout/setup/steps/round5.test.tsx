// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { getFocusSettings } from '@/core/settings/focus';
import { CORE_STEPS } from '@/core/setup/steps';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import FocusStep from './FocusStep';

/** Round 5 (demo-a): texts in the setup say literally what is on the screen. */
describe('setup wording is literal', () => {
  it('A03: the first question names every field it shows, and no name field (QA round 8, E4)', () => {
    const q = t.setup.quick.basics;
    expect(q.title).not.toMatch(/darfst/);
    for (const word of ['Sprache', 'Textgröße']) expect(q.title).toContain(word);
    expect(q.description).toContain(t.setup.steps.basics.more);
    expect(`${q.title} ${q.description}`).not.toMatch(/Name/);
    // The name stays in Settings, whose hint no longer promises a greeting with it.
    expect(t.settings.general.nameHint).toContain('ohne Namen');
  });

  it('A06 / QA round 8, E5: the profile question names the real way to the library on each screen', () => {
    const { description: pc, descriptionPhone: phone } = t.setup.quick.profiles;
    for (const d of [pc, phone]) {
      expect(d).toContain(t.nav.library);
      expect(d).toContain(t.setup.next);
    }
    expect(pc).toContain('Seitenleiste →');
    expect(pc).not.toContain('Mehr →');
    expect(phone).toContain('Mehr →');
  });

  it('B08: an open Umzug point reads as a goal, never as already done', async () => {
    const { MIGRATE_ITEMS } = await import('@/core/setup/migrate');
    const m = t.setup.steps.migrate;
    for (const d of MIGRATE_ITEMS) {
      expect(m.goals[d.id]).toBeTruthy();
      expect(m.goals[d.id]).not.toMatch(/importiert/);
    }
  });

  it('the focus step names only buttons that exist in its mode', () => {
    const f = t.setup.steps.focus;
    expect(f.laterQuick).toContain(t.setup.restLater);
    expect(f.laterFull).toContain(t.setup.skip);
    expect(f.saveNote).not.toContain(t.setup.skip);
  });

  it('QA round 8, E3: question 4 is short, one sentence per switch, no switch named by a negation', () => {
    const f = t.setup.steps.focus;
    const keys = ['motion', 'ownReminders', 'noCounts', 'toastStay', 'readAid'] as const;
    for (const k of keys) {
      expect(f[k]).not.toMatch(/^(Keine|Kein|Nicht|Ohne)\b/);
      // One sentence: a single full stop at the end.
      expect(f[`${k}Hint`].replace(/\.$/, '')).not.toMatch(/\.\s/);
    }
    const words = (x: string) => x.split(/\s+/).filter(Boolean).length;
    // The recommended way (what most people see) stays far below the 200 words of round 8.
    const recommended = [
      t.setup.quick.focus.title,
      t.setup.quick.focus.description,
      f.ways,
      f.recommended,
      f.recommendedHint,
      f.custom,
      f.customHint,
      f.saveNote,
      f.laterQuick,
    ];
    expect(words(recommended.join(' '))).toBeLessThan(80);
  });

  it('the focus step is a core step between profiles and tools', () => {
    const ids = CORE_STEPS.slice()
      .sort((a, b) => a.order - b.order)
      .map((s) => s.id);
    expect(ids.indexOf('core.focus')).toBe(ids.indexOf('core.profiles') + 1);
  });
});

describe('setup step "Fokus-Hilfen"', () => {
  it('QA round 8, E3: "Empfohlen übernehmen" is preselected and writes the calm preset without showing switches', async () => {
    useUiStore.getState().setMotion('system');
    useUiStore.getState().setToastStay(false);
    useUiStore.getState().setReadAid(false);
    let commit: (() => Promise<void | 'skipped'>) | null = null;
    render(
      <FocusStep
        ctx={{ modules: {}, platform: 'web', isNative: false }}
        registerCommit={(fn) => {
          commit = fn;
        }}
        setCanContinue={() => {}}
      />,
    );
    const s = t.setup.steps.focus;
    expect(await screen.findByRole('radio', { name: new RegExp(s.recommended) })).toBeChecked();
    expect(screen.queryByRole('switch')).toBeNull();
    await waitFor(() => expect(commit).not.toBeNull());
    await commit!();
    expect(useUiStore.getState()).toMatchObject({
      motion: 'reduce',
      toastStay: true,
      readAid: false,
    });
  });

  it('"Einzeln einstellen" preselects "Ruhig", writes nothing before "Weiter" and exactly the switches afterwards', async () => {
    useUiStore.getState().setMotion('system');
    useUiStore.getState().setToastStay(false);
    useUiStore.getState().setReadAid(false);
    let commit: (() => Promise<void | 'skipped'>) | null = null;
    const can: boolean[] = [];
    render(
      <FocusStep
        ctx={{ modules: {}, platform: 'web', isNative: false }}
        registerCommit={(fn) => {
          commit = fn;
        }}
        setCanContinue={(ok) => can.push(ok)}
      />,
    );
    const s = t.setup.steps.focus;
    await userEvent.setup().click(await screen.findByRole('radio', { name: new RegExp(s.custom) }));
    expect(await screen.findByRole('switch', { name: s.motion })).toBeChecked();
    expect(screen.getByRole('switch', { name: s.ownReminders })).toBeChecked();
    expect(screen.getByRole('switch', { name: s.noCounts })).toBeChecked();
    expect(screen.getByRole('switch', { name: s.toastStay })).toBeChecked();
    expect(screen.getByRole('switch', { name: s.readAid })).not.toBeChecked();
    for (const k of ['motion', 'ownReminders', 'noCounts', 'toastStay', 'readAid'] as const)
      expect(screen.getByText(s[`${k}Hint`], { exact: false })).toBeInTheDocument();
    // "Weiter" was held until the switches were there.
    expect(can[0]).toBe(false);
    // The release is a passive effect: it may run just after the switches are in the DOM.
    await waitFor(() => expect(can.at(-1)).toBe(true));
    // Nothing written yet.
    expect(useUiStore.getState().motion).toBe('system');
    await userEvent.setup().click(screen.getByRole('switch', { name: s.readAid }));
    await waitFor(() => expect(commit).not.toBeNull());
    await commit!();
    expect(useUiStore.getState()).toMatchObject({
      motion: 'reduce',
      toastStay: true,
      readAid: true,
    });
    expect(await getFocusSettings()).toMatchObject({
      todoDigest: false,
      staggered: false,
      streaks: false,
      weekReview: false,
    });
  });

  it('council R2 F7: reopened after it was done, it shows the current values, not the preselection', async () => {
    const { markStepDone } = await import('@/core/setup/state');
    await markStepDone('core.focus');
    useUiStore.getState().setMotion('system');
    render(
      <FocusStep
        ctx={{ modules: {}, platform: 'web', isNative: false }}
        registerCommit={() => {}}
        setCanContinue={() => {}}
      />,
    );
    expect(
      await screen.findByRole('switch', { name: t.setup.steps.focus.motion }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('radio', { name: new RegExp(t.setup.steps.focus.custom) }),
    ).toBeChecked();
  });
});
