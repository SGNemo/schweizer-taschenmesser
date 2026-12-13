/** Stands in for `virtual:pwa-register/react` in native builds, which have no service worker. */
export function useRegisterSW(_options?: {
  onRegisteredSW?: (url: string, registration: ServiceWorkerRegistration | undefined) => void;
}) {
  return {
    needRefresh: [false, () => undefined] as const,
    offlineReady: [false, () => undefined] as const,
    updateServiceWorker: async (_reload?: boolean) => undefined,
  };
}
