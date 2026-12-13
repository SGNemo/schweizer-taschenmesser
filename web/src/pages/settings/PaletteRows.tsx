import { PALETTES, usePaletteStore, type PaletteId } from '@/core/supporter/palette';
import { useSupporter } from '@/core/supporter';
import { t } from '@/strings';
import { Icon, SettingRow, Switch } from '@/ui';
import styles from './PaletteRows.module.css';

/**
 * Supporter colour themes and the themed logo (Einstellungen → Darstellung). Cosmetic and
 * device-local. Without a supporter code a click shows a theme for 30 seconds instead of choosing
 * it – no pop-up, no countdown, nothing is blocked.
 */
export function PaletteRows() {
  const { tier } = useSupporter();
  const isSupporter = tier !== 'none';
  const chosen = usePaletteStore((s) => s.chosen);
  const preview = usePaletteStore((s) => s.preview);
  const logoThemed = usePaletteStore((s) => s.logoThemed);
  const { choose, startPreview, stopPreview, setLogoThemed } = usePaletteStore.getState();
  const s = t.supporter;
  const shown = preview ?? (isSupporter ? chosen : null);

  function pick(id: PaletteId | null) {
    stopPreview();
    if (id === null || isSupporter) choose(id);
    else startPreview(id);
  }

  // A radio group: one stop in the Tab order (the checked tile), the arrows move and choose
  // (WAI-ARIA radio group pattern).
  const ids: (PaletteId | null)[] = [null, ...PALETTES];
  function onArrows(e: React.KeyboardEvent<HTMLDivElement>) {
    const at = ids.indexOf(shown);
    let next: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (at + 1) % ids.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
      next = (at - 1 + ids.length) % ids.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = ids.length - 1;
    else return;
    e.preventDefault();
    const id = ids[next]!;
    pick(id);
    e.currentTarget.querySelector<HTMLElement>(`[data-palette-id="${id ?? 'standard'}"]`)?.focus();
  }
  /** The checked tile says so with a tick too, not by the border colour alone. */
  const tick = (on: boolean) =>
    on ? (
      <span className={styles.tick} aria-hidden="true">
        <Icon name="check" size={16} />
      </span>
    ) : null;

  return (
    <>
      <SettingRow
        id="appearance--palette"
        stacked
        label={s.palette.label}
        description={isSupporter ? s.palette.hintSupporter : s.palette.hintLocked}
      >
        <div className={styles.stack}>
          <div
            role="radiogroup"
            aria-label={s.palette.label}
            className={styles.tiles}
            onKeyDown={onArrows}
          >
            <button
              type="button"
              role="radio"
              aria-checked={shown === null}
              tabIndex={shown === null ? 0 : -1}
              className={styles.tile}
              data-palette-id="standard"
              onClick={() => pick(null)}
            >
              <span className={styles.name}>
                {tick(shown === null)}
                {s.palette.standard}
              </span>
            </button>
            {PALETTES.map((id) => {
              const name = s.palette.names[id];
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={shown === id}
                  tabIndex={shown === id ? 0 : -1}
                  data-palette-id={id}
                  aria-label={isSupporter ? s.palette.choose(name) : s.palette.tryOut(name)}
                  className={styles.tile}
                  data-testid={`palette-${id}`}
                  onClick={() => pick(id)}
                >
                  <span className={styles.swatch} data-palette-preview={id} aria-hidden="true">
                    <span className={styles.chip} />
                    <span className={styles.chip2} />
                  </span>
                  <span className={styles.name}>
                    {tick(shown === id)}
                    {name}
                    {isSupporter ? null : (
                      <span title={s.palette.locked}>
                        <Icon name="lock" size={14} />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          {/* Mounted before the message: a status that appears together with it is not read. */}
          <div role="status">
            {preview ? (
              <p className={styles.preview} data-testid="palette-preview">
                {s.palette.previewing(s.palette.names[preview])}{' '}
                <button type="button" className={styles.link} onClick={stopPreview}>
                  {s.palette.previewEnd}
                </button>
              </p>
            ) : null}
          </div>
        </div>
      </SettingRow>
      <SettingRow
        id="appearance--logo"
        label={s.logo.label}
        description={isSupporter ? s.logo.hint : s.logo.hintLocked}
      >
        <Switch
          label={s.logo.label}
          labelHidden
          checked={isSupporter && logoThemed}
          disabled={!isSupporter}
          onChange={setLogoThemed}
        />
      </SettingRow>
    </>
  );
}
