import { f, O1, S1, SignSvg, unit } from './draw';
import type { Sign, SignValue } from './types';

/**
 * Sign `weekBars` – Wochenlast (`mockups/signs.js` `planner`): seven bars of the planner band's week in the main tone,
 * height = the day's load 0…1; a day without load keeps a 1.5 px outline stub so the week still reads as seven; today
 * is a dot under its bar (never red). Value: seven loads, then today's index when today is in the week (no dot
 * without it; `planner/weekLoad.ts`); `null` = the empty week.
 */
export const weekBars: Sign = {
  render: (value: SignValue) => {
    const list = Array.isArray(value) ? value : [];
    const loads = Array.from({ length: 7 }, (_, i) => unit(list[i]));
    const raw = list[7];
    const today = typeof raw === 'number' && raw >= 0 && raw <= 6 ? Math.round(raw) : undefined;
    return (
      <SignSvg name="weekBars">
        {loads.map((v, i) => {
          const x = 2.4 + i * 3.95;
          const h = v * 21;
          return h >= 1.5 ? (
            <rect
              key={i}
              data-part="bar"
              {...S1}
              x={f(x)}
              y={f(25 - h)}
              width={3}
              height={f(h)}
              rx={0.8}
            />
          ) : (
            <rect
              key={i}
              data-part="stub"
              {...O1}
              x={f(x + 0.75)}
              y={22.75}
              width={1.5}
              height={1.5}
              rx={0.3}
            />
          );
        })}
        {today !== undefined ? (
          <circle data-part="today" {...S1} cx={f(3.9 + today * 3.95)} cy={29.2} r={1.7} />
        ) : null}
      </SignSvg>
    );
  },
};
