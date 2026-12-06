import { defineBundle } from '@/core/i18n/bundle';

/**
 * The line in a global key's settings field when the shell could not register the stored key by
 * itself (app start): the key does nothing until it is changed or the other program lets go.
 */
export const tHotkeyStart = defineBundle(
  {
    taken: (keys: string) =>
      `${keys} ist schon von einem anderen Programm belegt und wirkt deshalb gerade nicht. Wähle ein anderes Kürzel oder beende das andere Programm und starte Nemo neu.`,
    failed: (keys: string) =>
      `${keys} konnte beim Start nicht eingerichtet werden und wirkt deshalb gerade nicht. Wähle ein anderes Kürzel oder starte Nemo neu.`,
  },
  {
    en: {
      taken: (keys: string) =>
        `${keys} is already used by another program, so it does nothing right now. Choose another key or quit the other program and restart Nemo.`,
      failed: (keys: string) =>
        `${keys} could not be set up at start, so it does nothing right now. Choose another key or restart Nemo.`,
    },
  },
);
