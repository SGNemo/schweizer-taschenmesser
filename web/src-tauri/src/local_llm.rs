//! Built-in local language model (stage 1 of the AI entry pipeline, 0 tokens): the desktop app, and the
//! 64-bit Android app for the chat with the "Leicht" models (CPU; no own files: the phone has no file
//! dialog of the shell, so `llm_import` exists on the desktop only).
//!
//! The model runs in this process (`crates/local-llm`, llama.cpp); nothing is sent anywhere. The only
//! network access is the model download the user confirmed in the settings: https from Hugging Face
//! only, size and SHA-256 are checked, a file that does not match is deleted. The webview passes file
//! names, never paths: models live in `<data folder>/models` (Android: the app's private data folder).
//!
//! Without the `local-llm` cargo feature the commands exist but answer "build" (the app is built
//! without llama.cpp); an armv7 APK answers "platform" (llama.cpp is built for aarch64 only). The
//! frontend then hides the feature.

// Helpers and event types are only used by the real implementation (and the tests) without the feature.
// The import helpers are desktop-only (no file dialog on the phone).
#![cfg_attr(not(all(local_llm_built, desktop)), allow(dead_code))]

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::AppHandle;

/// A model file on disk (verified: it has a `.sha256` sidecar written after the download check).
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ModelFile {
    pub file: String,
    pub bytes: u64,
}

/// What a download fetches. Built only from the catalogue below: the webview names a file, never a
/// URL, checksum or size.
#[derive(Clone, Debug)]
pub struct DownloadSpec {
    pub file: String,
    pub url: String,
    pub sha256: String,
    pub bytes: u64,
}

/// The app's model list, the same file the page shows (`web/src/core/ai/local/catalogue.json`),
/// compiled into the shell so a page cannot swap source, checksum or size.
const CATALOGUE: &str = include_str!("../../src/core/ai/local/catalogue.json");

#[derive(Deserialize)]
struct Catalogue {
    models: Vec<CatalogueModel>,
}

#[derive(Deserialize)]
struct CatalogueModel {
    repo: String,
    file: String,
    revision: Option<String>,
    bytes: u64,
    sha256: Option<String>,
}

/// The download of catalogue model `file`: pinned revision and checksum required (`unknown-model`
/// otherwise), checked again with [`check_spec`].
pub fn catalogue_spec(file: &str) -> Result<DownloadSpec, &'static str> {
    catalogue_spec_in(CATALOGUE, file)
}

fn catalogue_spec_in(json: &str, file: &str) -> Result<DownloadSpec, &'static str> {
    let catalogue: Catalogue = serde_json::from_str(json).map_err(|_| "unknown-model")?;
    let model = catalogue
        .models
        .into_iter()
        .find(|m| m.file == file)
        .ok_or("unknown-model")?;
    let (Some(revision), Some(sha256)) = (model.revision, model.sha256) else {
        return Err("unknown-model");
    };
    let plain = |s: &str| {
        !s.is_empty()
            && s.chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
    };
    let repo_ok =
        matches!(model.repo.split_once('/'), Some((org, name)) if plain(org) && plain(name));
    let revision_ok = revision.len() == 40 && revision.chars().all(|c| c.is_ascii_hexdigit());
    if !repo_ok || !revision_ok {
        return Err("unknown-model");
    }
    let spec = DownloadSpec {
        url: format!(
            "https://huggingface.co/{}/resolve/{revision}/{}",
            model.repo, model.file
        ),
        file: model.file,
        sha256,
        bytes: model.bytes,
    };
    check_spec(&spec)?;
    Ok(spec)
}

/// Hosts of Hugging Face and its CDN only.
const HOSTS: &[&str] = &["huggingface.co", "hf.co"];
const MAX_BYTES: u64 = 20 * 1024 * 1024 * 1024;

pub fn valid_file_name(name: &str) -> bool {
    let stem = name.strip_suffix(".gguf");
    matches!(stem, Some(s) if !s.is_empty() && s.len() <= 120
        && s.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_')) && !s.starts_with('.'))
}

/// `https` on the default port to a Hugging Face host, read with a URL parser (no user info).
pub fn allowed_url(url: &str) -> bool {
    let Ok(parsed) = tauri::Url::parse(url) else {
        return false;
    };
    // `domain()` is `None` for an IP address
    let Some(host) = parsed.domain() else {
        return false;
    };
    parsed.scheme() == "https"
        && parsed.port().is_none()
        && parsed.username().is_empty()
        && parsed.password().is_none()
        && HOSTS
            .iter()
            .any(|h| host == *h || host.ends_with(&format!(".{h}")))
}

pub fn check_spec(spec: &DownloadSpec) -> Result<(), &'static str> {
    if !valid_file_name(&spec.file) {
        return Err("bad-file");
    }
    if !allowed_url(&spec.url) {
        return Err("bad-url");
    }
    if spec.sha256.len() != 64 || !spec.sha256.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("bad-checksum");
    }
    if spec.bytes == 0 || spec.bytes > MAX_BYTES {
        return Err("bad-size");
    }
    Ok(())
}

pub fn models_dir(app: &AppHandle) -> Option<PathBuf> {
    #[cfg(desktop)]
    let data = crate::capture::app_data_folder(app);
    #[cfg(not(desktop))]
    let data = {
        use tauri::Manager as _;
        app.path().app_local_data_dir().ok()
    };
    data.map(|d| d.join("models"))
}

