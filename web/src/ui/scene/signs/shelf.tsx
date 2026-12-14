import { Fragment } from 'react';
import { f, O1, S1, SignSvg } from './draw';
import type { Sign, SignValue } from './types';

const BOARDS = [10.6, 19.6, 28.6] as const;

/**
 * Sign `shelf` – Vorräte (`mockups/signs.js` `pantry`): a shelf of three boards, top to bottom the three places with
 * the most items, 0–3 jars each in the main tone = the stocked share in thirds; a board without a jar is an outline,
 * never a gap marker. Value: three jar counts (`pantry/logic.ts` `shelfJars`); `null` = the empty shelf.
 */
export const shelf: Sign = {
  render: (value: SignValue) => {
    const list = Array.isArray(value) ? value : [];
    return (
      <SignSvg name="shelf">
        <path data-part="sides" {...O1} strokeLinecap="round" d="M3.75,3V30.5M28.25,3V30.5" />
        {BOARDS.map((by, b) => {
          const raw = list[b];
          const n =
            typeof raw === 'number' && Number.isFinite(raw)
              ? Math.max(0, Math.min(3, Math.round(raw)))
              : 0;
          return (
            <Fragment key={b}>
              {Array.from({ length: n }, (_, j) => {
                const x = 6.6 + j * 6.6;
                return (
                  <Fragment key={j}>
                    <rect
                      data-part="jar"
                      {...S1}
                      x={f(x)}
                      y={f(by - 5.4)}
                      width={5}
                      height={5.4}
                      rx={1.1}
                    />
                    <rect
                      data-part="lid"
                      {...S1}
                      x={f(x + 0.9)}
                      y={f(by - 7)}
                      width={3.2}
                      height={1.2}
                      rx={0.4}
                    />
                  </Fragment>
                );
              })}
              {n ? (
                <rect data-part="board" {...S1} x={3} y={by} width={26} height={1.9} rx={0.6} />
              ) : (
                <rect
                  data-part="board-empty"
                  {...O1}
                  x={3.75}
                  y={f(by + 0.2)}
                  width={24.5}
                  height={1.5}
                  rx={0.6}
                />
              )}
            </Fragment>
          );
        })}
      </SignSvg>
    );
  },
};
