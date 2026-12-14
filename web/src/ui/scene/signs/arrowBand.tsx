import { f, O1, S1, SignSvg, unit } from './draw';
import type { Sign, SignValue } from './types';

/* The band of the identity block `ArrowBand` (`ui/identity/blocks.tsx`, `.arrowProgress`: a track with an arrow tip,
   filled from the left), drawn at 32 px: from x 2 to 30, the tip from 24, 11 high. */
const L = 2;
const TIP = 24;
const R = 30;
const TOP = 10.5;
const BOTTOM = 21.5;
const MID = (TOP + BOTTOM) / 2;
const TRACK = `M${L},${TOP}H${TIP}L${R},${MID}L${TIP},${BOTTOM}H${L}Z`;

/** The filled part up to `v` (0…1) of the band's length, the tip cut straight where the fill ends. */
function fillPath(v: number): string {
  const x = L + v * (R - L);
  if (x <= TIP) return `M${L},${TOP}H${f(x)}V${BOTTOM}H${L}Z`;
  const dy = f(((BOTTOM - TOP) / 2) * ((R - x) / (R - TIP)));
  return `M${L},${TOP}H${TIP}L${f(x)},${f(MID - dy)}V${f(MID + dy)}L${TIP},${BOTTOM}H${L}Z`;
}

/**
 * Sign `arrowBand` – Laufende Downloads: the arrow band in a 1.5 px outline, filled in the main tone from the left up
 * to the share done of the running downloads (`downloads/lib/format.ts` `signShare`); nothing running (`null`) = the
 * outline alone.
 */
export const arrowBand: Sign = {
  render: (value: SignValue) => {
    const v = typeof value === 'number' ? unit(value) : 0;
    return (
      <SignSvg name="arrowBand">
        <path data-part="track" {...O1} strokeLinejoin="round" d={TRACK} />
        {v * (R - L) >= 0.5 ? <path data-part="fill" {...S1} d={fillPath(v)} /> : null}
      </SignSvg>
    );
  },
};
