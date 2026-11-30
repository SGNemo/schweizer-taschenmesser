import type { Rgb } from '@/ui/identity';

/** What the aurora reads of the player: whether something plays. Title, artist and progress never reach it. */
export interface AuroraSource {
  playing: boolean;
}

const hex = (n: number): string =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');

/**
 * The aurora's tone (living scenes, package 7, modules/extras.md): the cover's tone (`useCoverTone`, as the head
 * uses it) as `#rrggbb` while something plays; nothing playing, paused, or a cover without a tone: none – the plain
 * sky tile. The tone is a colour, never the cover itself.
 */
export function auroraOf(
  current: AuroraSource | undefined,
  tone: Rgb | undefined,
): string | undefined {
  if (!current?.playing || !tone) return undefined;
  return `#${hex(tone.r)}${hex(tone.g)}${hex(tone.b)}`;
}

/** The panorama's vars (`picture.vars`): the cover's tone as three numbers while something plays, else `null`. */
export type AuroraVars = { readonly aurora: readonly [number, number, number] } | null;

/**
 * The aurora in the panorama's sky (living scenes, package 7b): the same tone as the card's, as `[r, g, b]` – vars
 * carry numbers, never text; the kit turns them into a colour. Nothing playing, paused, not connected or no tone: none.
 */
export function auroraVars(current: AuroraSource | undefined, tone: Rgb | undefined): AuroraVars {
  if (!current?.playing || !tone) return null;
  const c = (n: number): number => Math.max(0, Math.min(255, Math.round(n)));
  return { aurora: [c(tone.r), c(tone.g), c(tone.b)] };
}

/**
 * The sky of the music card (maintainer 2026-11-29: "der Mond muss nicht zu sehen sein, nur Himmel mit Sternen"):
 * never the moon, by day or by night; a dark sky shows its stars, the aurora stays while music plays.
 */
export const MUSIC_SKY = { moon: false, stars: true } as const;
