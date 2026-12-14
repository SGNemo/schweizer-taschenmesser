import type { ReactNode } from 'react';
import { usePaletteStore } from '@/core/supporter/palette';
import { useSupporter } from '@/core/supporter';
import { t } from '@/strings';
import {
  ACCENTS,
  COLOR_MODES,
  DENSITIES,
  MODULE_COLOR_MODES,
  HOME_VIEWS,
  MOTIONS,
  SIDEBARS,
  useUiStore,
  type AccentChoice,
  type ColorMode,
  type DensityChoice,
  type HomeViewChoice,
  type LeadingChoice,
  type ModuleColorMode,
  type MotionChoice,
  type SidebarChoice,
  type TextSizeChoice,
  type ThemeChoice,
} from '@/stores/ui';
import { getPlatform } from '@/core/platform';
import { setClockOn, useClockOn } from '@/core/settings/clock';
import { tClock } from '@/strings.clock';
import { tCockpit } from '@/strings.cockpit';
import { tIdentity } from '@/strings.identity';
import { PickTiles, Segmented, SelectField, SettingRow, SettingsGroup, Switch } from '@/ui';
import { DensityMini, HomeViewMini, TextSizeMini, ThemeMini } from './AppearanceTiles';
import { FoldedGroup } from './FoldedGroup';
import { LookPreview } from './SettingExtras';
import { PaletteRows } from './PaletteRows';
import { PicturesChoice } from './PicturesChoice';

const THEMES = ['system', 'light', 'dark'] as const;
const TEXT_SIZES = ['small', 'normal', 'large', 'xlarge'] as const;

const THEME_LABELS: Record<ThemeChoice, () => string> = {
  system: () => t.settings.themeSystem,
  light: () => t.settings.themeLight,
  dark: () => t.settings.themeDark,
};

/**
 * Device-local look: theme, accent, text size, density, sidebar (stores/ui.ts, localStorage). A row is its label and
 * control; the explaining sentence sits in the row's "?" (CONCEPT P8). Theme, text size, density and the overview are
 * preview tiles (P9); under "Bilder: Aufgeräumt" the tiles keep their words only.
 */
