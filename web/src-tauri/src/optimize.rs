//! PC care of the disk module (desktop): the thin Tauri side around the `pc_tune` crate.
//!
//! Holds the journal (what the page changed on this PC: clean-ups for this session in memory,
//! changes with the values to take them back in a device-local file) and
//! opens Windows' own tools from a fixed list. Nothing here runs by itself, nothing takes a path
//! or a program name from the webview, and no value is logged.

use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use ::pc_tune::tweaks::{self, ResetReport};
use ::pc_tune::{
    apply_undo, cleanup_view, system_effects, system_registry, EntryView, Journal, Profile,
    RegError, Target, Tool, TweakState,
};
use serde::Serialize;
use tauri::{AppHandle, Manager, State};

/// The journal, opened on first use (`<app local data>/pc-care/journal.json`, device-local).
#[derive(Default)]
pub struct PcCare {
    journal: Mutex<Option<Opened>>,
    /// Clean-ups of this session: memory only, never written (the disk module holds no data).
    session: Mutex<Vec<EntryView>>,
}

/// Session lines get ids from here up, far above any journal id, so the two never collide
/// (and well inside what the webview's numbers hold exactly).
const SESSION_ID_BASE: u64 = 1 << 40;
/// Most clean-up lines kept for the session.
const SESSION_MAX: usize = 300;

struct Opened {
    journal: Journal,
    /// The file was unreadable and set aside: older undo values are gone.
    recovered: bool,
}

pub fn unix_now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn journal_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|d| d.join("pc-care").join("journal.json"))
        .map_err(|_| "internal".to_string())
}

/// What "Alle Daten löschen" did with the PC-care journal.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum JournalWipe {
    Removed,
    /// At least one change can still be undone: the journal is the only way back, so it stays.
    KeptForUndo,
}

impl PcCare {
    /// "Alle Daten löschen": removes the journal only when nothing in it can be undone any more
    /// (it holds the old system values, no personal data; deleting it would make the PC's
    /// changes permanent). An unreadable journal is left alone (error).
    pub(crate) fn wipe(&self, app: &AppHandle) -> Result<JournalWipe, String> {
        let path = journal_path(app)?;
        if !path.exists() {
            return Ok(JournalWipe::Removed);
        }
        // one lock for the check and the delete: no change can slip in between
        let mut slot = self.journal.lock().map_err(|_| "internal")?;
        if slot.is_none() {
            let (journal, recovered) = Journal::open(&path).map_err(|e| e.code().to_string())?;
            *slot = Some(Opened { journal, recovered });
        }
        let open = slot
            .as_ref()
            .is_some_and(|o| o.journal.views().iter().any(|v| v.can_undo));
        if open {
            return Ok(JournalWipe::KeptForUndo);
        }
        *slot = None;
        crate::device_wipe::remove_file(&path)?;
        Ok(JournalWipe::Removed)
    }

    /// Runs `f` with the journal of this machine.
    pub fn with<T>(
        &self,
        app: &AppHandle,
        f: impl FnOnce(&mut Journal) -> Result<T, String>,
    ) -> Result<T, String> {
        let mut slot = self.journal.lock().map_err(|_| "internal")?;
        if slot.is_none() {
            // A journal that cannot be read is not cached: the next call tries again, and until
            // then nothing is changed or written.
            let (journal, recovered) =
                Journal::open(&journal_path(app)?).map_err(|e| e.code().to_string())?;
            *slot = Some(Opened { journal, recovered });
        }
        f(&mut slot.as_mut().expect("just opened").journal)
    }

    fn recovered(&self) -> bool {
        self.journal
            .lock()
            .ok()
            .and_then(|s| s.as_ref().map(|o| o.recovered))
            .unwrap_or(false)
    }
}

