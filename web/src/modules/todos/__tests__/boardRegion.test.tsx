// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BoardView } from '../components/BoardView';
import { tTodos } from '@/strings.todos';

afterEach(cleanup);

describe('ToDos board (H16)', () => {
  it('its sideways scroll area is a named region the keyboard can reach (axe scrollable-region-focusable)', () => {
    render(
      <BoardView
        tasks={[]}
        day="2026-11-16"
        onOpen={() => {}}
        onMove={() => {}}
        onTomorrow={() => {}}
      />,
    );
    const board = screen.getByRole('region', { name: tTodos.board.label });
    expect(board).toBe(screen.getByTestId('todos-board'));
    expect(board.getAttribute('tabindex')).toBe('0');
  });
});
