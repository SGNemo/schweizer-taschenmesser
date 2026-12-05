import { useLocalPrefs } from '@/core/ai/local/prefs';
import { localModelActive } from '@/core/ai/local/state';
import { cloudAllowed, useAiWriteSettings } from '@/core/ai/write/settings';
import { useModuleStates } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import { tAi } from '@/strings.ai';
import { tHelp } from '@/strings.help';
import { SettingRow, SettingsGroup, Switch } from '@/ui';

/** Settings → KI → "Eintragen per KI": global switch, cloud fallback, asking, per-module switches. */
export function AiWriteSection() {
  const [v, patch] = useAiWriteSettings();
  useLocalPrefs(); // the default of the cloud switch follows the local model choice
  const states = useModuleStates();
  const s = tAi.writeSettings;
  if (!v) return null;
  const modules = availableManifests().filter(
    (m) => Object.keys(m.aiSchema?.actions ?? {}).length > 0 && states?.[m.id],
  );
  const toggleModule = (id: string, on: boolean) =>
    void patch({
      modulesOff: on ? v.modulesOff.filter((x) => x !== id) : [...new Set([...v.modulesOff, id])],
    });
  return (
    <SettingsGroup id="ai-write" title={s.title} description={s.description} hint={tHelp.aiWrite}>
      <SettingRow id="ai-write--enabled" label={s.enabled} description={s.enabledHint}>
        <Switch
          label={s.enabled}
          labelHidden
          checked={v.enabled}
          onChange={(enabled) => void patch({ enabled })}
        />
      </SettingRow>
      {v.enabled ? (
        <>
          <SettingRow
            id="ai-write--cloud"
            label={s.cloud}
            description={s.cloudHint}
            hint={tHelp.aiCloudWrite}
          >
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
          <SettingRow id="ai-write--modules" label={s.modules} description={s.modulesHint} />
          {modules.length === 0 ? <p>{s.noModules}</p> : null}
          {modules.map((m) => (
            <SettingRow key={m.id} id={`ai-write--module-${m.id}`} label={m.name}>
              <Switch
                label={m.name}
                labelHidden
                checked={!v.modulesOff.includes(m.id)}
                onChange={(on) => toggleModule(m.id, on)}
              />
            </SettingRow>
          ))}
        </>
      ) : null}
    </SettingsGroup>
  );
}
