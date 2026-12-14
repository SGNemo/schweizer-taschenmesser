import { defaultScene, type Cond, type Phase, type SceneState } from '@/core/weather/scene';
import { asShared } from '@/core/scene/sharedSky';

const PHASES: readonly Phase[] = ['night', 'dawn', 'golden', 'day', 'dusk'];
const CONDS: readonly Cond[] = [
  'clear',
  'partly',
  'overcast',
  'fog',
  'drizzle',
  'rain',
  'freezingRain',
  'snow',
  'showers',
  'snowShowers',
  'thunder',
  'thunderHail',
];

/**
 * A grid of shared skies for the kit's tests and every module package's (ceilings, contrast, "time alone"): each
 * phase × condition × wind, in both themes, with the heaviest intensity, snow on the ground in winter and a moon at
 * night – as the shared sky gives them (full level, still, no sky event).
 */
export function skyGrid(): SceneState[] {
  const out: SceneState[] = [];
  for (const theme of ['light', 'dark'] as const)
    for (const phase of PHASES)
      for (const cond of CONDS)
        for (const wind of [0, 3] as const) {
          const winter = cond === 'snow' || cond === 'snowShowers';
          out.push(
            asShared({
              ...defaultScene(theme, winter ? 1 : 7),
              phase,
              cond,
              wind,
              intensity: 3,
              cover: cond === 'overcast' ? 4 : cond === 'clear' ? 0 : 3,
              thunder: cond.startsWith('thunder') ? 3 : 0,
              fog: cond === 'fog' ? 2 : 0,
              snowCover: winter ? 3 : 0,
              body: phase === 'night' ? { kind: 'moon', t: 0.4, alt: 30 } : { kind: 'sun', t: 0.5 },
              mode: 'clear',
              moon: { illum: 0.7, tilt: -90, size: 1 },
            }),
          );
        }
  return out;
}
