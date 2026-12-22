import { useLocalPrefs } from '@/core/ai/local/prefs';
import { localModelActive } from '@/core/ai/local/state';
import {
  AI_WRITE_DEFAULTS,
  AI_WRITE_SCOPE,
  cloudAllowed,
  useAiWriteSettings,
} from '@/core/ai/write/settings';
import { updateSettings } from '@/core/settings/settings';
import { useModuleStates } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import { tAi } from '@/strings.ai';
import { tHelp } from '@/strings.help';
import { SettingRow, SettingsGroup, Switch } from '@/ui';
import { ToggleChips } from './ServiceTiles';
import { useLoadedAiSchemas } from '@/core/ai/loadSchemas';
import { aiSchemaOf, aiSchemasPending } from '@/core/ai/scope';

/**
 * Settings → KI → "Eintragen per KI": global switch, cloud fallback, asking, and the modules the assistant may change
 * as a chip grid (CONCEPT ui-ideas-2026-12 §2). The explanations sit behind the "?" (P8).
 */
export function AiWriteSection() {
  useLoadedAiSchemas(true); // lazy assistant schemas (core/ai/scope.ts): load now, re-render once they arrived
  const [v, patch] = useAiWriteSettings();
  useLocalPrefs(); // the default of the cloud switch follows the local model choice
  const states = useModuleStates();
  const s = tAi.writeSettings;
  if (!v) return null;
  const active = availableManifests().filter((m) => states?.[m.id]);
  const modules = active.filter((m) => Object.keys(aiSchemaOf(m)?.actions ?? {}).length > 0);
  const toggleModule = (id: string, on: boolean) =>
    // From the stored values: two quick clicks must not undo each other.
    void updateSettings(
      AI_WRITE_SCOPE,
      (stored) => {
        const off = (stored.modulesOff ?? []) as string[];
        return { modulesOff: on ? off.filter((x) => x !== id) : [...new Set([...off, id])] };
      },
      AI_WRITE_DEFAULTS,
    );
  return (
    <SettingsGroup id="ai-write" title={s.title} hint={`${s.description} ${tHelp.aiWrite}`}>
      <SettingRow id="ai-write--enabled" label={s.enabled} hint={s.enabledHint}>
        <Switch
          label={s.enabled}
          labelHidden
          checked={v.enabled}
          onChange={(enabled) => void patch({ enabled })}
        />
      </SettingRow>
      {v.enabled ? (
        <>
          <SettingRow id="ai-write--cloud" label={s.cloud} hint={tHelp.aiCloudWrite}>
            <Switch
              label={s.cloud}
              labelHidden
              checked={cloudAllowed(v, localModelActive())}
              onChange={(cloud) => void patch({ cloud })}
            />
          </SettingRow>
          <SettingRow id="ai-write--askMissing" label={s.askMissing} hint={tHelp.aiAskMissing}>
            <Switch
              label={s.askMissing}
              labelHidden
              checked={v.askMissing}
              onChange={(askMissing) => void patch({ askMissing })}
            />
          </SettingRow>
          <SettingRow id="ai-write--modules" label={s.modules} hint={s.modulesHint} stacked>
            {modules.length === 0 ? (
              aiSchemasPending(active) ? null : (
                <p>{s.noModules}</p>
              )
            ) : (
              <ToggleChips
                label={s.modules}
                items={modules.map((m) => ({
                  id: m.id,
                  label: m.name,
                  icon: m.icon,
                  on: !v.modulesOff.includes(m.id),
                  anchor: `ai-write--module-${m.id}`,
                }))}
                onToggle={toggleModule}
              />
            )}
          </SettingRow>
        </>
      ) : null}
    </SettingsGroup>
  );
}
