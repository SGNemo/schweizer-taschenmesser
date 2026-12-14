// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MODULE_HUES } from '@/core/modules/types';
import { CATEGORY_LOOK, ServiceTile } from '../components/ServiceTile';
import { SUBSCRIPTION_CATEGORIES } from '../schema';

describe('ServiceTile (A1: the category as a plate)', () => {
  it('gives every category its own hue and icon', () => {
    const looks = SUBSCRIPTION_CATEGORIES.map((c) => CATEGORY_LOOK[c]);
    expect(new Set(looks.map((l) => l.hue)).size).toBe(SUBSCRIPTION_CATEGORIES.length);
    expect(new Set(looks.map((l) => l.icon)).size).toBe(SUBSCRIPTION_CATEGORIES.length);
    for (const l of looks) expect(MODULE_HUES).toContain(l.hue);
  });

  it('names the category for a screen reader: the row shows it nowhere else', () => {
    const { container } = render(<ServiceTile name="Spotify" category="music" />);
    expect(screen.getByRole('img', { name: 'Musik' })).toBeTruthy();
    expect(container.querySelector('[data-hue="violet"][data-face="icon"]')).toBeTruthy();
  });

  it('without a category: the initials on the grey plate, decoration only', () => {
    const { container } = render(<ServiceTile name="Stadtwerke Nord" />);
    expect(screen.queryByRole('img')).toBeNull();
    const plate = container.querySelector('[data-hue="slate"]')!;
    expect(plate.getAttribute('aria-hidden')).toBe('true');
    expect(plate.textContent).toBe('SN');
  });
});