/// Largest context the shell loads a model with. A phone keeps it at 4096 tokens: the KV cache grows
/// with it, and the "Leicht" models need 0.9–2 GB at 2048 already (docs/features/local-model-eval.md).
#[cfg(not(target_os = "android"))]
pub const MAX_CONTEXT: u32 = 16384;
#[cfg(target_os = "android")]
pub const MAX_CONTEXT: u32 = 4096;

fn with_suffix(file: &Path, suffix: &str) -> PathBuf {
    let mut name = file
        .file_name()
        .map(|n| n.to_os_string())
        .unwrap_or_default();
    name.push(suffix);
    file.with_file_name(name)
}

/// `<name>.gguf.sha256`: the checksum the file had when it was downloaded or imported.
fn sidecar(file: &Path) -> PathBuf {
    with_suffix(file, ".sha256")
}

/// `<name>.gguf.verified`: size and modification time of the file when its checksum last matched
/// (A5 of the launch review). Saves hashing gigabytes on every load; any change to the file changes
/// the stamp, so the next load hashes it again.
fn stamp_path(file: &Path) -> PathBuf {
    with_suffix(file, ".verified")
}

/// Size and modification time (ns since the epoch) of `file`; `None` without a modification time.
fn file_stamp(file: &Path) -> Option<String> {
    let meta = std::fs::metadata(file).ok()?;
    let mtime = meta
        .modified()
        .ok()?
        .duration_since(std::time::UNIX_EPOCH)
        .ok()?
        .as_nanos();
    Some(format!("{}:{mtime}", meta.len()))
}

/// Records that `file` matches its checksum as it is now (right after a check).
fn write_stamp(file: &Path) {
    match file_stamp(file) {
        Some(stamp) => {
            let _ = std::fs::write(stamp_path(file), stamp);
        }
        None => {
            let _ = std::fs::remove_file(stamp_path(file));
        }
    }
}

/// Must `file` be hashed before it is loaded? Yes, unless its stamp shows it unchanged since the
/// last check that matched.
fn needs_check(file: &Path) -> bool {
    match (file_stamp(file), std::fs::read_to_string(stamp_path(file))) {
        (Some(now), Ok(saved)) => now != saved.trim(),
        _ => true,
    }
}

/// Removes a model file with its checksum and stamp (and an unfinished download of it).
fn remove_model_files(path: &Path) -> std::io::Result<()> {
    let _ = std::fs::remove_file(sidecar(path));
    let _ = std::fs::remove_file(stamp_path(path));
    let _ = std::fs::remove_file(with_suffix(path, ".part"));
    match std::fs::remove_file(path) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

/// Verified model files in `dir`: `<name>.gguf` with a `<name>.gguf.sha256` sidecar.
pub fn list_models(dir: &Path) -> Vec<ModelFile> {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut out: Vec<ModelFile> = entries
        .filter_map(|e| e.ok())
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().into_owned();
            let meta = e.metadata().ok()?;
            let verified = valid_file_name(&name) && meta.is_file() && sidecar(&e.path()).is_file();
            verified.then_some(ModelFile {
                file: name,
                bytes: meta.len(),
            })
        })
        .collect();
    out.sort_by(|a, b| a.file.cmp(&b.file));
    out
}

/// Unfinished downloads in `dir`: every `<name>.gguf.part`, listed as `<name>.gguf` with the bytes
/// already on disk (a second download of the same file resumes from there).
pub fn list_partials(dir: &Path) -> Vec<ModelFile> {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut out: Vec<ModelFile> = entries
        .filter_map(|e| e.ok())
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().into_owned();
            let file = name.strip_suffix(".part")?;
            let meta = e.metadata().ok()?;
            (valid_file_name(file) && meta.is_file()).then(|| ModelFile {
                file: file.to_owned(),
                bytes: meta.len(),
            })
        })
        .collect();
    out.sort_by(|a, b| a.file.cmp(&b.file));
    out
}

/// Head room a download leaves on the volume (the OS and the app need some to keep working).
const SPACE_RESERVE: u64 = 200 * 1024 * 1024;

/// Bytes a download of `total` still has to write when `have` bytes are already in its `.part`
/// (a part larger than the file is thrown away by the download, which then starts over).
pub fn remaining_bytes(total: u64, have: u64) -> u64 {
    if have > total {
        total
    } else {
        total - have
    }
}

/// Whether a download that still has to write `remaining` bytes fits: `free` must leave the
/// reserve. Unknown free space lets it go ahead (the size and checksum check stays the gate).
pub fn has_room(free: Option<u64>, remaining: u64) -> bool {
    match free {
        Some(free) => free >= remaining.saturating_add(SPACE_RESERVE),
        None => true,
    }
}

/// Prefix of the files the user added from their own disk ("Eigene GGUF-Datei"). No catalogue file
/// starts with it, so an own file can never pass for a catalogue model (the webview resolves the
/// entry stage and the planner through the catalogue only).
pub const OWN_PREFIX: &str = "own-";
/// Longest cleaned stem of an own file: `own-` + 40 + `-99.gguf` stays far below the 60 characters a
/// chat may store as its model.
const OWN_STEM_MAX: usize = 40;
/// A GGUF file starts with these four bytes.
pub const GGUF_MAGIC: &[u8; 4] = b"GGUF";
/// Smaller files cannot hold a language model.
const OWN_MIN_BYTES: u64 = 1024 * 1024;