export function AppearanceSection() {
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const accent = useUiStore((s) => s.accent);
  const setAccent = useUiStore((s) => s.setAccent);
  const textSize = useUiStore((s) => s.textSize);
  const setTextSize = useUiStore((s) => s.setTextSize);
  const density = useUiStore((s) => s.density);
  const setDensity = useUiStore((s) => s.setDensity);
  const leading = useUiStore((s) => s.leading);
  const setLeading = useUiStore((s) => s.setLeading);
  const motion = useUiStore((s) => s.motion);
  const setMotion = useUiStore((s) => s.setMotion);
  const homeView = useUiStore((s) => s.homeView);
  const setHomeView = useUiStore((s) => s.setHomeView);
  const sidebar = useUiStore((s) => s.sidebar);
  const setSidebar = useUiStore((s) => s.setSidebar);
  const pictures = useUiStore((s) => s.pictures);
  const colorMode = useUiStore((s) => s.colorMode);
  const setColorMode = useUiStore((s) => s.setColorMode);
  const moduleColors = useUiStore((s) => s.moduleColors);
  const setModuleColors = useUiStore((s) => s.setModuleColors);
  const ti = tIdentity.use();
  const cockpitStart = useUiStore((s) => s.cockpitStart);
  const setCockpitStart = useUiStore((s) => s.setCockpitStart);
  const cockpitAwake = useUiStore((s) => s.cockpitAwake);
  const setCockpitAwake = useUiStore((s) => s.setCockpitAwake);
  const tx = tCockpit.use();
  const tc = tClock.use();
  const clockOn = useClockOn();
  const r = t.settings.rows;
  const { tier } = useSupporter();
  const chosenPalette = usePaletteStore((p) => p.chosen);
  const previewPalette = usePaletteStore((p) => p.preview);
  const g = t.settings.appearanceGroups;
  const shownPalette = previewPalette ?? (tier !== 'none' ? chosenPalette : null);
  const paletteOn = (previewPalette ?? (tier !== 'none' ? chosenPalette : null)) !== null;
  /** A tile's miniature, or none under "Bilder: Aufgeräumt" (the calm variant falls back to the word). */
  const mini = (picture: ReactNode) => (pictures === 'tidy' ? undefined : picture);
  return (
    <SettingsGroup id="appearance" title={t.settings.appearance}>
      {/* First (living scenes, package 0): the one switch that turns every picture off; open from the start (QA 7, E1). */}
      <FoldedGroup
        id="pictures"
        defaultOpen
        title={t.settings.pictures.title}
        current={[t.settings.pictures[pictures]]}
      >
        <SettingRow
          id="appearance--pictures"
          label={t.settings.pictures.title}
          hint={t.settings.pictures.hint}
          stacked
        >
          <PicturesChoice />
        </SettingRow>
      </FoldedGroup>
      <FoldedGroup id="theme" title={g.theme} current={[THEME_LABELS[theme]()]}>
        <SettingRow id="appearance--theme" label={t.settings.theme} hint={r.themeHint} stacked>
          <PickTiles<ThemeChoice>
            label={t.settings.theme}
            value={theme}
            options={THEMES.map((v) => ({
              value: v,
              label: THEME_LABELS[v](),
              picture: mini(<ThemeMini value={v} />),
            }))}
            onChange={setTheme}
          />
        </SettingRow>
      </FoldedGroup>
      <FoldedGroup
        id="colors"
        title={g.colors}
        current={[
          t.settings.accentOptions[accent],
          shownPalette ? t.supporter.palette.names[shownPalette] : t.supporter.palette.standard,
          t.settings.colorOptions[colorMode],
          `${ti.moduleColors}: ${ti.options[moduleColors]}`,
        ]}
      >
        <SettingRow
          id="appearance--accent"
          label={t.settings.accent}
          // Why the select is off is a state, not an explanation: it stays on the row.
          description={paletteOn ? t.supporter.palette.accentFollows : undefined}
          hint={paletteOn ? undefined : r.accentHint}
        >
          <SelectField
            label={t.settings.accent}
            labelHidden
            disabled={paletteOn}
            value={accent}
            onChange={(e) => setAccent(e.target.value as AccentChoice)}
          >
            {ACCENTS.map((a) => (
              <option key={a} value={a}>
                {t.settings.accentOptions[a]}
              </option>
            ))}
          </SelectField>
        </SettingRow>
        <PaletteRows />
        <SettingRow id="appearance--color" label={t.settings.color} hint={t.settings.colorHint}>
          <Segmented<ColorMode>
            label={t.settings.color}
            value={colorMode}
            options={COLOR_MODES.map((v) => ({ value: v, label: t.settings.colorOptions[v] }))}
            onChange={setColorMode}
          />
        </SettingRow>
        <SettingRow
          id="appearance--moduleColors"
          label={ti.moduleColors}
          hint={ti.moduleColorsHint}
        >
          <Segmented<ModuleColorMode>
            label={ti.moduleColors}
            value={moduleColors}
            options={MODULE_COLOR_MODES.map((v) => ({ value: v, label: ti.options[v] }))}
            onChange={setModuleColors}
          />
        </SettingRow>
      </FoldedGroup>
      <FoldedGroup
        id="text"
        title={g.text}
        current={[
          g.named(t.settings.textSize, t.settings.textSizeOptions[textSize]),
          g.named(t.settings.leading, t.settings.leadingOptions[leading]),
          g.named(t.settings.density, t.settings.densityOptions[density]),
        ]}
      >
        <LookPreview />
        <SettingRow
          id="appearance--textSize"
          label={t.settings.textSize}
          hint={r.textSizeHint}
          stacked
        >
          <PickTiles<TextSizeChoice>
            label={t.settings.textSize}
            value={textSize}
            options={TEXT_SIZES.map((v) => ({
              value: v,
              label: t.settings.textSizeOptions[v],
              picture: mini(<TextSizeMini value={v} />),
            }))}
            onChange={setTextSize}
          />
        </SettingRow>
        <SettingRow id="appearance--leading" label={t.settings.leading} hint={r.leadingHint}>
          <Segmented<LeadingChoice>
            label={t.settings.leading}
            value={leading}
            options={(['compact', 'normal', 'airy'] as const).map((v) => ({
              value: v,
              label: t.settings.leadingOptions[v],
            }))}
            onChange={setLeading}
          />
        </SettingRow>
        <SettingRow
          id="appearance--density"
          label={t.settings.density}
          hint={r.densityHint}
          stacked
        >
          <PickTiles<DensityChoice>
            label={t.settings.density}
            value={density}
            options={DENSITIES.map((v) => ({
              value: v,
              label: t.settings.densityOptions[v],
              picture: mini(<DensityMini value={v} />),
            }))}
            onChange={setDensity}
          />
        </SettingRow>
      </FoldedGroup>
      <FoldedGroup id="motion" title={g.motion} current={[t.settings.motionOptions[motion]]}>
        <SettingRow id="appearance--motion" label={r.motion} hint={r.motionHint}>
          <Segmented<MotionChoice>
            label={r.motion}
            value={motion}
            options={MOTIONS.map((v) => ({ value: v, label: t.settings.motionOptions[v] }))}
            onChange={setMotion}
          />
        </SettingRow>
      </FoldedGroup>
      <FoldedGroup
        id="other"
        title={g.other}
        current={[t.settings.sidebarOptions[sidebar], t.settings.homeViewOptions[homeView]]}
      >
        <SettingRow id="appearance--sidebar" label={t.settings.sidebar} hint={r.sidebarHint}>
          <Segmented<SidebarChoice>
            label={t.settings.sidebar}
            value={sidebar}
            options={SIDEBARS.map((v) => ({ value: v, label: t.settings.sidebarOptions[v] }))}
            onChange={setSidebar}
          />
        </SettingRow>
        <SettingRow id="appearance--clock" label={tc.setting} hint={tc.settingHint}>
          <Switch label={tc.setting} labelHidden checked={clockOn} onChange={setClockOn} />
        </SettingRow>
        <SettingRow
          id="appearance--homeView"
          label={t.settings.homeView}
          hint={r.homeViewHint}
          stacked
        >
          <PickTiles<HomeViewChoice>
            label={t.settings.homeView}
            value={homeView}
            options={HOME_VIEWS.map((v) => ({
              value: v,
              label: t.settings.homeViewOptions[v],
              picture: mini(<HomeViewMini value={v} />),
            }))}
            onChange={setHomeView}
          />
        </SettingRow>
        <SettingRow id="appearance--cockpitStart" label={tx.startTitle} hint={tx.startHint}>
          <Switch
            label={tx.startTitle}
            labelHidden
            checked={cockpitStart}
            onChange={setCockpitStart}
          />
        </SettingRow>
        {getPlatform().kind === 'android' ? (
          <SettingRow id="appearance--cockpitAwake" label={tx.awakeTitle} hint={tx.awakeHint}>
            <Switch
              label={tx.awakeTitle}
              labelHidden
              checked={cockpitAwake}
              onChange={setCockpitAwake}
            />
          </SettingRow>
        ) : null}
      </FoldedGroup>
    </SettingsGroup>
  );
}
