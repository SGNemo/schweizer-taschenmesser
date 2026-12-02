// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SIGNATURES } from '@/core/modules/types';
import {
  BankCard,
  CalendarLeaf,
  HeroFigure,
  Ring,
  Signature,
  SIGNATURE_BLOCKS,
  SignatureMark,
  Stopwatch,
} from './index';
import * as identity from './index';
import { dominantColor, safeTint } from './coverTone';

describe('identity building blocks', () => {
  it('BankCard keeps the figures as real text', () => {
    render(
      <BankCard
        name="Girokonto"
        balance="12.410,93 €"
        detail="verfügbar 11.204,10 €"
        tail="···· 4021"
      />,
    );
    const card = screen.getByTestId('bank-card');
    expect(card).toHaveTextContent('Girokonto');
    expect(card).toHaveTextContent('12.410,93 €');
    expect(card).toHaveTextContent('verfügbar 11.204,10 €');
  });

  it('Ring describes itself and draws every part', () => {
    render(
      <Ring
        label="3 Kategorien"
        parts={[
          { label: 'A', share: 5 },
          { label: 'B', share: 3 },
          { label: 'C', share: 2 },
        ]}
        centre="3"
      />,
    );
    const ring = screen.getByRole('img', { name: '3 Kategorien' });
    expect(ring.style.background).toContain('conic-gradient');
    expect(ring.style.background.match(/color-mix/g)).toHaveLength(3);
    expect(ring).toHaveTextContent('3');
  });

  it('CalendarLeaf shows month, day and (not when small) the weekday', () => {
    const { rerender } = render(<CalendarLeaf month="Sep" day="29" weekday="Dienstag" />);
    expect(screen.getByTestId('calendar-leaf')).toHaveTextContent('Sep29Dienstag');
    rerender(<CalendarLeaf month="Sep" day="29" weekday="Dienstag" size="sm" />);
    expect(screen.getByTestId('calendar-leaf')).not.toHaveTextContent('Dienstag');
  });

  it('HeroFigure: value, unit and its context line', () => {
    render(
      <HeroFigure
        label="Kontostand"
        value="14"
        unit="°"
        detail="fühlt sich an wie 12°"
        type="thin"
        testId="v"
      />,
    );
    expect(screen.getByTestId('v')).toHaveTextContent(/^14°$/);
    expect(screen.getByText('fühlt sich an wie 12°')).toBeInTheDocument();
  });
});

describe('signature marks (identity v3.1)', () => {
  it.each(SIGNATURES.filter((x) => x !== 'none'))('%s draws a hidden decoration', (id) => {
    const { container } = render(<SignatureMark id={id} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('data-signature')).toBe(id);
    expect(svg?.childElementCount).toBeGreaterThan(0);
    // Stroke in currentColor only: no fixed colour, so it works in "Ruhig" and both themes.
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}|rgb\(/i);
  });

  it('"none" draws nothing', () => {
    expect(render(<SignatureMark id="none" />).container.innerHTML).toBe('');
  });

  it.each(Object.keys(SIGNATURE_BLOCKS))(
    'block %s at M is decoration: hidden from assistive tech, no fixed colour',
    (id) => {
      const { container } = render(<Signature id={id as never} size="M" />);
      expect(container.firstElementChild!.getAttribute('aria-hidden')).toBe('true');
      expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i);
    },
  );

  it('the chat bubbles read as a conversation without text: two hinted lines and three typing dots (G07)', () => {
    const { container } = render(<Signature id="bubble" size="M" />);
    expect(container.querySelectorAll('[data-typing] i')).toHaveLength(3);
    expect(container.querySelector('[data-typing]')!.previousElementSibling!.children).toHaveLength(
      2,
    );
  });

  it('timetrack signature is the stopwatch dial at M, its mark at S (G12)', () => {
    expect(
      render(<Signature id="stopwatch" size="M" />).container.querySelector(
        '[data-signature="stopwatch"] svg',
      ),
    ).not.toBeNull();
    expect(
      render(<Signature id="stopwatch" size="S" />).container.querySelector('[data-size="S"] svg'),
    ).not.toBeNull();
  });

  it('an id without a block draws its mark on a plate at M, every id the plate at S', () => {
    expect(
      render(<Signature id="bankCard" size="M" />).container.querySelector(
        '[data-signature="bankCard"][data-size="M"] svg',
      ),
    ).not.toBeNull();
    expect(
      render(<Signature id="receipt" size="S" />).container.querySelector('[data-size="S"] svg'),
    ).not.toBeNull();
  });
});

