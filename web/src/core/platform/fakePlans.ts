import type { TweakOption } from './optimize';

/**
 * The power plans of the invented PC (`fakeDisk.ts`), named as a German Windows names them: data
 * Windows reports, not UI text of Nemo (hence listed in `i18n/literal-allowlist.json`).
 */
export const FAKE_PLANS: readonly TweakOption[] = [
  { id: '381b4222-f694-41f0-9685-ff5bb260df2e', label: 'Ausbalanciert' },
  { id: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', label: 'Höchstleistung' },
  { id: 'a1841308-3541-4fab-bc81-f71556f20b4a', label: 'Energiesparmodus' },
];
