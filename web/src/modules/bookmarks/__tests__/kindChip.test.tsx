// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Stored } from '@/core/db/types';
import { BookmarkCard } from '../components/BookmarkCard';
import { bookmarkChips } from '../components/BookmarkRow';
import { itemSchema, type BookmarkItem } from '../schema';

const item = (over: Record<string, unknown> = {}) =>
  ({
    ...itemSchema.parse({
      title: 'Sendungsverfolgung',
      kind: 'link',
      url: 'https://post.example/track',
      tags: ['pakete'],
      ...over,
    }),
    id: 'i1',
    createdAt: 1,
    updatedAt: 1,
    deviceId: 'd',
    _f: {},
  }) as unknown as Stored<BookmarkItem>;

// QA 8 M10: the kind stands once – in the shelf's heading while grouped by kind, else as the first chip.
describe('the kind chip', () => {
  it('leads the chips by default (lists, tag shelves)', () => {
    expect(bookmarkChips(item()).map((c) => c.label)).toEqual(['Link', 'post.example', '#pakete']);
  });

  it('is left out with `kind: false`; site and tags stay', () => {
    expect(bookmarkChips(item(), undefined, { kind: false }).map((c) => c.label)).toEqual([
      'post.example',
      '#pakete',
    ]);
  });

  it('a card under a kind heading shows no kind chip, but its name still says the kind', () => {
    const { rerender } = render(
      <BookmarkCard item={item()} kindInHeading onEdit={() => {}} onFilterTag={() => {}} />,
    );
    const card = screen.getByTestId('bookmark-card');
    expect(card).toHaveAccessibleName('Sendungsverfolgung, Link');
    expect(screen.queryByText('Link', { exact: true })).toBeNull();
    rerender(<BookmarkCard item={item()} onEdit={() => {}} onFilterTag={() => {}} />);
    expect(screen.getByText('Link', { exact: true })).toBeInTheDocument();
  });
});
