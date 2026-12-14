// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FORMAT_REGIONS, setFormatPref } from '@/core/i18n/format';
import { DEFAULT_CORE } from '@/core/settings/core';
import { t } from '@/strings';
import { GeneralSection } from './GeneralSection';

vi.mock('@/core/settings/settings', () => ({
  useSettings: () => [DEFAULT_CORE, vi.fn()],
}));

afterEach(() => setFormatPref('auto'));

describe('General settings, formats', () => {
  it('lists the auto option and one plain region name per region, no sample date', () => {
    render(<GeneralSection />);
    const select = screen.getByRole('combobox', { name: t.settings.general.formats });
    const options = within(select).getAllByRole('option');
    expect(options).toHaveLength(1 + FORMAT_REGIONS.length);
    expect(options[0]).toHaveValue('auto');
    for (const o of options) expect(o.textContent).not.toMatch(/\d/);
  });

  it('shows one live sample that follows the chosen region', async () => {
    const user = userEvent.setup();
    render(<GeneralSection />);
    const out = screen.getByRole('status');
    expect(out).toHaveTextContent(t.settings.general.formatsSampleLabel);
    const before = out.textContent;
    await user.selectOptions(
      screen.getByRole('combobox', { name: t.settings.general.formats }),
      'en-US',
    );
    expect(out.textContent).not.toBe(before);
    expect(out.textContent).toContain('1,234.56');
  });
});