/// The name an imported file gets in the models folder: `own-<cleaned stem>.gguf`, with `-2`, `-3`, …
/// when `taken` says the name is in use. `None` when 99 names are taken.
pub fn own_file_name(original: &str, taken: impl Fn(&str) -> bool) -> Option<String> {
    let stem = original.rsplit(['/', '\\']).next().unwrap_or(original);
    let stem = match stem.len().checked_sub(5) {
        Some(cut) if stem.is_char_boundary(cut) && stem[cut..].eq_ignore_ascii_case(".gguf") => {
            &stem[..cut]
        }
        _ => stem,
    };
    let mut clean = String::new();
    for c in stem.chars() {
        let c = if c.is_ascii_alphanumeric() || matches!(c, '.' | '_') {
            c
        } else {
            '-'
        };
        if c == '-' && (clean.is_empty() || clean.ends_with('-')) {
            continue;
        }
        clean.push(c);
        if clean.len() >= OWN_STEM_MAX {
            break;
        }
    }
    let clean = clean.trim_matches(['-', '.']);
    let clean = if clean.is_empty() { "model" } else { clean };
    (1..100).find_map(|n| {
        let name = if n == 1 {
            format!("{OWN_PREFIX}{clean}.gguf")
        } else {
            format!("{OWN_PREFIX}{clean}-{n}.gguf")
        };
        (valid_file_name(&name) && !taken(&name)).then_some(name)
    })
}

/// Can the picked file be a model at all? Checked before anything is copied.
pub fn check_import(header: &[u8], bytes: u64) -> Result<(), &'static str> {
    if !header.starts_with(GGUF_MAGIC) {
        return Err("not-gguf");
    }
    if !(OWN_MIN_BYTES..=MAX_BYTES).contains(&bytes) {
        return Err("bad-size");
    }
    Ok(())
}

/// Copies `from` to `to` and returns the SHA-256 (lower-case hex) of what was copied; `None` when
/// `cancel` was set meanwhile. `progress` gets the bytes copied so far.
#[cfg(desktop)] // `sha2` is a desktop dependency: own files are imported on the desktop only
pub fn copy_hashed(
    mut from: impl std::io::Read,
    to: &mut impl std::io::Write,
    cancel: &std::sync::atomic::AtomicBool,
    mut progress: impl FnMut(u64),
) -> std::io::Result<Option<String>> {
    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    let mut done = 0u64;
    loop {
        if cancel.load(std::sync::atomic::Ordering::Relaxed) {
            return Ok(None);
        }
        let n = match from.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => n,
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(e),
        };
        hasher.update(&buf[..n]);
        to.write_all(&buf[..n])?;
        done += n as u64;
        progress(done);
    }
    to.flush()?;
    Ok(Some(crate::exchange_store::hex(&hasher.finalize())))
}

