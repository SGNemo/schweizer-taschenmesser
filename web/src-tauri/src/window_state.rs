//! The main window opens as it was left (size, place, maximised); the first start opens maximised.
//! The rules are in `crates/window-state`; this side reads the monitors and the window and keeps the
//! file `window-state.json` in the data folder (next to a portable exe in `data/`). Nothing personal is
//! kept: four numbers and a flag.

use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{AppHandle, Manager, Window, WindowEvent};
use window_state::{Area, Kept, Open, Tracker};

const FILE: &str = "window-state.json";

/// The unit of the kept place. Windows and Linux: physical px of the desktop (a logical place would be
/// converted back with another monitor's scaling and land elsewhere). macOS: logical points, its one
/// global coordinate system (tao's physical values there depend on each monitor's own scale).
#[cfg(not(target_os = "macos"))]
const PHYSICAL: bool = true;
#[cfg(target_os = "macos")]
const PHYSICAL: bool = false;

/// Where to put the window for a kept place (`window_state::Open::position`).
pub fn place(x: f64, y: f64) -> tauri::Position {
    if PHYSICAL {
        tauri::PhysicalPosition::new(x, y).into()
    } else {
        tauri::LogicalPosition::new(x, y).into()
    }
}
const MAIN: &str = "main";

/// The geometry noted while the app runs (written when the main window closes or goes).
#[derive(Default)]
pub struct WindowMemory(Mutex<Tracker>);

fn file(app: &AppHandle) -> Option<PathBuf> {
    crate::capture::app_data_folder(app).map(|dir| dir.join(FILE))
}

fn read(app: &AppHandle) -> Option<Kept> {
    let text = std::fs::read_to_string(file(app)?).ok()?;
    window_state::parse(&text)
}

fn monitors(app: &AppHandle) -> Vec<Area> {
    app.available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| {
            let s = m.scale_factor().max(0.1);
            let unit = if PHYSICAL { 1.0 } else { s };
            Area {
                x: f64::from(m.position().x) / unit,
                y: f64::from(m.position().y) / unit,
                width: f64::from(m.size().width) / unit,
                height: f64::from(m.size().height) / unit,
                scale: if PHYSICAL { s } else { 1.0 },
            }
        })
        .collect()
}

/// How the main window opens, from the kept file and the monitors there are now; starts the memory.
/// `min` and `default` are the configured minimum and default inner size (logical px); the place it
/// gives is in physical px (`tauri::PhysicalPosition`).
pub fn opening(app: &AppHandle, min: (f64, f64), default: (f64, f64)) -> Open {
    let kept = read(app);
    app.manage(WindowMemory(Mutex::new(Tracker::new(kept))));
    window_state::open(kept, &monitors(app), min, default)
}

/// Notes the main window's geometry after a move or resize, writes it when the window closes (into the
/// tray too) or is destroyed (the app quits). Other windows are left alone.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    if window.label() != MAIN {
        return;
    }
    match event {
        WindowEvent::Moved(_) | WindowEvent::Resized(_) => note(window),
        WindowEvent::CloseRequested { .. } => {
            note(window);
            save(window.app_handle());
        }
        WindowEvent::Destroyed => save(window.app_handle()),
        _ => {}
    }
}

fn note(window: &Window) {
    let Some(memory) = window.try_state::<WindowMemory>() else {
        return;
    };
    let (Ok(place), Ok(size)) = (window.outer_position(), window.inner_size()) else {
        return;
    };
    let s = window.scale_factor().unwrap_or(1.0).max(0.1);
    let maximized = window.is_maximized().unwrap_or(false);
    let minimized = window.is_minimized().unwrap_or(false);
    let noted = memory.0.lock();
    if let Ok(mut tracker) = noted {
        // The place in the unit of `PHYSICAL`.
        let unit = if PHYSICAL { 1.0 } else { s };
        tracker.note(
            f64::from(place.x) / unit,
            f64::from(place.y) / unit,
            f64::from(size.width) / s,
            f64::from(size.height) / s,
            maximized,
            minimized,
        );
    };
}

fn save(app: &AppHandle) {
    let Some(memory) = app.try_state::<WindowMemory>() else {
        return;
    };
    let kept = memory.0.lock().ok().and_then(|t| t.kept());
    let Some(kept) = kept else {
        return;
    };
    let Some(path) = file(app) else {
        return;
    };
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    // Written beside and renamed, so a cut-off write never leaves half a file.
    let tmp = path.with_extension("json.tmp");
    if std::fs::write(&tmp, window_state::to_json(&kept)).is_ok() {
        let _ = std::fs::rename(&tmp, &path);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[cfg(not(target_os = "macos"))]
    fn the_kept_place_is_physical_pixels_off_macos() {
        match place(-1920.0, 40.0) {
            tauri::Position::Physical(p) => assert_eq!((p.x, p.y), (-1920, 40)),
            tauri::Position::Logical(_) => panic!("expected a physical position"),
        }
    }

    #[test]
    fn the_file_name_and_main_label_are_fixed() {
        assert_eq!(FILE, "window-state.json");
        assert_eq!(MAIN, "main");
    }

    #[test]
    fn a_new_memory_has_nothing_to_keep() {
        let memory = WindowMemory::default();
        assert!(memory.0.lock().unwrap().kept().is_none());
    }
}
