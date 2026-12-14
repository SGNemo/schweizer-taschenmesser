import { repairProviderModels } from './providerChoice';

/** At start (module on): repairs stored provider/model pairs that can only fail (providerChoice.ts). */
export default function start(): void {
  void repairProviderModels().catch(() => undefined);
}