#[cfg(local_llm_built)]
mod real {
    use super::*;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Arc, Mutex};
    use tauri::ipc::Channel;
    use tauri::State;

    #[derive(Default)]
    pub struct LocalLlm {
        loaded: Mutex<Option<(String, Arc<local_llm::Worker>)>>,
        generating: Mutex<Option<Arc<AtomicBool>>>,
        downloading: Mutex<Option<Arc<AtomicBool>>>,
    }

    impl LocalLlm {
        pub fn new() -> Self {
            Self::default()
        }

        /// "Alle Daten löschen": cancels a running download and generation and waits (at most
        /// 5 s) until both have let go, then frees a loaded model, so the folder can be deleted
        /// (Windows keeps open and mapped files locked). Best effort: a download stuck in a read
        /// or a generation just starting can keep the folder; the step then reports a failure.
        pub(crate) fn release(&self) {
            let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
            loop {
                // a download holds its file, a generation its own handle on the model
                let busy = [&self.downloading, &self.generating]
                    .iter()
                    .filter(|slot| match slot.lock() {
                        Ok(slot) => slot
                            .as_ref()
                            .map(|flag| flag.store(true, Ordering::Relaxed))
                            .is_some(),
                        Err(_) => false,
                    })
                    .count();
                if busy == 0 || std::time::Instant::now() >= deadline {
                    break;
                }
                std::thread::sleep(std::time::Duration::from_millis(50));
            }
            let old = self.loaded.lock().ok().and_then(|mut l| l.take());
            drop(old);
        }
    }

    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct Loaded {
        file: String,
        info: local_llm::ModelInfo,
    }

    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct Status {
        unavailable: Option<&'static str>,
        models: Vec<ModelFile>,
        loaded: Option<Loaded>,
        devices: Vec<local_llm::BackendDevice>,
        folder: Option<String>,
        /// Free space on the volume of the models folder; `None` when it cannot be read.
        free_bytes: Option<u64>,
        /// Unfinished downloads (`<name>.gguf.part`) as `<name>.gguf` with the bytes so far.
        partials: Vec<ModelFile>,
    }

    #[derive(Serialize, Clone)]
    #[serde(rename_all = "camelCase", tag = "event", content = "data")]
    pub enum ProgressEvent {
        Progress { done: u64, total: u64 },
    }

    #[derive(Serialize, Clone)]
    #[serde(rename_all = "camelCase", tag = "event", content = "data")]
    pub enum TokenEvent {
        Piece { text: String },
    }

    fn dir(app: &AppHandle) -> Result<PathBuf, String> {
        models_dir(app).ok_or_else(|| "no-data-dir".to_owned())
    }

    #[tauri::command]
    pub async fn llm_status(app: AppHandle, state: State<'_, LocalLlm>) -> Result<Status, String> {
        let supported = local_llm::cpu_supported();
        let devices = if supported {
            tauri::async_runtime::spawn_blocking(local_llm::backend_devices)
                .await
                .map_err(|_| "internal".to_owned())?
        } else {
            Vec::new()
        };
        let folder = models_dir(&app);
        let loaded = state
            .loaded
            .lock()
            .map_err(|_| "internal")?
            .as_ref()
            .map(|(file, w)| Loaded {
                file: file.clone(),
                info: w.info.clone(),
            });
        Ok(Status {
            unavailable: (!supported).then_some("cpu"),
            models: folder.as_deref().map(list_models).unwrap_or_default(),
            loaded,
            devices,
            free_bytes: folder
                .as_deref()
                .and_then(crate::exchange_files::free_bytes),
            partials: folder.as_deref().map(list_partials).unwrap_or_default(),
            folder: folder.map(|d| d.display().to_string()),
        })
    }

    #[tauri::command]
    pub async fn llm_download(
        app: AppHandle,
        state: State<'_, LocalLlm>,
        file: String,
        on_event: Channel<ProgressEvent>,
    ) -> Result<(), String> {
        // the page names the catalogue file; source, checksum and size come from Rust
        let spec = catalogue_spec(&file).map_err(str::to_owned)?;
        let models = dir(&app)?;
        let dest = models.join(&spec.file);
        // Enough room for what is still missing (the `.part` stays either way)?
        let have = std::fs::metadata(models.join(format!("{}.part", spec.file)))
            .map(|m| m.len())
            .unwrap_or(0);
        if !has_room(
            crate::exchange_files::free_bytes(&models),
            remaining_bytes(spec.bytes, have),
        ) {
            return Err("no-space".into());
        }
        let cancel = Arc::new(AtomicBool::new(false));
        {
            let mut slot = state.downloading.lock().map_err(|_| "internal")?;
            if slot.is_some() {
                return Err("busy".into());
            }
            *slot = Some(cancel.clone());
        }
        let result = tauri::async_runtime::spawn_blocking({
            let spec = spec.clone();
            let dest = dest.clone();
            move || {
                let mut last = 0u64;
                local_llm::download_verified(
                    &spec.url,
                    &dest,
                    &spec.sha256,
                    spec.bytes,
                    &cancel,
                    |p| {
                        // About one event per MiB keeps the IPC quiet.
                        if p.done == p.total
                            || p.done.saturating_sub(last) >= 1 << 20
                            || p.done == 0
                        {
                            last = p.done;
                            let _ = on_event.send(ProgressEvent::Progress {
                                done: p.done,
                                total: p.total,
                            });
                        }
                    },
                )
            }
        })
        .await;
        *state.downloading.lock().map_err(|_| "internal")? = None;
        match result.map_err(|_| "internal".to_owned())? {
            Ok(()) => {
                std::fs::write(sidecar(&dest), spec.sha256.to_lowercase())
                    .map_err(|_| "io".to_owned())?;
                write_stamp(&dest); // just checked by the download
                Ok(())
            }
            Err(local_llm::DownloadError::Cancelled) => Err("cancelled".into()),
            Err(local_llm::DownloadError::ChecksumMismatch { .. }) => Err("checksum".into()),
            Err(local_llm::DownloadError::SizeMismatch { .. }) => Err("size".into()),
            Err(local_llm::DownloadError::Http(_)) => Err("network".into()),
            Err(_) => Err("io".into()),
        }
    }

    /// What "Eigene GGUF-Datei hinzufügen" put into the models folder.
    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct Imported {
        file: String,
        bytes: u64,
        sha256: String,
        /// The picked file's own name (without folder), for the label the user can change.
        name: String,
    }

    /// "Eigene GGUF-Datei hinzufügen": the user picks a file in the shell's own dialog (the webview
    /// never sees a path), it is checked for the GGUF header and size, copied into the models folder
    /// as `own-<name>.gguf` while its SHA-256 is computed, and the checksum sidecar marks it complete.
    /// `None` when the dialog was closed. Shares the download slot: one transfer at a time, and
    /// `llm_download_cancel` / "Alle Daten löschen" stop it. Desktop only.
    #[cfg(desktop)]
    #[tauri::command]
    pub async fn llm_import(
        app: AppHandle,
        state: State<'_, LocalLlm>,
        on_event: Channel<ProgressEvent>,
    ) -> Result<Option<Imported>, String> {
        use std::io::Read as _;
        use tauri::Manager as _;
        use tauri_plugin_dialog::DialogExt as _;
        if !local_llm::cpu_supported() {
            return Err("cpu".into());
        }
        let models = dir(&app)?;
        // A copy cut off by a crash leaves an `own-….part` the page cannot offer to discard: gone here.
        if state.downloading.lock().map_err(|_| "internal")?.is_none() {
            for part in list_partials(&models) {
                if part.file.starts_with(OWN_PREFIX) {
                    let _ = std::fs::remove_file(models.join(format!("{}.part", part.file)));
                }
            }
        }
        let lang = crate::capture::native_lang(&app);
        let mut dialog = app
            .dialog()
            .file()
            .set_title(crate::texts::llm_import_title(lang))
            .add_filter("GGUF", &["gguf"]);
        if let Some(window) = app.get_webview_window("main") {
            dialog = dialog.set_parent(&window);
        }
        let picked = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_file())
            .await
            .map_err(|_| "internal".to_owned())?;
        let Some(source) = picked.and_then(|f| f.into_path().ok()) else {
            return Ok(None);
        };
        let name = source
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        let mut input = std::fs::File::open(&source).map_err(|_| "io".to_owned())?;
        let meta = input.metadata().map_err(|_| "io".to_owned())?;
        if !meta.is_file() {
            return Err("not-gguf".into());
        }
        let bytes = meta.len();
        let mut header = [0u8; 4];
        let header = match input.read_exact(&mut header) {
            Ok(()) => &header[..],
            Err(_) => &[][..],
        };
        check_import(header, bytes).map_err(str::to_owned)?;
        std::fs::create_dir_all(&models).map_err(|_| "io".to_owned())?;
        if !has_room(crate::exchange_files::free_bytes(&models), bytes) {
            return Err("no-space".into());
        }
        let cancel = Arc::new(AtomicBool::new(false));
        {
            let mut slot = state.downloading.lock().map_err(|_| "internal")?;
            if slot.is_some() {
                return Err("busy".into());
            }
            *slot = Some(cancel.clone());
        }
        let result = tauri::async_runtime::spawn_blocking({
            let models = models.clone();
            let cancel = cancel.clone();
            move || -> Result<Imported, String> {
                let taken = |n: &str| {
                    let p = models.join(n);
                    p.exists() || sidecar(&p).exists() || models.join(format!("{n}.part")).exists()
                };
                let file = own_file_name(&name, taken).ok_or("io")?;
                let dest = models.join(&file);
                let part = models.join(format!("{file}.part"));
                // start over from the header: the four bytes above were only a look
                let input = std::fs::File::open(&source).map_err(|_| "io")?;
                let mut out = std::fs::File::create(&part).map_err(|_| "io")?;
                let mut last = 0u64;
                let copied = copy_hashed(input, &mut out, &cancel, |done| {
                    if done == bytes || done.saturating_sub(last) >= 8 << 20 {
                        last = done;
                        let _ = on_event.send(ProgressEvent::Progress { done, total: bytes });
                    }
                });
                drop(out);
                let fail = |code: &str| {
                    let _ = std::fs::remove_file(&part);
                    code.to_owned()
                };
                let sha256 = match copied {
                    Ok(Some(sha)) => sha,
                    Ok(None) => return Err(fail("cancelled")),
                    Err(_) => return Err(fail("io")),
                };
                // the file changed while it was copied: not what the user picked
                if std::fs::metadata(&part).map(|m| m.len()).ok() != Some(bytes) {
                    return Err(fail("size"));
                }
                std::fs::rename(&part, &dest).map_err(|_| fail("io"))?;
                if std::fs::write(sidecar(&dest), &sha256).is_err() {
                    let _ = std::fs::remove_file(&dest);
                    return Err("io".into());
                }
                write_stamp(&dest); // the checksum was taken from these very bytes
                Ok(Imported {
                    file,
                    bytes,
                    sha256,
                    name,
                })
            }
        })
        .await;
        *state.downloading.lock().map_err(|_| "internal")? = None;
        result.map_err(|_| "internal".to_owned())?.map(Some)
    }

    #[tauri::command]
    pub fn llm_download_cancel(state: State<'_, LocalLlm>) {
        if let Ok(slot) = state.downloading.lock() {
            if let Some(flag) = slot.as_ref() {
                flag.store(true, Ordering::Relaxed);
            }
        }
    }

    #[tauri::command]
    pub async fn llm_remove(
        app: AppHandle,
        state: State<'_, LocalLlm>,
        file: String,
    ) -> Result<(), String> {
        if !valid_file_name(&file) {
            return Err("bad-file".into());
        }
        {
            let mut loaded = state.loaded.lock().map_err(|_| "internal")?;
            if loaded.as_ref().is_some_and(|(f, _)| *f == file) {
                *loaded = None; // drops the worker: the model is freed before the file goes
            }
        }
        let path = dir(&app)?.join(&file);
        remove_model_files(&path).map_err(|_| "io".to_owned())
    }

    /// A5: the file must still have the checksum of its download or import. Hashed again when its
    /// size or modification time changed since the last match; a file that no longer matches is
    /// removed (the page says so and offers the download again).
    fn verify_before_load(path: &Path) -> Result<(), String> {
        if !needs_check(path) {
            return Ok(());
        }
        let expected = std::fs::read_to_string(sidecar(path)).map_err(|_| "io".to_owned())?;
        let before = file_stamp(path);
        match local_llm::file_matches_sha256(path, &expected) {
            Ok(true) => {
                // Changed while it was read? Then no stamp: the next load checks again.
                if before.is_some() && file_stamp(path) == before {
                    write_stamp(path);
                }
                Ok(())
            }
            Ok(false) => {
                let _ = remove_model_files(path);
                Err("checksum".into())
            }
            Err(_) => Err("io".into()),
        }
    }

    #[tauri::command]
    pub async fn llm_load(
        app: AppHandle,
        state: State<'_, LocalLlm>,
        file: String,
        gpu: bool,
        context: u32,
    ) -> Result<local_llm::ModelInfo, String> {
        if !valid_file_name(&file) {
            return Err("bad-file".into());
        }
        let path = dir(&app)?.join(&file);
        if !sidecar(&path).is_file() || !path.is_file() {
            return Err("not-downloaded".into());
        }
        *state.loaded.lock().map_err(|_| "internal")? = None; // free the old model first
        let checked = path.clone();
        tauri::async_runtime::spawn_blocking(move || verify_before_load(&checked))
            .await
            .map_err(|_| "internal".to_owned())??;
        let worker = tauri::async_runtime::spawn_blocking(move || {
            let gpu_layers = if gpu && local_llm::backend_devices().iter().any(|d| d.gpu) {
                999
            } else {
                0
            };
            local_llm::Worker::spawn(
                &path,
                &local_llm::LoadParams {
                    gpu_layers,
                    context: context.clamp(1024, MAX_CONTEXT),
                    threads: None,
                },
            )
        })
        .await
        .map_err(|_| "internal".to_owned())?
        .map_err(|e| e.to_string())?;
        let info = worker.info.clone();
        *state.loaded.lock().map_err(|_| "internal")? = Some((file, Arc::new(worker)));
        Ok(info)
    }

    #[tauri::command]
    pub async fn llm_unload(state: State<'_, LocalLlm>) -> Result<(), String> {
        llm_cancel(state.clone());
        let old = state.loaded.lock().map_err(|_| "internal")?.take();
        // Dropping joins the worker thread; keep that off the async runtime.
        tauri::async_runtime::spawn_blocking(move || drop(old))
            .await
            .map_err(|_| "internal".to_owned())
    }

    #[tauri::command]
    pub async fn llm_generate(
        state: State<'_, LocalLlm>,
        prompt: String,
        grammar: Option<String>,
        max_tokens: u32,
        // Optional (chat profiles); left out = greedy, as the entry pipeline always runs.
        sampling: Option<local_llm::Sampling>,
        on_token: Channel<TokenEvent>,
    ) -> Result<local_llm::GenerateResult, String> {
        let worker = state
            .loaded
            .lock()
            .map_err(|_| "internal")?
            .as_ref()
            .map(|(_, w)| w.clone())
            .ok_or_else(|| "not-loaded".to_owned())?;
        let cancel = Arc::new(AtomicBool::new(false));
        *state.generating.lock().map_err(|_| "internal")? = Some(cancel.clone());
        let request = local_llm::GenerateRequest {
            prompt,
            grammar,
            max_tokens: max_tokens.clamp(1, 2048),
            sampling: sampling.unwrap_or_default(),
        };
        let result = tauri::async_runtime::spawn_blocking(move || {
            worker.generate(request, cancel, move |piece| {
                on_token
                    .send(TokenEvent::Piece {
                        text: piece.to_owned(),
                    })
                    .is_ok()
            })
        })
        .await
        .map_err(|_| "internal".to_owned())?;
        *state.generating.lock().map_err(|_| "internal")? = None;
        result.map_err(|e| e.to_string())
    }

    #[tauri::command]
    pub fn llm_cancel(state: State<'_, LocalLlm>) {
        if let Ok(slot) = state.generating.lock() {
            if let Some(flag) = slot.as_ref() {
                flag.store(true, Ordering::Relaxed);
            }
        }
    }
}

