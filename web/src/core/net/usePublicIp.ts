import { useState } from 'react';
import { getPlatform } from '@/core/platform';

/** The lookup service; the note beside every button names it. */
const PUBLIC_IP_URL = 'https://api.ipify.org?format=json';

/** What the lookup service answers; anything else counts as a failure. */
export function parsePublicIp(body: unknown): string | null {
  const ip = (body as { ip?: unknown } | null)?.ip;
  return typeof ip === 'string' && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null;
}

interface PublicIpState {
  ip?: string;
  failed?: boolean;
  busy?: boolean;
}

/** Your public address, only on a click (one request to the service named beside the button); never stored. */
export function usePublicIp(): PublicIpState & { lookup: () => Promise<void> } {
  const [state, setState] = useState<PublicIpState>({});
  async function lookup() {
    setState({ busy: true });
    try {
      const res = await getPlatform().fetch(PUBLIC_IP_URL);
      const ip = res.ok ? parsePublicIp(await res.json()) : null;
      setState(ip ? { ip } : { failed: true });
    } catch {
      setState({ failed: true });
    }
  }
  return { ...state, lookup };
}
