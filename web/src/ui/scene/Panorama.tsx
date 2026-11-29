import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useModuleStates } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import { useSharedSky } from '@/core/scene/sharedSky';
import { useUiStore } from '@/stores/ui';
import { pictureGate } from './gate';
import { panoramaScene, rgbHex, type PanoramaPart } from './pictures';
import { SceneSvg } from './SceneSvg';
import { spotOf, type SpotId, type SpotVars } from './spots';
import { usePicturesHeld } from './hold';
import { useArrival } from './useArrival';
import { useBox } from './useBox';
import { useNear } from './useNear';
import { scenePictures, skyPictures, usePictureVars, type PictureWidget } from './usePictureVars';
import { useSceneEnv } from './useSceneEnv';
import styles from './scene.module.css';

/** Runs one module picture's vars hook and hands the result up. */
function Asker({ pw, onVars }: { pw: PictureWidget; onVars: (key: string, v: unknown) => void }) {
  const { vars, probe } = usePictureVars(pw.key, true);
  useEffect(() => onVars(pw.key, vars), [onVars, pw.key, vars]);
  return <>{probe}</>;
}

export interface PanoramaProps {
  /** The phone's form: the landscape's right part at scale 0.52, no text on it. */
  phone?: boolean;
  className?: string;
  /** The head's text (desktop only): it stands on the quiet third at the left. */
  children?: ReactNode;
}

/**
 * The panorama "Mein Tag" (CONCEPT-HOME §3): the landscape under the shared sky in one `<svg>`, with every enabled
 * module's things at their spot – asked of every step-2 picture whether or not its card is on the page; a module with
 * "Bild zeigen" off leaves it. Only under "Verspielt". With package 1's stubs it is the plain landscape. A change
 * of a module's vars arrives here as in its card (the same `useArrival`).
 */
export function Panorama({ phone = false, className, children }: PanoramaProps) {
  const ref = useRef<HTMLDivElement>(null);
  const env = useSceneEnv();
  const on = pictureGate(env.pictures).panorama;
  const states = useModuleStates();
  const off = useUiStore((s) => s.picturesOffList);
  const shownManifests = useMemo(
    () => (on ? availableManifests().filter((m) => states?.[m.id] && !off.includes(m.id)) : []),
    [on, states, off],
  );
  const asked = useMemo(() => scenePictures(shownManifests), [shownManifests]);
  // sky scenes (music's aurora): a colour for the panorama's sky, never a celebration
  const skies = useMemo(() => skyPictures(shownManifests), [shownManifests]);
  const [got, setGot] = useState<Record<string, unknown>>({});
  const onVars = useCallback(
    (key: string, v: unknown) => setGot((g) => (g[key] === v ? g : { ...g, [key]: v })),
    [],
  );
  const box = useBox(ref, on);
  const near = useNear(ref, on);
  // decoration: the head's text paints first, the picture follows in the next frame into its reserved box (A11Y §4)
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    if (!on) return;
    const id = requestAnimationFrame(() => setPainted(true));
    return () => cancelAnimationFrame(id);
  }, [on]);
  const sky = useSharedSky();
  const current = useMemo(() => {
    const m: Record<string, SpotVars> = {};
    for (const pw of asked) {
      const v = got[pw.key];
      if (v != null && typeof v === 'object') m[pw.key] = v as SpotVars;
    }
    return m;
  }, [asked, got]);
  const aurora = useMemo(() => {
    for (const pw of skies) {
      const v = got[pw.key] as { aurora?: unknown } | null | undefined;
      if (v && Array.isArray(v.aurora)) {
        const hex = rgbHex(v.aurora as number[]);
        if (hex) return hex;
      }
    }
    return undefined;
  }, [skies, got]);
  const { prev, celebrating, end, settle, acted } = useArrival(
    current,
    on && near && box.w > 0,
    asked.map((pw) => pw.manifest.id),
  );
  // drawn one frame after the head's text (`painted`), and only near the viewport
  // and not while the overview builds up (`hold.ts`): its box is reserved, it follows once the page stands
  const held = usePicturesHeld();
  const visible = on && painted && !held && near && box.w > 0;
  const fresh = useMemo(() => {
    if (!visible) return null;
    const parts: PanoramaPart[] = asked.flatMap((pw) => {
      const spot = spotOf(pw.picture.spot);
      const vars = current[pw.key];
      return spot && vars
        ? [
            {
              id: pw.picture.spot as SpotId,
              spot,
              vars,
              // one thing per act: only the part of the module acted on arrives, never one changed by a sync
              prev: acted.includes(pw.manifest.id) ? prev?.[pw.key] : undefined,
            },
          ]
        : [];
    });
    return panoramaScene(sky, parts, [box.w, box.h], phone, 'pano', aurora);
  }, [visible, asked, current, prev, acted, sky, box.w, box.h, phone, aurora]);
  // away from the viewport the last drawing stays: no redraw while hidden (CONCEPT-KIT §6, package 1b)
  const [kept, setKept] = useState<ReturnType<typeof panoramaScene> | null>(null);
  // compared by content: the same picture drawn again keeps the kept object (no state change, no loop)
  if (
    fresh &&
    (fresh.inner !== kept?.inner ||
      fresh.viewBox !== kept.viewBox ||
      JSON.stringify(fresh.vars) !== JSON.stringify(kept.vars))
  )
    setKept(fresh);
  const drawn = on ? (fresh ?? (near ? null : kept)) : null;
  settle(drawn?.inner);
  // off ("Dezent", "Aufgeräumt"): the head's text alone, never lost with the picture
  if (!on) return children ? <>{children}</> : null;
  return (
    <div
      ref={ref}
      className={`${styles.picture} ${sky.calm ? styles.calm : ''} ${celebrating ? styles.celebrate : ''} ${className ?? ''}`}
      data-testid="panorama"
      data-ink={drawn?.ink}
    >
      {(held ? [] : [...asked, ...skies]).map((pw) => (
        <Asker key={pw.key} pw={pw} onVars={onVars} />
      ))}
      {drawn ? <SceneSvg className={styles.svg} drawn={drawn} onAnimationEnd={end} /> : null}
      {phone ? null : children}
    </div>
  );
}
