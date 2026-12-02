import type { WidgetSetupStep } from '@/core/modules/types';
import { useWeatherSettings } from '@/core/weather/settings';
import { tWeatherPage } from '@/strings.weatherPage';

/** `WidgetDef.setup` of the weather card: not set up while no place is chosen (the widget's own empty state). */
export default function useWeatherSetup(): WidgetSetupStep | null | undefined {
  const tp = tWeatherPage.use();
  const [settings] = useWeatherSettings();
  if (!settings) return undefined;
  return settings.place === '' ? { action: tp.widgetAction, to: '/weather' } : null;
}