#[cfg(not(local_llm_built))]
mod real {
    use super::*;
    use tauri::ipc::Channel;

    /// State of the stub: nothing to hold.
    pub struct LocalLlm;

    impl LocalLlm {
        pub fn new() -> Self {
            Self
        }

        /// Nothing is ever loaded without the feature.
        pub(crate) fn release(&self) {}
    }

    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct Status {
        unavailable: Option<&'static str>,
        models: Vec<ModelFile>,
        loaded: Option<()>,
        devices: Vec<()>,
        folder: Option<String>,
        free_bytes: Option<u64>,
        partials: Vec<ModelFile>,
    }

    #[derive(Serialize, Clone)]
    #[serde(rename_all = "camelCase", tag = "event", content = "data")]
    pub enum ProgressEvent {
        Progress { done: u64, total: u64 },
    }

    #[derive(Serialize, Clone)]
    #[serde(rename_all = "camelCase", tag = "event", content = "data")]
    pub enum TokenEvent {
        Piece { text: String },
    }

    const BUILD: &str = "build";
    /// Why the model is missing: a 32-bit Android build never has it, any other build lacks the feature.
    const MISSING: &str = if cfg!(all(target_os = "android", not(target_arch = "aarch64"))) {
        "platform"
    } else {
        BUILD
    };

