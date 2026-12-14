// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { headMark } from './headMark';

afterEach(cleanup);
const mark = <span data-testid="signature-mark" />;

it('keeps the grey mark for a scene card or a card without a picture', () => {
  for (const kind of ['none', 'scene'] as const) {
    const r = render(<>{headMark(kind, 'x:a', mark)}</>);
    expect(screen.getByTestId('signature-mark')).toBeInTheDocument();
    r.unmount();
  }
});

it("puts the sign in the mark's place for a card of kind sign (the mark is its fallback)", () => {
  // a widget the kit does not know draws no sign: the mark stays, nothing jumps
  render(<>{headMark('sign', 'nobody:none', mark)}</>);
  expect(screen.getByTestId('signature-mark')).toBeInTheDocument();
  expect(screen.queryByTestId('card-sign')).toBeNull();
});
