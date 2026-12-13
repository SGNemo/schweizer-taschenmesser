//! The watched folder for bank exports (finance, package 4b; desktop only): a thin wrapper around
//! the `bank-folder` crate. Rust opens the system folder dialog and keeps the chosen folder in the
//! app data folder (`bank-folder.json`, written only here), so the webview never names a path: the
//! four commands take none. Read-only: nothing is moved, renamed or deleted in the folder. Nothing
//! is logged.

use std::path::{Path, PathBuf};

use bank_folder::{
    check_folder, check_kept, list_new, read_child, Entry, Known, ReadError, Refusal,
};
use serde::{Deserialize, Serialize};
use tauri::{ipc::Response, AppHandle, Manager as _};

#[derive(Serialize, Deserialize)]
struct Stored {
    dir: PathBuf,
}

/// In the app's data folder (`data/` next to a portable exe, so the choice moves with the stick and
/// leaves no trace on the host PC).
pub(crate) fn config_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = crate::capture::app_data_folder(app).ok_or("internal")?;
    Ok(dir.join("bank-folder.json"))
}

fn stored(app: &AppHandle) -> Option<PathBuf> {
    let bytes = std::fs::read(config_file(app).ok()?).ok()?;
    serde_json::from_slice::<Stored>(&bytes).ok().map(|s| s.dir)
}

/// The folders the check knows: the user's personal ones and the app's own.
fn known(app: &AppHandle) -> Known {
    let p = app.path();
    Known {
        personal: [
            p.home_dir(),
            p.download_dir(),
            p.desktop_dir(),
            p.document_dir(),
        ]
        .into_iter()
        .filter_map(Result::ok)
        .collect(),
        own: [
            crate::capture::app_data_folder(app).ok_or(tauri::Error::UnknownPath),
            p.app_data_dir(),
            p.app_config_dir(),
            p.app_cache_dir(),
            p.app_local_data_dir(),
            p.app_log_dir(),
        ]
        .into_iter()
        .filter_map(Result::ok)
        .collect(),
    }
}

/// Same spelling the downloads use: without the `\\?\` prefix canonicalising adds on Windows.
fn display_path(p: &Path) -> String {
    let s = p.to_string_lossy();
    if let Some(rest) = s.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{rest}")
    } else {
        s.strip_prefix(r"\\?\").unwrap_or(&s).to_string()
    }
}

/// "Ordner wählen": `set`, `refused` (nothing stored) or `cancelled`.
#[tauri::command(async)]
pub fn bank_folder_choose(app: AppHandle) -> Result<String, String> {
    use tauri_plugin_dialog::DialogExt as _;
    let Some(chosen) = app.dialog().file().blocking_pick_folder() else {
        return Ok("cancelled".into());
    };
    let path = chosen.into_path().map_err(|_| "dir")?;
    let dir = match check_folder(&path, &known(&app)) {
        Ok(dir) => dir,
        Err(Refusal::NotOwn | Refusal::Missing) => return Ok("refused".into()),
    };
    let file = config_file(&app)?;
    if let Some(parent) = file.parent() {
        std::fs::create_dir_all(parent).map_err(|_| "io")?;
    }
    let json = serde_json::to_vec(&Stored { dir }).map_err(|_| "internal")?;
    std::fs::write(file, json).map_err(|_| "io")?;
    Ok("set".into())
}

/// "Ordner nicht mehr beobachten": forgets the folder (the folder itself is untouched). Also a step
/// of "Alle Daten auf diesem Gerät löschen" (`device_wipe.rs`).
#[tauri::command(async)]
pub fn bank_folder_forget(app: AppHandle) -> Result<(), String> {
    match std::fs::remove_file(config_file(&app)?) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err("io".into()),
    }
}

#[derive(Serialize)]
pub struct Listing {
    folder: String,
    /// The folder no longer resolves (deleted, unplugged): the watch stops.
    gone: bool,
    files: Vec<Entry>,
}

/// The chosen folder and the bank files in it; `None` when no folder is chosen. The web app keeps
/// which ones it has seen (device-local), so every file is listed.
#[tauri::command(async)]
pub fn bank_folder_list(app: AppHandle) -> Result<Option<Listing>, String> {
    let Some(dir) = stored(&app) else {
        return Ok(None);
    };
    let folder = display_path(&dir);
    // The stored folder is checked again: a link swapped in since the choice is not followed.
    let checked = check_kept(&dir, &known(&app)).ok().filter(|d| *d == dir);
    let Some(dir) = checked else {
        return Ok(Some(Listing {
            folder,
            gone: true,
            files: Vec::new(),
        }));
    };
    let files = list_new(&dir, &[]).unwrap_or_default();
    Ok(Some(Listing {
        folder,
        gone: false,
        files,
    }))
}

/// The bytes of one bank file directly in the chosen folder (a plain name, ≤ 5 MB).
#[tauri::command(async)]
pub fn bank_folder_read(app: AppHandle, name: String) -> Result<Response, String> {
    let dir = stored(&app).ok_or("none")?;
    // As in the listing: only the folder as it was chosen, never where a swapped-in link points.
    if check_kept(&dir, &known(&app)).ok().as_ref() != Some(&dir) {
        return Err("gone".into());
    }
    match read_child(&dir, &name) {
        Ok(bytes) => Ok(Response::new(bytes)),
        Err(ReadError::TooLarge) => Err("tooLarge".into()),
        Err(ReadError::NotAllowed) => Err("notAllowed".into()),
        Err(ReadError::Io) => Err("io".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_paths_are_shown_unchanged() {
        assert_eq!(display_path(Path::new("/home/a/Bank")), "/home/a/Bank");
        assert_eq!(
            display_path(Path::new(r"C:\Users\a\Bank")),
            r"C:\Users\a\Bank"
        );
    }

    #[test]
    fn the_extended_length_prefix_is_dropped() {
        assert_eq!(display_path(Path::new(r"\\?\C:\Bank")), r"C:\Bank");
    }

    #[test]
    fn extended_unc_paths_become_normal_unc_paths() {
        assert_eq!(
            display_path(Path::new(r"\\?\UNC\server\share\Bank")),
            r"\\server\share\Bank"
        );
    }

    #[test]
    fn the_stored_choice_round_trips_as_a_dir_field() {
        let stored = Stored {
            dir: PathBuf::from("/x/Bank"),
        };
        let json = serde_json::to_value(&stored).unwrap();
        assert_eq!(json, serde_json::json!({ "dir": "/x/Bank" }));
        let back: Stored = serde_json::from_value(json).unwrap();
        assert_eq!(back.dir, PathBuf::from("/x/Bank"));
    }

    #[test]
    fn a_stored_file_without_a_dir_is_not_read() {
        assert!(serde_json::from_slice::<Stored>(b"{}").is_err());
        assert!(serde_json::from_slice::<Stored>(b"not json").is_err());
    }

    #[test]
    fn the_listing_has_the_fields_the_page_reads() {
        let listing = Listing {
            folder: "/x/Bank".into(),
            gone: false,
            files: vec![Entry {
                name: "a.csv".into(),
                size: 12,
                modified: 3,
            }],
        };
        let json = serde_json::to_value(&listing).unwrap();
        assert_eq!(json["folder"], "/x/Bank");
        assert_eq!(json["gone"], false);
        assert_eq!(json["files"][0]["name"], "a.csv");
        assert_eq!(json["files"][0]["size"], 12);
        assert_eq!(json["files"][0]["modified"], 3);
    }
}
