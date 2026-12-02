// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PlanPreview, type PreviewData } from '../components/PlanPreview';

/** QA 7 P11 (T4 F3): „Woche vorschlagen“ with no room left – a sentence and the later weeks, no „Übernehmen“. */
const empty: PreviewData = {
  lines: ['Vorschlag – noch ist nichts verschoben.'],
  diff: { added: [], moved: [], removed: [], unchanged: 4 },
  noDay: [
    { key: 'todos:a', title: 'Keller', tooLong: false },
    { key: 'todos:b', title: 'Steuer', tooLong: false },
  ],
};

describe('QA 7 P11: an empty proposal', () => {
  it('says the weeks are full, offers the later weeks and has no main button', () => {
    const onLater = vi.fn();
    const onApply = vi.fn();
    render(
      <PlanPreview
        data={empty}
        nameOf={(id) => id}
        onApply={onApply}
        onDiscard={() => undefined}
        onLater={onLater}
      />,
    );
    expect(
      screen.getByText('In den nächsten Wochen ist kein Platz mehr – der Vorschlag ändert nichts.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Übernehmen' })).toBeNull();
    expect(document.querySelector('[data-variant="primary"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Spätere Wochen ansehen' }));
    expect(onLater).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Schließen' })).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('a proposal that moves something keeps „Übernehmen“', () => {
    render(
      <PlanPreview
        data={{
          ...empty,
          diff: { ...empty.diff, added: [{ id: 'todos:c#0', to: '2026-11-10', reason: 'new' }] },
        }}
        nameOf={(id) => id}
        onApply={() => undefined}
        onDiscard={() => undefined}
        onLater={() => undefined}
      />,
    );
    expect(screen.getByRole('button', { name: 'Übernehmen' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Spätere Wochen ansehen' })).toBeNull();
  });

  it('without the later weeks offered (the day setup) or with only too-long things, „Übernehmen“ stays', () => {
    const { unmount } = render(
      <PlanPreview
        data={empty}
        nameOf={(id) => id}
        onApply={() => undefined}
        onDiscard={() => undefined}
      />,
    );
    expect(screen.getByRole('button', { name: 'Übernehmen' })).toBeInTheDocument();
    unmount();
    render(
      <PlanPreview
        data={{ ...empty, noDay: [{ key: 'todos:a', title: 'Umzug', tooLong: true }] }}
        nameOf={(id) => id}
        onApply={() => undefined}
        onDiscard={() => undefined}
        onLater={() => undefined}
      />,
    );
    expect(screen.getByRole('button', { name: 'Übernehmen' })).toBeInTheDocument();
  });
});
