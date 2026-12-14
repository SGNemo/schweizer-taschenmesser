// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PickTiles, SettingSample } from './SettingsParts';

type V = 'a' | 'b' | 'c';

describe('PickTiles', () => {
  it('is a group named by its label with one button per option, named by the option label', () => {
    render(
      <PickTiles<V>
        label="Look"
        value="b"
        options={[
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
          { value: 'c', label: 'Gamma' },
        ]}
        onChange={() => {}}
      />,
    );
    const group = screen.getByRole('group', { name: 'Look' });
    expect(within(group).getAllByRole('button')).toHaveLength(3);
    expect(within(group).getByRole('button', { name: 'Alpha' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(within(group).getByRole('button', { name: 'Beta' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(group).getByRole('button', { name: 'Gamma' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(group).not.toHaveAttribute('data-pictures');
  });

  it('calls onChange with the clicked value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <PickTiles<V>
        label="Look"
        value="a"
        options={[
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ]}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Beta' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('renders the picture aria-hidden, only where given, and marks the group', () => {
    render(
      <PickTiles<V>
        label="Look"
        value="a"
        options={[
          { value: 'a', label: 'Alpha', picture: <svg data-testid="pic-a" /> },
          { value: 'b', label: 'Beta' },
        ]}
        onChange={() => {}}
      />,
    );
    const pic = screen.getByTestId('pic-a');
    expect(pic.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getAllByTestId(/^pic-/)).toHaveLength(1);
    expect(screen.getByRole('group', { name: 'Look' })).toHaveAttribute('data-pictures');
    // The picture does not leak into the accessible name.
    expect(screen.getByRole('button', { name: 'Alpha' })).toBeInTheDocument();
  });
});

describe('SettingSample', () => {
  it('renders an output with the label and the sample', () => {
    render(<SettingSample label="Example:">31.12.2026</SettingSample>);
    const out = screen.getByRole('status');
    expect(out.tagName).toBe('OUTPUT');
    expect(out).toHaveTextContent('Example: 31.12.2026');
  });
});