    #[tauri::command]
    pub async fn llm_status(app: AppHandle) -> Result<Status, String> {
        Ok(Status {
            unavailable: Some(MISSING),
            models: Vec::new(),
            loaded: None,
            devices: Vec::new(),
            folder: models_dir(&app).map(|d| d.display().to_string()),
            free_bytes: None,
            partials: Vec::new(),
        })
    }

    #[tauri::command]
    pub async fn llm_download(
        _file: String,
        _on_event: Channel<ProgressEvent>,
    ) -> Result<(), String> {
        Err(BUILD.into())
    }

    #[tauri::command]
    pub async fn llm_import(_on_event: Channel<ProgressEvent>) -> Result<(), String> {
        Err(BUILD.into())
    }

    #[tauri::command]
    pub fn llm_download_cancel() {}

    #[tauri::command]
    pub async fn llm_remove(_file: String) -> Result<(), String> {
        Err(BUILD.into())
    }

    #[tauri::command]
    pub async fn llm_load(_file: String, _gpu: bool, _context: u32) -> Result<(), String> {
        Err(BUILD.into())
    }

    #[tauri::command]
    pub async fn llm_unload() -> Result<(), String> {
        Ok(())
    }

    #[tauri::command]
    pub async fn llm_generate(
        _prompt: String,
        _grammar: Option<String>,
        _max_tokens: u32,
        _sampling: Option<serde_json::Value>,
        _on_token: Channel<TokenEvent>,
    ) -> Result<(), String> {
        Err(BUILD.into())
    }

