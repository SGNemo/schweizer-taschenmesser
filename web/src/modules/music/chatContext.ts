/**
 * `contributions.chatContext`: what plays and was played as context of a chat, read only when the person made the
 * music visible in that chat (and, for an API provider, after the chat's preview). Read-only: it reads the media
 * connector on request like the music page does and never controls the player. Only what the person switched on for
 * the connection goes in: "Anzeigen" = what plays now, "Verlauf" = the last songs, "Playlists" = the playlist names.
 * No ids, links or covers. The lines are model-facing data in German, like the rest of the chat's lookups
 * (`core/ai/access`).
 */
import { createContext } from '@/core/connectors/context';
import { connectors } from '@/core/connectors/registry';
import { loadStatus } from '@/core/connectors/state';
import type {
  ConnectorContext,
  MediaItem,
  NowPlaying,
  NowPlayingSource,
  Playlist,
} from '@/core/connectors/types';
import type { ChatContextSource } from '@/core/modules/types';

/** Last songs and playlists listed. */
export const RECENT_SHOWN = 8;
export const PLAYLISTS_SHOWN = 15;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

export const NOT_CONNECTED =
  'Musik: keine Verbindung zu einem Musikdienst (Einstellungen → Verbindungen).';

export interface MusicParts {
  /** `null` = the reading is switched off; `undefined` = nothing plays. */
  now: NowPlaying | undefined | null;
  recent: readonly MediaItem[] | null;
  playlists: readonly Playlist[] | null;
}

/** The text of what was read: pure, so the budget rule is testable without the connector. */
export function musicText(parts: MusicParts, budget: number): { text: string; dropped?: string } {
  const lines: string[] = [];
  if (parts.now !== null) {
    lines.push(
      parts.now
        ? `${parts.now.playing ? 'Läuft gerade' : 'Pausiert'}: ${oneLine(parts.now.title)} – ${oneLine(parts.now.artist)}${
            parts.now.album ? ` (${oneLine(parts.now.album)})` : ''
          }`
        : 'Läuft gerade: nichts',
    );
  }
  if (parts.recent !== null && parts.recent.length > 0) {
    lines.push('Zuletzt gespielt:');
    for (const s of parts.recent.slice(0, RECENT_SHOWN)) {
      lines.push(`- ${oneLine(s.name)}${s.subtitle ? ` – ${oneLine(s.subtitle)}` : ''}`);
    }
  }
  if (parts.playlists !== null && parts.playlists.length > 0) {
    const shown = parts.playlists.slice(0, PLAYLISTS_SHOWN).map((p) => oneLine(p.name));
    const more = parts.playlists.length - shown.length;
    lines.push(`Playlists: ${shown.join(' · ')}${more > 0 ? ` (+ ${more} weitere)` : ''}`);
  }
  if (lines.length === 0)
    lines.push('Musik: in der Verbindung ist nichts zum Lesen eingeschaltet.');
  let dropped = 0;
  while (lines.join('\n').length > budget && lines.length > 1) {
    lines.pop();
    dropped++;
  }
  const text = lines.join('\n').slice(0, Math.max(0, budget));
  return dropped > 0 ? { text, dropped: `${dropped} Zeilen` } : { text };
}

/** One reading; a failure leaves that part out rather than failing the whole context. */
async function read<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch {
    return null;
  }
}

export async function readMusic(
  source: NowPlayingSource,
  ctx: ConnectorContext,
  features: readonly string[],
): Promise<MusicParts> {
  const [now, recent, playlists] = await Promise.all([
    features.includes('show') ? read(() => source.read(ctx)) : Promise.resolve(null),
    features.includes('history') && source.recent
      ? read(() => source.recent!(ctx))
      : Promise.resolve(null),
    features.includes('playlists') && source.playlists
      ? read(() => source.playlists!(ctx))
      : Promise.resolve(null),
  ]);
  return { now, recent, playlists };
}

const chatSource: ChatContextSource = {
  async build({ budget }) {
    const def = connectors.find((c) => c.nowPlaying);
    if (!def?.nowPlaying) return { text: NOT_CONNECTED };
    const status = await loadStatus(def.id);
    if (status.state === 'disconnected' || status.state === 'expired') {
      return { text: NOT_CONNECTED };
    }
    const parts = await readMusic(def.nowPlaying, createContext(def), status.features);
    return musicText(parts, budget);
  },
};

export default chatSource;
