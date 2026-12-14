import { useLiveQuery } from 'dexie-react-hooks';
import { useFormatLocale } from '@/core/i18n/format';
import { localZone } from '@/core/time/placeSearch';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import { t } from '@/strings';
import { KachelnBody, WidgetBody, useWidgetSize } from '@/ui';
import { SkyKachel, useClockSkies, usePlaceScene } from '../components/PlaceSky';
import { listPlaces } from '../repo';
import { placeLine } from '../view';
import styles from '../clock.module.css';

/**
 * The places as tiles: the time large, the name, and "Nacht · morgen · +8 h" as the context line (the day part in
 * words, never colour alone). 2 / 4 / 6 places by size; the minute turns once, nothing ticks in between.
 * The tiles carry no link: the card's title leads to the clock (DESIGN-SPEC §4a).
 * Living scenes (package 5): each tile is the sky of its place's hour over a horizon; "Bilder: Aufgeräumt" or the
 * clock's "Bild zeigen" off keep today's plain tiles (`KachelnBody`), the night places quieter (QA round 7).
 */
export default function ClockWidget() {
  useFormatLocale();
  const at = useMinuteNow();
  const size = useWidgetSize();
  const places = useLiveQuery(listPlaces, []);
  const here = localZone();
  const shown = (places ?? []).slice(0, size === 's' ? 2 : size === 'm' ? 4 : 6);
  const skies = useClockSkies();
  const sceneOf = usePlaceScene();
  return (
    <WidgetBody
      loading={!places}
      isEmpty={places?.length === 0}
      empty={t.clock.widget.empty}
      emptyAction={{ label: t.clock.widget.add, to: '/clock?new=1' }}
    >
      {skies ? (
        <ul className={styles.skyKacheln} data-body="kacheln">
          {shown.map((p) => {
            const line = placeLine(at, p.zone, here);
            const state = `${line.dayPart} · ${line.context}`;
            return (
              <li key={p.id} className={styles.skyKachel} data-band={line.band}>
                <SkyKachel sky={sceneOf(at, p.zone)} textKey={`${line.shown}|${p.label}|${state}`}>
                  {(ref) => (
                    // no inner link: the card's title leads to the clock (DESIGN-SPEC §4a)
                    <div className={styles.skyFace} ref={ref}>
                      <span className={styles.skyValue}>{line.shown}</span>
                      <span className={styles.skyLabel}>{p.label}</span>
                      <span className={styles.skyState}>{state}</span>
                    </div>
                  )}
                </SkyKachel>
              </li>
            );
          })}
        </ul>
      ) : (
        <KachelnBody
          tiles={shown.map((p) => {
            const line = placeLine(at, p.zone, here);
            return {
              key: p.id,
              value: line.shown,
              label: p.label,
              state: `${line.dayPart} · ${line.context}`,
              // without a sky the night places are quieter (QA round 7): Tag/Nacht not by the icon alone
              quiet: line.night,
            };
          })}
        />
      )}
    </WidgetBody>
  );
}
