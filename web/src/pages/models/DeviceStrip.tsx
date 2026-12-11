import { deviceMemoryBytes } from '@/core/ai/local/device';
import type { DeviceFacts } from '@/core/ai/local/fit';
import type { LocalModelStatus } from '@/core/platform/localModel';
import { tAi } from '@/strings.ai';
import { Icon } from '@/ui';
import { gib } from './format';
import styles from './ModelsHub.module.css';

/** "Dieses Gerät": RAM · GPU · free space; what cannot be read is left out, and then said once. */
export function DeviceStrip({
  facts,
  status,
}: {
  facts: DeviceFacts | undefined;
  status: LocalModelStatus | undefined;
}) {
  const d = tAi.models.device;
  const gpu = status?.devices.find((x) => x.gpu);
  const gpuBytes = gpu ? deviceMemoryBytes(gpu) : undefined;
  const gpuKnown = (status?.devices.length ?? 0) > 0;
  const free = status?.freeBytes;
  const ram = facts?.ramBytes;
  return (
    <section className={styles.device} aria-labelledby="models-device" data-testid="models-device">
      <h2 id="models-device" className={styles.deviceTitle}>
        {d.title}
      </h2>
      <ul className={styles.facts}>
        {ram !== undefined ? (
          <li>
            <Icon name="memory" size={16} />
            {d.ram(gib(ram, 0))}
          </li>
        ) : null}
        {gpuKnown ? (
          <li>
            <Icon name="monitor" size={16} />
            {gpu
              ? gpuBytes !== undefined
                ? d.gpu(gpu.description || gpu.name, gib(gpuBytes, 0))
                : d.gpuNoMemory(gpu.description || gpu.name)
              : d.gpuNone}
          </li>
        ) : null}
        {free !== undefined ? (
          <li>
            <Icon name="disk" size={16} />
            {d.free(gib(free, 0))}
          </li>
        ) : null}
      </ul>
      {ram === undefined ? <p className={styles.muted}>{d.unknown}</p> : null}
    </section>
  );
}
