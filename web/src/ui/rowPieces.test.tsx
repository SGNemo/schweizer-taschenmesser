// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ui as en } from '@/i18n/locales/en/ui';
import { useUiStore } from '@/stores/ui';
import { DayDots, StepDots, countDots, dotsSentence } from './Dots';
import { LeadPlate, initialsOf, leadFace } from './LeadPlate';
import { MetaChips, splitMeta, type MetaChip } from './MetaChips';

/** Package U0 (docs/design/ui-ideas-2026-12/CONCEPT.md P4–P6): the four row pieces. */

const tidy = (on: boolean) => useUiStore.setState({ pictures: on ? 'tidy' : 'playful' });
afterEach(() => tidy(false));

const css = (name: string): string =>
  readFileSync(resolve(__dirname, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('LeadPlate', () => {
  it('takes up to two initials, by code point', () => {
    expect(initialsOf('Anna Beispiel')).toBe('AB');
    expect(initialsOf('  stadtwerke  ')).toBe('S');
    expect(initialsOf('Özlem van der Berg')).toBe('ÖB');
    expect(initialsOf('')).toBe('');
  });

  it('draws a picture, else the icon, else the initials; "Aufgeräumt" drops the picture and the arc', () => {
    expect(leadFace({ picture: 'a.png', icon: 'music' }, false)).toBe('picture');
    expect(leadFace({ picture: 'a.png', icon: 'music' }, true)).toBe('icon');
    expect(leadFace({ picture: 'a.png', name: 'Anna' }, false, true)).toBe('initials');
    expect(leadFace({ ring: 40, icon: 'target' }, false)).toBe('icon');
    expect(leadFace({ ring: 40, icon: 'target', label: 'Sparziel' }, true)).toBe('percent');
    // A decorative ring keeps the face: the row's identity stays, only the arc goes.
    expect(leadFace({ ring: 40, name: 'Anna' }, true)).toBe('initials');
    expect(leadFace({ name: 'Anna' }, false)).toBe('initials');
  });

  it('is decoration by default and an image with its value when it carries one', () => {
    const { container } = render(<LeadPlate name="Anna Beispiel" hue="orchid" />);
    const plate = container.firstElementChild!;
    expect(plate.getAttribute('aria-hidden')).toBe('true');
    expect(plate.getAttribute('data-hue')).toBe('orchid');
    expect(plate.textContent).toBe('AB');

    render(<LeadPlate icon="target" ring={62.4} label="Sparziel" />);
    expect(screen.getByRole('img', { name: 'Sparziel: 62 %' })).toBeTruthy();
  });

  it('falls back to its text when the picture breaks or "Bilder" is "Aufgeräumt"', () => {
    const { container, rerender } = render(<LeadPlate picture="cover.png" name="Nina Simone" />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('alt')).toBe('');
    fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('NS');

    tidy(true);
    rerender(<LeadPlate picture="other.png" name="Nina Simone" ring={40} />);
    expect(container.querySelector('img, svg')).toBeNull();
    expect(container.textContent).toBe('NS');
    rerender(<LeadPlate picture="other.png" icon="music" ring={150} label="Gehört" />);
    expect(container.querySelector('img, svg')).toBeNull();
    // The ring's value as text, clamped to 100.
    expect(container.textContent).toBe('100 %');
  });

  it('keeps to the tokens: no hex, one size, no motion', () => {
    const source = css('LeadPlate.module.css');
    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    expect(source).not.toMatch(/transition|animation|box-shadow|z-index/);
    expect(source).toMatch(/width:\s*2\.5rem;\s*height:\s*2\.5rem/);
  });
});

describe('MetaChips', () => {
  const facts: MetaChip[] = [
    { icon: 'calendar', label: 'Fr., 12. Dez.' },
    { icon: 'repeat', label: 'Monatlich' },
    { icon: 'wallet', label: 'Girokonto' },
    { icon: 'note', label: 'Notiz' },
  ];

  it('shows at most two facts and counts the rest', () => {
    expect(splitMeta(facts)).toEqual({ shown: facts.slice(0, 2), more: 2 });
    expect(splitMeta(facts.slice(0, 1))).toEqual({ shown: facts.slice(0, 1), more: 0 });
  });

  it('writes the count as "+n" and names it for the screen reader; it is text, not a button', () => {
    const { container } = render(
      <MetaChips items={facts} state={<span>Kündigen bis 1. Jan.</span>} />,
    );
    expect(screen.getByText('Fr., 12. Dez.')).toBeTruthy();
    expect(screen.getByText('Monatlich')).toBeTruthy();
    expect(screen.queryByText('Girokonto')).toBeNull();
    expect(screen.getByText('Kündigen bis 1. Jan.')).toBeTruthy();
    expect(screen.getByText('+2').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('2 weitere Angaben im Detail')).toBeTruthy();
    expect(container.querySelector('button, a, ul, div')).toBeNull();
  });

  it('shows no count when everything fits', () => {
    const { container } = render(<MetaChips items={facts.slice(0, 2)} />);
    expect(container.textContent).not.toMatch(/\+/);
  });
});

describe('StepDots and DayDots', () => {
  const week = ['done', 'done', 'part', 'rest', 'done', 'open', 'open'] as const;

  it('counts the four states', () => {
    expect(countDots(week)).toEqual({ done: 3, part: 1, open: 2, rest: 1, total: 7 });
  });

  it('says one calm sentence per row, in German and English', () => {
    expect(dotsSentence('days', week)).toBe(
      'An 3 von 7 Tagen erledigt, an 1 Tag teilweise, an 1 Tag Pause',
    );
    expect(dotsSentence('steps', ['done', 'open'], 'Morgenroutine')).toBe(
      'Morgenroutine: 1 von 2 Schritten erledigt',
    );
    expect(dotsSentence('steps', ['open'])).toBe('0 von 1 Schritt erledigt');
    expect(en.rowPieces.days(countDots(week))).toBe(
      'Done on 3 of 7 days, partly on 1, resting on 1',
    );
    expect(en.rowPieces.steps(countDots(['done', 'part', 'rest']))).toBe(
      '1 of 3 steps done, 1 started, 1 paused',
    );
    // Calm wording (FOCUS-GUIDELINES): no miss, no loss.
    expect(dotsSentence('days', ['open', 'open'])).not.toMatch(/verpasst|verloren|nicht/i);
  });

  it('is one image named by the sentence; every state has its own shape', () => {
    const { container } = render(
      <DayDots days={week} marks={['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']} name="Lesen" />,
    );
    const img = screen.getByRole('img', {
      name: 'Lesen: An 3 von 7 Tagen erledigt, an 1 Tag teilweise, an 1 Tag Pause',
    });
    expect(img.querySelectorAll('[data-state]')).toHaveLength(7);
    expect(container.textContent).toBe('MoDiMiDoFrSaSo');
    const source = css('Dots.module.css');
    for (const state of ['done', 'part', 'open', 'rest'])
      expect(source, state).toContain(`.dot[data-state='${state}']`);
    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|transition|animation/i);
  });

  it('shows the sentence instead of the dots under "Bilder: Aufgeräumt"', () => {
    tidy(true);
    const { container } = render(<StepDots steps={['done', 'part', 'open']} />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(container.textContent).toBe('1 von 3 Schritten erledigt, 1 angefangen');
  });
});
