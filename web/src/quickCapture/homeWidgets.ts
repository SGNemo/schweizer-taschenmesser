import { getPlatform } from '@/core/platform';
import { logError } from '@/core/diagnostics/logError';
import { readPrefs } from './device';

/**
 * Android home-screen widgets: keeps the snapshots of „Heute“, „Kalender“ and „Wetter“ current
 * (`core/platform/tauri/widgetSnapshot.ts`, `calendarWidget.ts`, `weatherWidget.ts`); the mail module sends „E-Mail“
 * itself (`modules/mail/homeWidget.ts`). Loaded only on the phone, so these stay out of the other bundles' start.
 */
export function startHomeWidgets(): void {
  const widgets = getPlatform().homeWidgets;
  if (!widgets) return;
  void import('@/core/platform/tauri/widgetSnapshot')
    .then((m) => m.startWidgetSnapshot(widgets, () => readPrefs().widgetTitles))
    .catch(logError('home-widgets'));
  void import('@/core/platform/tauri/calendarWidget')
    .then((m) => m.startCalendarWidget(widgets, () => readPrefs().widgetTitles))
    .catch(logError('home-widgets'));
  void import('@/core/platform/tauri/weatherWidget')
    .then((m) => m.startWeatherWidget(widgets))
    .catch(logError('home-widgets'));
}

/** After the switch changed: send the snapshot again at once (no-op without widgets). */
export function refreshHomeWidgets(): void {
  if (!getPlatform().homeWidgets) return;
  void import('@/core/platform/tauri/widgetSnapshot').then((m) => m.refreshWidgetSnapshot());
  void import('@/core/platform/tauri/calendarWidget').then((m) => m.refreshCalendarWidget());
}
