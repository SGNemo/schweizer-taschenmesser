import { Channel, invoke } from '@tauri-apps/api/core';
import type {
  CareHealth,
  ClockState,
  GraphicsDriver,
  RamSpeed,
  CareTools,
  DisplayModes,
  CareHistory,
  OptRead,
  CleanupProgress,
  CleanupResult,
  OptimizeService,
  StartupItem,
  TweakReset,
  TweakState,
} from '../optimize';

type CleanupEvent = ({ event: 'progress' } & CleanupProgress) | ({ event: 'done' } & CleanupResult);

/** The webview's user agent names the system; the native side refuses Windows tools elsewhere anyway. */
const isWindows = (): boolean =>
  typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent);

/** Bridge to `src-tauri/src/optimize.rs` and the clean-up commands of `disk.rs`. */
export function createOptimize(): OptimizeService {
  const call = async <T>(cmd: string, args?: Record<string, unknown>): Promise<T> => {
    try {
      return await invoke<T>(cmd, args);
    } catch (e) {
      throw new Error(typeof e === 'string' ? e : 'error', { cause: e });
    }
  };
  return {
    windows: isWindows(),
    async cleanupScan(onProgress) {
      const channel = new Channel<CleanupEvent>();
      const result = new Promise<CleanupResult>((resolve) => {
        channel.onmessage = (msg) => {
          if (msg.event === 'progress') onProgress(msg);
          else resolve({ places: msg.places, cancelled: msg.cancelled });
        };
      });
      await call('disk_cleanup_scan', { onEvent: channel });
      return result;
    },
    cancelCleanup: () => call('disk_cleanup_cancel'),
    history: () => call<CareHistory>('disk_care_history'),
    health: () => call<CareHealth>('disk_care_health'),
    undo: (id) => call('disk_care_undo', { id }),
    openTool: (tool) => call('disk_care_open_tool', { tool }),
    startupList: () => call<StartupItem[]>('disk_startup_list'),
    setStartup: (id, enabled) => call<number | null>('disk_startup_set', { id, enabled }),
    tweaks: () => call<TweakState[]>('disk_tweaks_list'),
    setTweak: (id, target, profile) =>
      call<number | null>('disk_tweak_set', profile ? { id, target, profile } : { id, target }),
    resetTweaks: () => call<TweakReset>('disk_tweaks_reset_all'),
    careTools: () => call<CareTools>('disk_care_tools'),
    displayModes: () => call<DisplayModes | null>('disk_display_modes'),
    hasBattery: () => call<boolean | null>('disk_has_battery'),
    reads: () => call<OptRead[]>('disk_opt_reads'),
    ramSpeed: () => call<RamSpeed | null>('disk_opt_ram_speed'),
    graphicsDriver: () => call<GraphicsDriver | null>('disk_opt_driver'),
    processorClock: () => call<ClockState | null>('disk_opt_clock'),
  };
}
