import { useEffect, useState } from 'react';
import type { SceneTheme } from '@/core/weather/scene';
import { PICTURES, type PicturesChoice } from '@/stores/ui';

export interface SceneEnv {
  theme: SceneTheme;
  /** "Ruhig" (`data-color="calm"`) or "Modulfarben: Aus" (`data-module-colors="off"`): the grey scene. */
  calm: boolean;
  /**
   * The setting "Bilder" (package 0, `<html data-pictures>`): `tidy` shows no picture anywhere, `subtle` signs and sky
   * tiles but no scene, `playful` everything. The weather's own scene does not read it (it is the built exception).
   */
  pictures: PicturesChoice;
}

const picturesOf = (v: string | undefined): PicturesChoice =>
  (PICTURES as readonly string[]).includes(v ?? '') ? (v as PicturesChoice) : 'playful';

function read(): SceneEnv {
  if (typeof document === 'undefined') return { theme: 'light', calm: false, pictures: 'playful' };
  const d = document.documentElement.dataset;
  const dark =
    d.theme === 'dark' ||
    (d.theme !== 'light' &&
      typeof matchMedia === 'function' &&
      matchMedia('(prefers-color-scheme: dark)').matches);
  return {
    theme: dark ? 'dark' : 'light',
    calm: d.color === 'calm' || d.moduleColors === 'off',
    pictures: picturesOf(d.pictures),
  };
}

/** The theme, colour mode and "Bilder" the scene is drawn for; follows the system setting and the app's switches. */
export function useSceneEnv(): SceneEnv {
  const [env, setEnv] = useState(read);
  useEffect(() => {
    const update = () =>
      setEnv((prev) => {
        const next = read();
        return next.theme === prev.theme &&
          next.calm === prev.calm &&
          next.pictures === prev.pictures
          ? prev
          : next;
      });
    const mq =
      typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : undefined;
    mq?.addEventListener('change', update);
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-color', 'data-module-colors', 'data-pictures'],
    });
    update();
    return () => {
      mq?.removeEventListener('change', update);
      obs.disconnect();
    };
  }, []);
  return env;
}
