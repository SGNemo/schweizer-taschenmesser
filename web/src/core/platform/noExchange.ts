import type { ExchangeService } from './types';

const unsupported = () => Promise.reject(new Error('unsupported'));

/** Where there is no home-network channel (the browser): nothing to send or receive. */
export const noExchange: ExchangeService = {
  side: null,
  status: unsupported,
  send: unsupported,
  take: async () => ({ items: [], answers: [] }),
  confirm: async () => undefined,
  setEnabled: unsupported,
  setDevice: unsupported,
  onChanged: () => () => undefined,
  open: unsupported,
  files: async () => [],
  onFile: () => () => undefined,
  sendFile: unsupported,
  pickFiles: unsupported,
  sendShared: unsupported,
  dropFiles: () => false,
  dragStarted: async () => undefined,
  onDropped: () => () => undefined,
  answerFiles: unsupported,
  withdrawFile: unsupported,
  forgetFiles: unsupported,
  resendFile: unsupported,
  openFile: unsupported,
  revealFile: unsupported,
  readFile: unsupported,
  shareFile: unsupported,
  saveFileAs: unsupported,
  thumbnail: async () => null,
  folder: unsupported,
  chooseFolder: unsupported,
  resetFolder: unsupported,
  revealFolder: unsupported,
};
