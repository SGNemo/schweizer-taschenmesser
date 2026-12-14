import { KennzahlBody, type KennzahlTrend } from './KennzahlBody';
import { WidgetBody, type WidgetEmpty } from './WidgetBody';

export type KpiTrend = KennzahlTrend;

/**
 * KPI widget: `WidgetBody` (loading, empty state) around the `kennzahl` shape (`KennzahlBody`): one big number with
 * unit, a context line ("897,89 € · 2 überfällig"), an optional trend and (size l) a sparkline.
 */
export function KpiWidget({
  loading,
  value,
  unit,
  label,
  context,
  trend,
  series,
  seriesLabel,
  figure,
  ...emptyProps
}: WidgetEmpty & {
  loading: boolean;
  /** Formatted number; `undefined` renders the empty state. */
  value?: string;
  unit?: string;
  /** Small caption above the number ("Kontostand"). */
  label?: string;
  /**
   * The context line under the figure. Optional here only because existing widgets compute it in the same
   * branch as the value; a new widget builds on `KennzahlBody`, where it is required.
   */
  context?: string;
  trend?: KpiTrend;
  series?: readonly number[];
  seriesLabel?: string;
  /** `secondary`: the smaller figure (`--text-xl` 600), for a card that stands second to another. */
  figure?: 'secondary';
}) {
  return (
    <WidgetBody loading={loading} isEmpty={value === undefined} {...emptyProps}>
      {value !== undefined ? (
        <KennzahlBody
          value={value}
          unit={unit}
          label={label}
          context={context ?? ''}
          trend={trend}
          series={series}
          seriesLabel={seriesLabel}
          figure={figure}
        />
      ) : null}
    </WidgetBody>
  );
}
