// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import accounts from '@/modules/accounts/manifest';
import example from '@/modules/example/manifest';
import { t } from '@/strings';
import { tSettings2 } from '@/strings.settings2';
import { ModuleSection } from './ModuleSection';
import { loadSettingFields, settingFieldsOf } from '@/core/settings/fields';

await loadSettingFields([accounts, example]);

const g = t.settings.appearanceGroups;
const m = t.settings.moduleGroups;
/** The section renders only after its stored values are loaded. */
const group = (id: string) => screen.findByTestId(`module-${id}-group-fields`);

describe('Module settings, folded', () => {
  it('shows one closed line with at most three current values, then "+ n"', async () => {
    render(<ModuleSection manifest={accounts} />);
    const fields = await group('accounts');
    const labels = settingFieldsOf(accounts);
    const value = (key: string, v: string) => {
      const f = labels.find((x) => x.key === key);
      return `${f?.label}: ${f?.options?.find((o) => o.value === v)?.label}`;
    };
    const line = [
      value('autoLockMinutes', '5'),
      value('backgroundLock', 'now'),
      value('clipboardSeconds', '30'),
      m.more(3),
    ].join(' · ');
    expect(await within(fields).findByText(g.line(m.fields, line))).toBeInTheDocument();
    expect(fields).not.toHaveAttribute('open');
  });

  it('keeps every field inside the group, in the order of the manifest', async () => {
    render(<ModuleSection manifest={accounts} />);
    const fields = await group('accounts');
    await within(fields).findByText(/^Einstellungen/);
    for (const f of settingFieldsOf(accounts))
      expect(document.getElementById(`module-accounts--${f.key}`)?.closest('details'), f.key).toBe(
        fields,
      );
  });

  it('a switch that is on is named in the line; switching it off leaves just the title', async () => {
    const user = userEvent.setup();
    render(<ModuleSection manifest={example} />);
    const fields = await group('example');
    const label = settingFieldsOf(example)[0]!.label;
    expect(await within(fields).findByText(g.line(m.fields, label))).toBeInTheDocument();
    await user.click(within(fields).getByText(g.change).closest('summary')!);
    expect(fields).toHaveAttribute('open');
    await user.click(within(fields).getByRole('switch', { name: label }));
    expect(await within(fields).findByText(m.fields)).toBeInTheDocument();
    expect(within(fields).queryByText(g.line(m.fields, label))).toBeNull();
  });
});

describe('Module settings, rows that fail to load', () => {
  it('say so with a retry instead of an empty section', async () => {
    const broken = {
      ...example,
      id: 'brokenrows',
      settings: { ...example.settings, fields: () => Promise.reject(new Error('offline')) },
    };
    render(<ModuleSection manifest={broken} />);
    expect(await screen.findByText(tSettings2.get().modulePage.fieldsFailed)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.ui.retry })).toBeInTheDocument();
  });

  it('show the rows after a retry that works, and offer a reload after one that fails', async () => {
    let tries = 0;
    const flaky = {
      ...example,
      id: 'flakyrows',
      settings: {
        ...example.settings,
        fields: () => (tries++ === 0 ? Promise.reject(new Error('offline')) : Promise.resolve([])),
      },
    };
    const user = userEvent.setup();
    render(<ModuleSection manifest={flaky} />);
    await user.click(await screen.findByRole('button', { name: t.ui.retry }));
    await waitFor(() =>
      expect(screen.queryByText(tSettings2.get().modulePage.fieldsFailed)).toBeNull(),
    );

    const broken = {
      ...example,
      id: 'brokenrows2',
      settings: { ...example.settings, fields: () => Promise.reject(new Error('stale chunk')) },
    };
    render(<ModuleSection manifest={broken} />);
    await user.click(await screen.findByRole('button', { name: t.ui.retry }));
    expect(await screen.findByRole('button', { name: t.actions.reload })).toBeInTheDocument();
  });
});
