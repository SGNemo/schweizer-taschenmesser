import { invoke } from '@tauri-apps/api/core';
import type { HomeWidgetsService } from '../types';

/**
 * Android: the `home-widgets` plugin (`src-tauri/plugins/home-widgets`) keeps the snapshots of „Heute“ and „Wetter“ in the
 * app's private preferences and redraws the placed widgets. Only the worded lines cross; the plugin cuts them again.
 */
export function createHomeWidgets(): HomeWidgetsService {
  return {
    setToday: (today) => invoke<void>('plugin:home-widgets|set_today', { request: today }),
    setWeather: (weather) => invoke<void>('plugin:home-widgets|set_weather', { request: weather }),
  };
}