    #[tauri::command]
    pub fn llm_cancel() {}
}

pub use real::*;

#[cfg(test)]
mod tests {
    use super::*;

    fn spec(over: impl FnOnce(&mut DownloadSpec)) -> DownloadSpec {
        let mut s = DownloadSpec {
            file: "Model-Q4_K_M.gguf".into(),
            url: "https://huggingface.co/org/repo/resolve/main/Model-Q4_K_M.gguf".into(),
            sha256: "a".repeat(64),
            bytes: 1_000_000,
        };
        over(&mut s);
        s
    }

    #[test]
    fn accepts_a_normal_spec() {
        assert_eq!(check_spec(&spec(|_| {})), Ok(()));
        assert!(allowed_url("https://cas-bridge.xethub.hf.co/x/y"));
        assert!(allowed_url("https://cdn-lfs.huggingface.co/repos/a"));
    }

    #[test]
    fn every_catalogue_model_has_a_pinned_download() {
        let catalogue: Catalogue = serde_json::from_str(CATALOGUE).unwrap();
        assert!(!catalogue.models.is_empty());
        for m in &catalogue.models {
            let spec = catalogue_spec(&m.file).unwrap();
            assert_eq!(spec.bytes, m.bytes);
            assert!(spec
                .url
                .starts_with(&format!("https://huggingface.co/{}/resolve/", m.repo)));
            assert!(spec.url.ends_with(&format!("/{}", m.file)));
        }
    }

    #[test]
    fn only_catalogue_files_with_revision_and_checksum_download() {
        assert_eq!(catalogue_spec("evil.gguf").unwrap_err(), "unknown-model");
        let sha = "a".repeat(64);
        let rev = "b".repeat(40);
        let one = |repo: &str, rev: Option<&str>, sha: Option<&str>| {
            serde_json::json!({ "models": [{
                "repo": repo, "file": "m.gguf", "revision": rev, "bytes": 10, "sha256": sha
            }]})
            .to_string()
        };
        assert!(catalogue_spec_in(&one("o/r", Some(&rev), Some(&sha)), "m.gguf").is_ok());
        for json in [
            one("o/r", None, Some(&sha)),
            one("o/r", Some(&rev), None),
            one("o/r", Some("main"), Some(&sha)),
            one("o/../r", Some(&rev), Some(&sha)),
            one("o", Some(&rev), Some(&sha)),
            one("o/r?x=", Some(&rev), Some(&sha)),
        ] {
            assert_eq!(
                catalogue_spec_in(&json, "m.gguf").unwrap_err(),
                "unknown-model",
                "{json}"
            );
        }
    }

    #[test]
    fn rejects_paths_hosts_and_bad_checksums() {
        for bad in [
            "../x.gguf",
            "a/b.gguf",
            "a\\b.gguf",
            ".hidden.gguf",
            "x.bin",
            ".gguf",
            "x y.gguf",
        ] {
            assert!(!valid_file_name(bad), "{bad}");
        }
        for url in [
            "http://huggingface.co/a",
            "https://evilhuggingface.co/a",
            "https://huggingface.co.evil.org/a",
            "https://user@huggingface.co/a",
            "https://huggingface.co:8443/a",
            "https://example.org/a",
            "file:///etc/passwd",
        ] {
            assert!(!allowed_url(url), "{url}");
        }
        assert_eq!(
            check_spec(&spec(|s| s.sha256 = "zz".into())),
            Err("bad-checksum")
        );
        assert_eq!(check_spec(&spec(|s| s.bytes = 0)), Err("bad-size"));
        assert_eq!(check_spec(&spec(|s| s.bytes = u64::MAX)), Err("bad-size"));
    }

