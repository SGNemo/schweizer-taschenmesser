//! System module (desktop only): read-only CPU, memory, battery, graphics, network and process
//! facts from the `system_info` crate. Nothing is stored, sent or written.

use std::sync::{Arc, Mutex};

use ::system_info::tone::Note;
use ::system_info::{gaming, tone, DiskIo, Info, Monitor, Proc};
use tauri::State;

/// Keeps the sampler between calls (CPU load is the difference of two readings).
#[derive(Default)]
pub struct SystemMonitor(Arc<Mutex<Monitor>>);

#[tauri::command]
pub async fn system_info(state: State<'_, SystemMonitor>) -> Result<Info, String> {
    let monitor = state.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        monitor
            .lock()
            .map(|mut m| m.snapshot())
            .map_err(|_| "internal".to_string())
    })
    .await
    .map_err(|_| "internal".to_string())?
}

/// The ten programs that use the most memory (display only).
#[tauri::command]
pub async fn system_processes(state: State<'_, SystemMonitor>) -> Result<Vec<Proc>, String> {
    let monitor = state.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        monitor
            .lock()
            .map(|mut m| m.top_processes(10))
            .map_err(|_| "internal".to_string())
    })
    .await
    .map_err(|_| "internal".to_string())?
}

/// Read/write speed per volume since the previous call (display only).
#[tauri::command]
pub async fn system_disk_io(state: State<'_, SystemMonitor>) -> Result<Vec<DiskIo>, String> {
    let monitor = state.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        monitor
            .lock()
            .map(|mut m| m.disk_io())
            .map_err(|_| "internal".to_string())
    })
    .await
    .map_err(|_| "internal".to_string())?
}

/// Battery wear and the last unexpected shutdowns / blue screens (time, kind, stop code only).
/// Read on request ("Gerätestatus" asks once per visit); nothing is stored.
#[tauri::command]
pub async fn system_health() -> Result<::system_info::health::Health, String> {
    tauri::async_runtime::spawn_blocking(::system_info::health::read)
        .await
        .map_err(|_| "internal".to_string())
}

/// True while Windows reports a full-screen game, presentation or busy state (one yes/no from the
/// shell's own notification state; no process or window information is read).
#[tauri::command]
pub fn system_game_active() -> bool {
    gaming::game_active()
}

/// Plays the reminder tone described by the web side (notes and volume) natively, for when the
/// window is hidden in the tray or covered by a game. Invalid requests are refused.
#[tauri::command]
pub fn system_play_tone(notes: Vec<Note>, volume: f32) -> Result<(), String> {
    if tone::play(&notes, volume) {
        Ok(())
    } else {
        Err("invalid".to_string())
    }
}

/// Opens the Windows Task Manager (the only way to end a program: Nemo itself never does).
#[tauri::command(async)]
pub fn system_open_task_manager() -> Result<(), String> {
    #[cfg(windows)]
    {
        // By full path in System32, never by bare name (that is looked up next to our exe first).
        let exe = ::pc_tune::system_program(::pc_tune::Home::System32, "taskmgr.exe")
            .ok_or_else(|| "unsupported".to_string())?;
        std::process::Command::new(exe)
            .spawn()
            .map(|_| ())
            .map_err(|_| "unsupported".to_string())
    }
    #[cfg(not(windows))]
    {
        Err("unsupported".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn note(hz: f32, at_ms: u32, dur_ms: u32) -> Note {
        Note {
            hz,
            at_ms,
            dur_ms,
            gain: 1.0,
        }
    }

    #[test]
    fn an_empty_tone_is_refused_as_invalid() {
        assert_eq!(
            system_play_tone(Vec::new(), 0.5),
            Err("invalid".to_string())
        );
    }

    #[test]
    fn out_of_range_or_non_finite_requests_are_refused() {
        assert_eq!(
            system_play_tone(vec![note(20.0, 0, 100)], 0.5),
            Err("invalid".to_string())
        );
        assert_eq!(
            system_play_tone(vec![note(440.0, 0, 0)], 0.5),
            Err("invalid".to_string())
        );
        assert_eq!(
            system_play_tone(vec![note(440.0, 0, 100)], f32::NAN),
            Err("invalid".to_string())
        );
    }

    /// Not on Windows: there the command starts a real sound.
    #[test]
    #[cfg(not(windows))]
    fn a_valid_tone_is_accepted() {
        assert_eq!(system_play_tone(vec![note(660.0, 0, 50)], 0.0), Ok(()));
    }

    #[test]
    fn notes_arrive_from_the_page_in_camel_case() {
        let notes: Vec<Note> =
            serde_json::from_str(r#"[{"hz":440,"atMs":10,"durMs":200,"gain":0.5}]"#).unwrap();
        assert_eq!(
            notes,
            vec![Note {
                hz: 440.0,
                at_ms: 10,
                dur_ms: 200,
                gain: 0.5
            }]
        );
    }

    #[test]
    #[cfg(not(windows))]
    fn the_task_manager_is_unsupported_off_windows() {
        assert_eq!(system_open_task_manager(), Err("unsupported".to_string()));
    }
}
