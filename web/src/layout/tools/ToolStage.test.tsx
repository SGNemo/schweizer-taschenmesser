// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allTools } from '@/core/tools/registry';
import { t } from '@/strings';
import { ToolStage } from './ToolStage';

vi.mock('./lazyTools', () => ({ ToolBody: () => <p>tool body</p> }));

const tool = allTools.find((x) => x.id === 'calc')!;
afterEach(cleanup);

describe('ToolStage pin button', () => {
  it('has no pin button without the pin prop', () => {
    render(<ToolStage tool={tool} />);
    expect(screen.queryByTestId('tool-pin')).toBeNull();
  });

  it('shows "pin" with no data-pinned while unpinned, and "unpin" with it while pinned', () => {
    const { rerender } = render(
      <ToolStage tool={tool} pin={{ pinned: false, onToggle: vi.fn() }} />,
    );
    const button = screen.getByTestId('tool-pin');
    expect(button).toHaveTextContent(t.tools.pin.add);
    expect(button).not.toHaveAttribute('data-pinned');
    rerender(<ToolStage tool={tool} pin={{ pinned: true, onToggle: vi.fn() }} />);
    expect(screen.getByTestId('tool-pin')).toHaveTextContent(t.tools.pin.remove);
    expect(screen.getByTestId('tool-pin')).toHaveAttribute('data-pinned');
  });

  it('a click toggles: the callback runs and the button follows the new state', () => {
    const onToggle = vi.fn();
    function Host() {
      const [pinned, setPinned] = useState(false);
      return (
        <ToolStage
          tool={tool}
          pin={{
            pinned,
            onToggle: () => {
              onToggle();
              setPinned(!pinned);
            },
          }}
        />
      );
    }
    render(<Host />);
    fireEvent.click(screen.getByTestId('tool-pin'));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('tool-pin')).toHaveAttribute('data-pinned');
    fireEvent.click(screen.getByTestId('tool-pin'));
    expect(screen.getByTestId('tool-pin')).not.toHaveAttribute('data-pinned');
  });
});