    #[test]
    fn a_stamp_skips_the_check_until_the_file_changes() {
        let dir = std::env::temp_dir().join(format!("nemo-stamp-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("m.gguf");
        std::fs::write(&file, b"weights").unwrap();
        assert!(needs_check(&file), "never checked");
        write_stamp(&file);
        assert!(!needs_check(&file), "unchanged since the check");
        std::fs::write(&file, b"weights, swapped").unwrap();
        assert!(needs_check(&file), "changed after the check");
        write_stamp(&file);
        std::fs::write(stamp_path(&file), "1:2").unwrap();
        assert!(needs_check(&file), "a stamp that does not fit");
        std::fs::write(sidecar(&file), "x").unwrap();
        remove_model_files(&file).unwrap();
        assert!(!file.exists() && !sidecar(&file).exists() && !stamp_path(&file).exists());
        assert!(remove_model_files(&file).is_ok(), "already gone is fine");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn lists_only_verified_files() {
        let dir = std::env::temp_dir().join(format!("nemo-models-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("ok.gguf"), vec![0u8; 10]).unwrap();
        std::fs::write(dir.join("ok.gguf.sha256"), "x").unwrap();
        std::fs::write(dir.join("unverified.gguf"), vec![0u8; 5]).unwrap();
        std::fs::write(dir.join("partial.gguf.part"), vec![0u8; 5]).unwrap();
        assert_eq!(
            list_models(&dir),
            vec![ModelFile {
                file: "ok.gguf".into(),
                bytes: 10
            }]
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn lists_partial_downloads_by_their_model_name() {
        let dir = std::env::temp_dir().join(format!("nemo-partials-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("b.gguf.part"), vec![0u8; 7]).unwrap();
        std::fs::write(dir.join("a.gguf.part"), vec![0u8; 3]).unwrap();
        std::fs::write(dir.join("done.gguf"), vec![0u8; 9]).unwrap();
        std::fs::write(dir.join("other.bin.part"), vec![0u8; 2]).unwrap();
        std::fs::write(dir.join(".gguf.part"), vec![0u8; 2]).unwrap();
        std::fs::create_dir_all(dir.join("folder.gguf.part")).unwrap();
        assert_eq!(
            list_partials(&dir),
            vec![
                ModelFile {
                    file: "a.gguf".into(),
                    bytes: 3
                },
                ModelFile {
                    file: "b.gguf".into(),
                    bytes: 7
                }
            ]
        );
        assert!(list_partials(&dir.join("missing")).is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn checks_the_room_for_the_missing_bytes() {
        const MIB: u64 = 1024 * 1024;
        assert_eq!(remaining_bytes(1000, 0), 1000);
        assert_eq!(remaining_bytes(1000, 400), 600);
        assert_eq!(remaining_bytes(1000, 1000), 0);
        // a part larger than the file is discarded: the whole file is missing again
        assert_eq!(remaining_bytes(1000, 1500), 1000);
        assert!(has_room(None, u64::MAX));
        assert!(has_room(Some(1000 * MIB), 800 * MIB));
        assert!(!has_room(Some(1000 * MIB - 1), 800 * MIB));
        assert!(has_room(Some(200 * MIB), 0));
        assert!(!has_room(Some(u64::MAX - 1), u64::MAX));
    }

    #[test]
    fn names_own_files_apart_from_the_catalogue() {
        let none = |_: &str| false;
        assert_eq!(
            own_file_name("C:\\Modelle\\Mistral 7B (Q4_K_M).GGUF", none).as_deref(),
            Some("own-Mistral-7B-Q4_K_M.gguf")
        );
        assert_eq!(
            own_file_name("/home/a/.hidden.gguf", none).as_deref(),
            Some("own-hidden.gguf")
        );
        assert_eq!(
            own_file_name("äöü.gguf", none).as_deref(),
            Some("own-model.gguf")
        );
        let long = own_file_name(&format!("{}.gguf", "x".repeat(300)), none).unwrap();
        assert_eq!(long, format!("own-{}.gguf", "x".repeat(40)));
        assert!(valid_file_name(&long));
        // a name in use gets a number; a full range gives up
        let taken = |n: &str| n == "own-a.gguf" || n == "own-a-2.gguf";
        assert_eq!(
            own_file_name("a.gguf", taken).as_deref(),
            Some("own-a-3.gguf")
        );
        assert_eq!(own_file_name("a.gguf", |_| true), None);
    }

    #[test]
    fn imports_only_gguf_files_of_a_model_size() {
        assert_eq!(check_import(b"GGUF\x03", 2 << 20), Ok(()));
        assert_eq!(check_import(b"PK\x03\x04", 2 << 20), Err("not-gguf"));
        assert_eq!(check_import(b"", 2 << 20), Err("not-gguf"));
        assert_eq!(check_import(b"GGUF", 1000), Err("bad-size"));
        assert_eq!(check_import(b"GGUF", MAX_BYTES + 1), Err("bad-size"));
    }

    #[test]
    fn copies_and_hashes_or_stops_when_cancelled() {
        use std::sync::atomic::{AtomicBool, Ordering};
        let data = b"abc".repeat(1000);
        let mut out = Vec::new();
        let mut seen = 0;
        let sha = copy_hashed(&data[..], &mut out, &AtomicBool::new(false), |d| seen = d)
            .unwrap()
            .unwrap();
        assert_eq!(out, data);
        assert_eq!(seen, 3000);
        // sha256("abc" × 1000), as `sha256sum` prints it
        use sha2::{Digest, Sha256};
        assert_eq!(sha, crate::exchange_store::hex(&Sha256::digest(&data)));
        assert_eq!(sha.len(), 64);
        let cancel = AtomicBool::new(false);
        cancel.store(true, Ordering::Relaxed);
        assert_eq!(
            copy_hashed(&data[..], &mut Vec::new(), &cancel, |_| {}).unwrap(),
            None
        );
    }
}
