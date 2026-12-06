//! The main window opens as it was left (size, place, maximised); the first start opens maximised.
//! The rules are in `crates/window-state`; this side reads the monitors and the window and keeps the
//! file `window-state.json` in the data folder (next to a portable exe in `data/`). Nothing personal is
//! kept: four numbers and a flag.

use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{AppHandle, Manager, Window, WindowEvent};
use window_state::{Area, Kept, Open, Tracker};

const FILE: &str = "window-state.json";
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
        .map(|m| Area {
            x: f64::from(m.position().x),
            y: f64::from(m.position().y),
            width: f64::from(m.size().width),
            height: f64::from(m.size().height),
            scale: m.scale_factor(),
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
        // The place in physical px: in logical px it would depend on the monitor that converts it back.
        tracker.note(
            f64::from(place.x),
            f64::from(place.y),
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
