import { expect, it } from 'vitest';
import { clockSky } from '@/core/scene/sharedSky';
import { panoramaScene, panoramaTextBox, panoramaView } from './pictures';

it('keeps the sun and the moon whole inside the wide panorama, right of the text, at every hour', () => {
  for (const [w, h, phone] of [
    [1240, 240, false],
    [1586, 240, false],
    [412, 168, true],
  ] as const)
    for (let hour = 0; hour < 24; hour++) {
      const sky = clockSky(new Date(2026, 6, 15, hour, 30).getTime(), 'light', false, true);
      const d = panoramaScene(sky, [], [w, h], phone);
      if (!d.body) continue;
      const v = panoramaView([w, h], phone);
      expect(d.body.y - d.body.r, `${hour}:30 ${w}`).toBeGreaterThanOrEqual(v[1]);
      if (!phone) {
        const tb = panoramaTextBox(v);
        expect(d.body.x - d.body.r, `${hour}:30 ${w}`).toBeGreaterThan(tb[0] + tb[2]);
      }
    }
});