/// Notes a finished deletion in the history of this session (category and size only, never a
/// name or a path; kept in memory, not written to disk, independent of the journal file).
pub fn note_cleanup(app: &AppHandle, category: &str, bytes: u64, files: u64, permanent: bool) {
    let Some(care) = app.try_state::<PcCare>() else {
        return;
    };
    if let Ok(mut session) = care.session.lock() {
        let id = SESSION_ID_BASE + session.last().map_or(0, |e| e.id - SESSION_ID_BASE + 1);
        session.push(cleanup_view(
            id,
            unix_now(),
            category,
            bytes,
            files,
            permanent,
        ));
        let extra = session.len().saturating_sub(SESSION_MAX);
        session.drain(..extra);
    };
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryView {
    entries: Vec<EntryView>,
    /// The history file was unreadable and a new one was started.
    recovered: bool,
    /// The file with the stored changes cannot be read right now: only this session's
    /// clean-ups are listed, and nothing can be changed or taken back until it can.
    unreadable: bool,
}

/// What the page changed on this PC, newest first (without the stored values): this session's
/// clean-ups and the stored changes.
#[tauri::command(async)]
pub fn disk_care_history(app: AppHandle, care: State<'_, PcCare>) -> Result<HistoryView, String> {
    let stored = care.with(&app, |j| Ok(j.views()));
    let unreadable = stored.is_err();
    let mut entries = stored.unwrap_or_default();
    entries.extend(care.session.lock().map_err(|_| "internal")?.iter().cloned());
    entries.sort_by(|a, b| b.at.cmp(&a.at).then(b.id.cmp(&a.id)));
    Ok(HistoryView {
        entries,
        recovered: care.recovered(),
        unreadable,
    })
}

/// Opens one of Windows' own tools (fixed list in `pc_tune::Tool`; unknown names are refused).
#[tauri::command(async)]
pub fn disk_care_open_tool(tool: String) -> Result<(), String> {
    let tool = Tool::from_code(&tool).ok_or("unknown-tool")?;
    tool.open().map_err(|_| "unsupported".to_string())
}

/// Takes back the parts of an undo that are not registry values. Each package that makes such a
/// change adds its case here; an unknown one is refused, so nothing is marked as taken back that
/// was not.
fn undo_other(what: &str, previous: &str, written: Option<&str>) -> Result<(), RegError> {
    // Settings: a Windows on/off API or the active power plan (`pc_tune::tweaks`).
    let effects = system_effects().ok_or(RegError::Unsupported)?;
    tweaks::apply_other(effects.as_ref(), what, previous, written)
}

/// Takes one change of the history back (the newest change of its subject only) by putting the
/// stored values from before in place again. A clean-up has nothing to take back here: its way
/// back is the recycle bin.
#[tauri::command(async)]
pub fn disk_care_undo(app: AppHandle, care: State<'_, PcCare>, id: u64) -> Result<(), String> {
    let reg = system_registry().ok_or("unsupported")?;
    care.with(&app, |j| {
        let steps = j.undo_steps(id).map_err(|e| e.code().to_string())?;
        match apply_undo(reg.as_ref(), &steps, undo_other) {
            Ok(()) => j.mark_undone(id).map_err(|e| e.code().to_string()),
            // Changed in Windows since: nothing was touched. The entry is marked, so the page
            // stops offering an undo that can never work.
            Err(RegError::ChangedElsewhere) => {
                if let Some((kind, subject)) = j.subject_of(id) {
                    let _ = j.mark_stale(kind, &subject);
                }
                Err(RegError::ChangedElsewhere.code().to_string())
            }
            Err(e) => Err(e.code().to_string()),
        }
    })
}

/// What starts with Windows for this account (the user's Run key and startup folder, plus the
/// machine-wide Run keys, which are shown only). Command lines are for display, never logged.
#[tauri::command(async)]
pub fn disk_startup_list() -> Result<Vec<::pc_tune::startup::Item>, String> {
    let reg = system_registry().ok_or("unsupported")?;
    Ok(::pc_tune::startup::list(
        reg.as_ref(),
        ::pc_tune::startup::system_folder().as_deref(),
    ))
}

/// Switches one of the user's autostart entries on or off, the way Task Manager does. `id` is
/// looked up in a fresh listing (no key or name comes from the webview); machine-wide entries
/// are refused. Returns the history entry's id for "Rückgängig", or nothing when the entry
/// already was in that state.
#[tauri::command(async)]
pub fn disk_startup_set(
    app: AppHandle,
    care: State<'_, PcCare>,
    id: String,
    enabled: bool,
) -> Result<Option<u64>, String> {
    let reg = system_registry().ok_or("unsupported")?;
    let folder = ::pc_tune::startup::system_folder();
    care.with(&app, |j| {
        ::pc_tune::startup::set_enabled(
            reg.as_ref(),
            j,
            folder.as_deref(),
            &id,
            enabled,
            unix_now(),
        )
        .map_err(|e| e.code().to_string())
    })
}

/// The catalogue of Windows settings with their state on this PC (on/off or the chosen plan;
/// never a registry value).
#[tauri::command(async)]
pub fn disk_tweaks_list(
    app: AppHandle,
    care: State<'_, PcCare>,
) -> Result<Vec<TweakState>, String> {
    let reg = system_registry().ok_or("unsupported")?;
    let effects = system_effects().ok_or("unsupported")?;
    care.with(&app, |j| {
        Ok(tweaks::state(j, reg.as_ref(), effects.as_ref()))
    })
}

/// Switches one setting of the catalogue (`target`: `true`/`false`, or the id of a choice). The
/// state from before goes into the journal first; unknown ids are refused. `profile` (the closed
/// list "play" / "battery"; anything else fails before this runs) marks the change as made by a
/// profile and is only taken for the power plan to that profile's plan. Returns the history
/// entry's id for "Rückgängig", or nothing when the setting already was in that state.
#[tauri::command(async)]
pub fn disk_tweak_set(
    app: AppHandle,
    care: State<'_, PcCare>,
    id: String,
    target: Target,
    profile: Option<Profile>,
) -> Result<Option<u64>, String> {
    let reg = system_registry().ok_or("unsupported")?;
    let effects = system_effects().ok_or("unsupported")?;
    care.with(&app, |j| {
        tweaks::set_as(
            j,
            reg.as_ref(),
            effects.as_ref(),
            &id,
            &target,
            profile,
            unix_now(),
        )
        .map_err(|e| e.code().to_string())
    })
}

/// "Alle zurücksetzen": every setting changed here goes back to the state from before its first
/// change. Reports which were put back and which could not be.
#[tauri::command(async)]
pub fn disk_tweaks_reset_all(
    app: AppHandle,
    care: State<'_, PcCare>,
) -> Result<ResetReport, String> {
    let reg = system_registry().ok_or("unsupported")?;
    let effects = system_effects().ok_or("unsupported")?;
    care.with(&app, |j| {
        Ok(tweaks::reset_all(j, reg.as_ref(), effects.as_ref()))
    })
}

/// Read-only facts for the drive cards (is TRIM switched off). Unknown facts are reported as
/// unknown, never guessed.
#[tauri::command(async)]
pub fn disk_care_health() -> Result<::pc_tune::health::Health, String> {
    let reg = system_registry().ok_or("unsupported")?;
    Ok(::pc_tune::health::health(reg.as_ref()))
}

/// The Windows build and the tools it has (codes of `pc_tune::Tool`), so the page offers only
/// pages this Windows knows. Takes nothing.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CareTools {
    build: u32,
    tools: Vec<&'static str>,
}