describe('cover tone', () => {
  const px = (r: number, g: number, b: number, n: number) =>
    Array.from({ length: n }, () => [r, g, b, 255]).flat();

  it('picks the saturated colour over a black border and a white one', () => {
    const data = [...px(0, 0, 0, 60), ...px(255, 255, 255, 40), ...px(180, 40, 120, 30)];
    const tone = dominantColor(data)!;
    expect(tone.r).toBeGreaterThan(tone.g + 60);
    expect(tone.b).toBeGreaterThan(tone.g);
  });

  it('gives nothing for transparent or grey-only pictures', () => {
    expect(dominantColor([10, 20, 30, 0, 40, 50, 60, 0])).toBeUndefined();
    expect(dominantColor(px(0, 0, 0, 20))).toBeUndefined();
    expect(dominantColor([])).toBeUndefined();
  });
});

describe('safeTint (cover tone vs. text contrast)', () => {
  it('keeps text AA: a bright cover tints the dark theme weakly, a dark one strongly', () => {
    const yellow = { r: 250, g: 220, b: 40 };
    const navy = { r: 20, g: 30, b: 110 };
    const dark = safeTint(yellow, '#171c20', '#eceff1');
    const darkNavy = safeTint(navy, '#171c20', '#eceff1');
    expect(dark).toBeLessThan(darkNavy);
    expect(darkNavy).toBeGreaterThan(0.3);
    // The light theme is the mirror image.
    expect(safeTint(navy, '#ffffff', '#171f24', 0.9)).toBeLessThan(
      safeTint(yellow, '#ffffff', '#171f24', 0.9),
    );
  });

  it('never tints beyond the maximum, falls back safely for unknown token formats', () => {
    expect(safeTint({ r: 10, g: 10, b: 10 }, '#171c20', '#eceff1', 0.4)).toBeLessThanOrEqual(0.4);
    expect(safeTint({ r: 200, g: 0, b: 0 }, 'rgb(1 2 3)', '#fff')).toBeLessThanOrEqual(0.25);
  });

  it('Stopwatch is decoration: clamps the arc and draws the hand only while running', () => {
    const { container, rerender } = render(<Stopwatch fill={3} />);
    const watch = container.querySelector('[data-signature="stopwatch"]')!;
    expect(watch).toHaveAttribute('aria-hidden', 'true');
    const arcs = container.querySelectorAll('circle[stroke-dasharray]');
    // track and fill: an overfull day draws the fill as long as the track, never longer
    expect(arcs[1]!.getAttribute('stroke-dasharray')).toBe(
      arcs[0]!.getAttribute('stroke-dasharray'),
    );
    expect(container.querySelector('line')).toBeNull();
    rerender(<Stopwatch fill={-1} running />);
    expect(
      container.querySelectorAll('circle[stroke-dasharray]')[1]!.getAttribute('stroke-dasharray'),
    ).toMatch(/^0 /);
    expect(container.querySelector('line')).not.toBeNull();
  });

  // Weather scenes 4: the old sky swatch is replaced by the scene (head, widget) and the porthole (overview line).
  it('the old sky swatch is gone: no `Sky` / `skyKind` export, no import of it, no `--sky-*` token', () => {
    expect(Object.keys(identity)).not.toContain('Sky');
    expect(Object.keys(identity)).not.toContain('skyKind');
    const src = resolve(__dirname, '../..');
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(
      (f) => /\.(tsx?|css)$/.test(f) && !f.endsWith('identity.test.tsx'),
    );
    const hits = files.filter((f) => {
      const text = readFileSync(join(src, f), 'utf8');
      return /ui\/identity\/Sky\b|\bskyKind\b|\{[^}]*\bSky\b[^}]*\}\s*from\s*'@\/ui\/identity'|--sky-[a-z]/.test(
        text,
      );
    });
    expect(hits).toEqual([]);
  });
});
