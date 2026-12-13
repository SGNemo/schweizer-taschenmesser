import { useEffect, useState } from 'react';
import { getPlatform } from '@/core/platform';
import { formatUptime } from '@/core/i18n/format';
import { percentOf } from '../system';
import { usePhoneBattery } from '../useLive';
import { tDevice } from '@/strings.device';

/**
 * The widget's core numbers in one line: memory and uptime on the PC, the battery on the phone. The PC is read once
 * when the widget mounts and again when the window shows after being hidden – never polled (the page does the live
 * part). Nothing else is read; the browser has no line.
 */
export function useCoreFacts(): string | null {
  const platform = getPlatform();
  const pc = platform.kind === 'desktop' && platform.system.supported;
  const phone = platform.kind === 'android';
  const battery = usePhoneBattery(phone);
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    if (!pc) return;
    let alive = true;
    const read = () => {
      if (document.hidden) return;
      platform.system.info().then(
        (info) => {
          if (!alive) return;
          setLine(
            [
              tDevice.widget.memory(percentOf(info.memory.usedBytes, info.memory.totalBytes)),
              tDevice.widget.uptime(formatUptime(info.uptimeSecs)),
            ].join(' · '),
          );
        },
        () => undefined,
      );
    };
    read();
    document.addEventListener('visibilitychange', read);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', read);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one platform per session (`pc`)
  }, [pc]);
  if (phone)
    return battery
      ? [tDevice.widget.battery(battery.percent), battery.charging ? tDevice.widget.charging : '']
          .filter(Boolean)
          .join(' · ')
      : null;
  return line;
}