/// Windows' own tools this build offers. A build that cannot be read counts as the first
/// Windows 10.
#[tauri::command(async)]
pub fn disk_care_tools() -> Result<CareTools, String> {
    let reg = system_registry().ok_or("unsupported")?;
    let build = tweaks::windows_build(reg.as_ref());
    Ok(CareTools {
        build,
        tools: Tool::available(build),
    })
}

/// "Optimieren", Befund D1: the primary display's current refresh rate and the highest one at the
/// same resolution – two numbers, nothing else of the display. `None` when they cannot be read.
/// Read on request only (tab open, "Nachsehen").
#[tauri::command(async)]
pub fn disk_display_modes() -> Result<Option<::system_info::display::DisplayModes>, String> {
    if !::pc_tune::SUPPORTED {
        return Err("unsupported".to_string());
    }
    Ok(::system_info::display::primary())
}

/// "Optimieren", Befund P1: whether this PC has a battery (`None` = Windows cannot tell). One
/// yes/no from the existing battery read; no level, no capacity.
#[tauri::command(async)]
pub fn disk_has_battery() -> Result<Option<bool>, String> {
    if !::pc_tune::SUPPORTED {
        return Err("unsupported".to_string());
    }
    Ok(::system_info::has_battery())
}

/// "Optimieren", gaming rows: the gated reads (`pc_tune::reads`) as ids with a state – never a key
/// or a value. Rows not yet checked by hand answer "notChecked" without being read. Takes nothing;
/// read on request only (tab open, "Nachsehen").
#[tauri::command(async)]
pub fn disk_opt_reads() -> Result<Vec<::pc_tune::reads::ReadState>, String> {
    let reg = system_registry().ok_or("unsupported")?;
    Ok(::pc_tune::reads::read_all(reg.as_ref()))
}

/// "Optimieren" D2 (Nur zum Ansehen): the memory's configured and rated speed (MT/s) – two
/// numbers, nothing else of the modules. Read only once `ramSpeed` is on `VERIFIED_READS` (its
/// hand test PO-3-2); until then nothing is read and the row stays hidden. Takes nothing.
#[tauri::command(async)]
pub fn disk_opt_ram_speed() -> Result<Option<::system_info::smbios::RamSpeed>, String> {
    if !::pc_tune::SUPPORTED {
        return Err("unsupported".to_string());
    }
    if !::pc_tune::reads::verified(::pc_tune::reads::RAM_SPEED) {
        return Ok(None);
    }
    Ok(::system_info::ram_speed())
}

/// "Optimieren" R1 (Nur zum Ansehen): version and date of the active graphics driver, from the
/// display class key (no WMI). Takes nothing; read on request only (tab open, "Nachsehen").
#[tauri::command(async)]
pub fn disk_opt_driver() -> Result<Option<::system_info::gpu::Driver>, String> {
    if !::pc_tune::SUPPORTED {
        return Err("unsupported".to_string());
    }
    Ok(::system_info::graphics_driver())
}

/// "Optimieren" R4 (Nur zum Ansehen): on "Nachsehen" only, one PDH read of the processor clock
/// (two samples about a second apart on this async command's thread, the query closed afterwards) as
/// "down" or "normal". No timer, no load. Takes nothing.
#[tauri::command(async)]
pub fn disk_opt_clock() -> Result<Option<::system_info::clock::Clock>, String> {
    if !::pc_tune::SUPPORTED {
        return Err("unsupported".to_string());
    }
    Ok(::system_info::clock::processor_clock())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn session_ids_start_far_above_journal_ids_and_stay_exact_in_the_webview() {
        assert!(SESSION_ID_BASE > u64::from(u32::MAX));
        // JavaScript numbers hold integers exactly up to 2^53
        assert!(SESSION_ID_BASE + (SESSION_MAX as u64) < (1 << 53));
    }

    #[test]
    fn history_view_uses_the_camel_case_names_the_page_reads() {
        let view = HistoryView {
            entries: Vec::new(),
            recovered: true,
            unreadable: false,
        };
        let json = serde_json::to_value(&view).unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "entries": [], "recovered": true, "unreadable": false })
        );
    }

    #[test]
    fn care_tools_carry_the_build_and_the_tool_codes() {
        let tools = CareTools {
            build: 19041,
            tools: vec!["diskCleanup"],
        };
        let json = serde_json::to_value(&tools).unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "build": 19041, "tools": ["diskCleanup"] })
        );
    }

    #[test]
    fn unknown_tool_names_are_refused_before_anything_opens() {
        for name in ["", "cmd", "../taskmgr", "DISKCLEANUP-x"] {
            assert_eq!(
                disk_care_open_tool(name.to_string()),
                Err("unknown-tool".to_string())
            );
        }
    }

    #[test]
    fn the_journal_wipe_outcomes_are_distinct() {
        assert_ne!(JournalWipe::Removed, JournalWipe::KeptForUndo);
    }

    #[test]
    fn a_fresh_pc_care_state_holds_no_journal_and_no_session_lines() {
        let care = PcCare::default();
        assert!(!care.recovered());
        assert!(care.session.lock().unwrap().is_empty());
        assert!(care.journal.lock().unwrap().is_none());
    }
}
