//! Torrent part of the Downloads module (desktop only): thin wrapper around the `torrent` crate.
//! The webview hands over a magnet link, or a `.torrent` file Rust itself holds: one the user picked
//! in the shell's own dialog (`torrent_pick_file`) or one a start of the app was given (OS
//! association). A path the page made up is refused, and so is any network path (UNC, `\\?\`):
//! reading it would send the Windows sign-in to that host. Nothing is searched, nothing downloaded
//! is opened or run. The engine starts on the first call (the module
//! only makes that call after the user switched the torrent part on and confirmed the notice).

use std::{
    path::{Path, PathBuf},
    sync::Arc,
    time::Duration,
};

use ::torrent::{Engine, EngineConfig, Preview, SeedLimits, Source, TorrentInfo};
use serde::Deserialize;
use tauri::{ipc::Channel, AppHandle, Emitter as _, Manager as _, State};
use tokio::sync::Mutex;

/// A magnet link needs peers to tell us what is inside; give up after this long. Only that wait is
/// limited (inside the engine): an add whose metadata is there runs to its end.
const METADATA_TIMEOUT: Duration = Duration::from_secs(90);

#[derive(Default)]
pub struct Torrents {
    engine: Mutex<Option<Arc<Engine>>>,
    watchers: Arc<std::sync::Mutex<Vec<Channel<Vec<TorrentInfo>>>>>,
    /// Set by a stop outside the page (tray, closing into the tray while idle): no configure
    /// starts the engine again until the page asks with `resume` (a click there).
    held: std::sync::atomic::AtomicBool,
    /// Moves with every stop: a watch loop of an older engine ends at its next tick.
    generation: Arc<std::sync::atomic::AtomicU64>,
    /// Generation + 1 of the running watch loop (0: none).
    loop_of: Arc<std::sync::atomic::AtomicU64>,
    /// `.torrent` files Rust handed to the page (newest last): only these are read.
    files: std::sync::Mutex<Vec<String>>,
}

/// How many picked or forwarded `.torrent` files stay readable.
const MAX_HELD: usize = 8;

impl Torrents {
    /// Lets the page use `path` (a pick in the shell's dialog, or an OS association start).
    pub fn hold(&self, path: String) {
        let mut files = self.files.lock().unwrap_or_else(|e| e.into_inner());
        files.retain(|p| *p != path);
        files.push(path);
        if files.len() > MAX_HELD {
            files.remove(0);
        }
    }

    fn holds(&self, path: &str) -> bool {
        self.files
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .iter()
            .any(|p| p == path)
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentSettings {
    /// Only read when the engine starts (a change needs "turn off, turn on").
    dht: bool,
    upnp: bool,
    /// KB/s, 0 = unlimited.
    upload_kb: u64,
    download_kb: u64,
    /// 0 = no limit.
    seed_ratio: f64,
    /// Minutes, 0 = no limit.
    seed_minutes: u64,
    /// The user asked for the engine (a click): ends a stop made outside the page.
    #[serde(default)]
    resume: bool,
}

/// What the user handed over: a pasted magnet link, or a `.torrent` path Rust handed to the page.
#[derive(Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "camelCase")]
pub enum SourceIn {
    Magnet(String),
    File(String),
}

/// A `.torrent` path the page may use: local (no UNC, no `\\?\`) and handed out by Rust. Nothing
/// is opened here.
fn allowed_file(state: &Torrents, path: &str) -> Result<PathBuf, String> {
    if !::os_association::local_path(path) {
        return Err("network-path".into());
    }
    if !state.holds(path) {
        return Err("file".into());
    }
    Ok(PathBuf::from(path))
}

/// Reads an allowed `.torrent` file (size-capped). Blocking: async commands run it on a blocking
/// thread ([`load`]).
fn read_torrent(path: &Path) -> Result<Source, String> {
    let is_torrent = path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("torrent"));
    let meta = std::fs::metadata(path).map_err(|_| "file".to_string())?;
    if !is_torrent || !meta.is_file() || meta.len() > ::torrent::MAX_TORRENT_FILE as u64 {
        return Err("file".into());
    }
    std::fs::read(path)
        .map(Source::File)
        .map_err(|_| "file".to_string())
}

/// What the user handed over, as the engine takes it; file reads stay off the async workers.
async fn load(state: &Torrents, input: SourceIn) -> Result<Source, String> {
    match input {
        SourceIn::Magnet(m) => Ok(Source::Magnet(m)),
        SourceIn::File(path) => {
            let path = allowed_file(state, &path)?;
            tauri::async_runtime::spawn_blocking(move || read_torrent(&path))
                .await
                .map_err(|_| "file".to_string())?
        }
    }
}

fn code(e: impl std::fmt::Display) -> String {
    // Short machine codes the page maps to texts; anything else is "other".
    let msg = e.to_string();
    for known in [
        "not-a-magnet",
        "torrent-file-size",
        "dir",
        "not-found",
        "already-added",
        "bad-path",
        "shortcut",
        "stopped",
        "tracker",
        "timeout",
        "space",
    ] {
        if msg == known {
            return msg;
        }
    }
    "other".into()
}

impl Torrents {
    async fn engine(&self) -> Result<Arc<Engine>, String> {
        self.engine
            .lock()
            .await
            .clone()
            .ok_or_else(|| "off".to_string())
    }
}

fn state_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let file = crate::downloads::state_file(app)?;
    Ok(file
        .parent()
        .map(|p| p.join("torrent-state"))
        .unwrap_or_else(|| PathBuf::from("torrent-state")))
}

/// Starts the engine if it is not running and applies the limits. Safe to call again with new limits.
#[tauri::command]
pub async fn torrent_configure(
    app: AppHandle,
    state: State<'_, Torrents>,
    settings: TorrentSettings,
) -> Result<(), String> {
    use std::sync::atomic::Ordering::SeqCst;
    let mut slot = state.engine.lock().await;
    if settings.resume {
        state.held.store(false, SeqCst);
    }
    if slot.is_none() && state.held.load(SeqCst) {
        return Err("stopped".into());
    }
    if slot.is_none() {
        let default_dir = app
            .path()
            .download_dir()
            .map_err(|_| "no-dir".to_string())?;
        let engine = Engine::start(EngineConfig {
            state_dir: state_dir(&app)?,
            default_dir,
            dht: settings.dht,
            trackers: true,
            listen: None,
            upnp: settings.upnp,
            ipv4_only: false,
            free_space: Arc::new(|dir: &Path| crate::exchange_files::free_bytes(dir)),
            metadata_timeout: METADATA_TIMEOUT,
        })
        .await
        .map_err(|_| "start".to_string())?;
        *slot = Some(Arc::new(engine));
        crate::capture::set_torrent_tray(&app, true);
    }
    let engine = slot.clone().ok_or("off")?;
    drop(slot);
    engine.set_limits(
        settings.upload_kb.saturating_mul(1024),
        settings.download_kb.saturating_mul(1024),
    );
    engine.set_seed_limits(SeedLimits {
        ratio: (settings.seed_ratio > 0.0).then_some(settings.seed_ratio),
        time: (settings.seed_minutes > 0)
            .then(|| Duration::from_secs(settings.seed_minutes.saturating_mul(60))),
    });
    Ok(())
}

/// Shuts the engine down (the torrent part was switched off). Saved torrents stay in the list.
#[tauri::command]
pub async fn torrent_stop(app: AppHandle, state: State<'_, Torrents>) -> Result<(), String> {
    stop(&app, &state).await;
    Ok(())
}

/// Shuts the engine down (listener, DHT, trackers) and takes the tray line away.
async fn stop(app: &AppHandle, state: &Torrents) {
    let engine = state.engine.lock().await.take();
    stop_engine(app, state, engine).await;
}

/// Stops a taken engine; the page's watch ends (its channel is dropped) and the tray line goes.
async fn stop_engine(app: &AppHandle, state: &Torrents, engine: Option<Arc<Engine>>) {
    use std::sync::atomic::Ordering::SeqCst;
    if let Ok(mut w) = state.watchers.lock() {
        w.clear();
    }
    state.generation.fetch_add(1, SeqCst);
    if let Some(e) = engine {
        e.stop().await;
    }
    crate::capture::set_torrent_tray(app, false);
}

/// "Torrent läuft – beenden" in the tray (DL2). The torrents stay saved, paused; the page says
/// "angehalten" and waits for "Wieder starten".
pub fn stop_from_tray(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let state = app.state::<Torrents>();
        // held before the stop: a configure in between cannot start a new engine
        state.held.store(true, std::sync::atomic::Ordering::SeqCst);
        stop(&app, &state).await;
        // the page says "angehalten" and waits for a click
        let _ = app.emit_to("main", "torrent-stopped", ());
    });
}

/// The main window went into the tray: with nothing downloading or seeding the engine stops, so
/// no peer listener stays open unseen (DL2). A running download keeps it (the tray shows it).
pub fn stop_if_idle(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let state = app.state::<Torrents>();
        // decided and taken under one lock: an add in between cannot lose its engine
        let idle = {
            let mut slot = state.engine.lock().await;
            match slot.as_ref() {
                Some(engine) if !engine.list().iter().any(|t| active(t.state)) => {
                    state.held.store(true, std::sync::atomic::Ordering::SeqCst);
                    slot.take()
                }
                _ => None,
            }
        };
        if idle.is_some() {
            stop_engine(&app, &state, idle).await;
            let _ = app.emit_to("main", "torrent-stopped", ());
        }
    });
}

/// Whether a torrent uses the network right now.
fn active(state: ::torrent::TorrentState) -> bool {
    use ::torrent::TorrentState as S;
    matches!(state, S::Starting | S::Downloading | S::Seeding)
}

/// "Alle Daten löschen": shuts the engine down, then removes `torrent-state/` (the saved torrent
/// list and resume data; downloaded files stay where the user put them).
pub(crate) async fn wipe(app: &AppHandle) -> Result<(), String> {
    stop(app, &app.state::<Torrents>()).await;
    crate::device_wipe::remove_dir(&state_dir(app)?)
}

/// The file list of a magnet link / `.torrent` before anything is added.
#[tauri::command]
pub async fn torrent_preview(
    state: State<'_, Torrents>,
    input: SourceIn,
) -> Result<Preview, String> {
    let engine = state.engine().await?;
    let src = load(&state, input).await?;
    engine.preview(src, vec![]).await.map_err(code)
}

#[tauri::command]
pub async fn torrent_add(
    app: AppHandle,
    state: State<'_, Torrents>,
    input: SourceIn,
    dir: String,
    files: Option<Vec<usize>>,
) -> Result<usize, String> {
    // the same folder rule as a download (DL6)
    let dir = app
        .state::<crate::downloads::Downloads>()
        .target(&app, &dir)?;
    let engine = state.engine().await?;
    let src = load(&state, input).await?;
    // the timeout is inside: it covers the metadata wait only, so an add that went through is
    // never reported as failed, and a new folder never stays behind empty
    engine.add(src, &dir, files, vec![]).await.map_err(code)
}

/// "Datei öffnen": the shell's own file dialog; the picked `.torrent` file becomes readable for
/// preview and add. `None` when the dialog was closed, `network-path` for a network path.
#[tauri::command(async)]
pub fn torrent_pick_file(
    app: AppHandle,
    state: State<'_, Torrents>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt as _;
    let Some(chosen) = app
        .dialog()
        .file()
        .add_filter("Torrent", &["torrent"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = chosen.into_path().map_err(|_| "file")?;
    let path = path.to_str().ok_or("file")?.to_owned();
    if !::os_association::local_path(&path) {
        return Err("network-path".into());
    }
    state.hold(path.clone());
    Ok(Some(path))
}

#[tauri::command]
pub async fn torrent_pause(state: State<'_, Torrents>, id: usize) -> Result<(), String> {
    state.engine().await?.pause(id).await.map_err(code)
}

#[tauri::command]
pub async fn torrent_resume(state: State<'_, Torrents>, id: usize) -> Result<(), String> {
    state.engine().await?.resume(id).await.map_err(code)
}

#[tauri::command]
pub async fn torrent_remove(
    state: State<'_, Torrents>,
    id: usize,
    delete_data: bool,
) -> Result<(), String> {
    state
        .engine()
        .await?
        .remove(id, delete_data)
        .await
        .map_err(code)
}

/// The list now and about once a second while the page watches.
#[tauri::command]
pub async fn torrent_watch(
    state: State<'_, Torrents>,
    events: Channel<Vec<TorrentInfo>>,
) -> Result<(), String> {
    use std::sync::atomic::Ordering::SeqCst;
    // read before the engine: a stop in between moves it, and the loop below ends at once
    let mine = state.generation.load(SeqCst);
    let engine = state.engine().await?;
    let _ = events.send(engine.list());
    // one page watches: a new watch replaces the earlier channel
    *state.watchers.lock().map_err(|_| "internal".to_string())? = vec![events];
    // one loop per engine generation
    if state.loop_of.swap(mine + 1, SeqCst) != mine + 1 {
        let watchers = state.watchers.clone();
        let generation = state.generation.clone();
        let loop_of = state.loop_of.clone();
        tokio::spawn(async move {
            loop {
                tokio::time::sleep(Duration::from_secs(1)).await;
                // the engine this loop watches was stopped: the next watch starts a new loop
                if generation.load(SeqCst) != mine {
                    break;
                }
                let list = engine.list();
                let Ok(mut w) = watchers.lock() else { break };
                w.retain(|c| c.send(list.clone()).is_ok());
                // nobody watches any more: end, and let go of the engine
                if w.is_empty() {
                    let _ = loop_of.compare_exchange(mine + 1, 0, SeqCst, SeqCst);
                    break;
                }
            }
        });
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{allowed_file, read_torrent, Torrents};
    use ::torrent::Source;

    fn source(state: &Torrents, path: String) -> Result<Source, String> {
        read_torrent(&allowed_file(state, &path)?)
    }

    #[test]
    fn only_held_local_paths_are_read() {
        let dir = std::env::temp_dir().join(format!("nemo-torrent-held-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("x.torrent");
        std::fs::write(&file, b"d4:infod4:name1:xee").unwrap();
        let path = file.to_str().unwrap().to_owned();
        let state = Torrents::default();
        // made up by the page: refused before anything is opened
        assert!(source(&state, path.clone()).is_err());
        state.hold(path.clone());
        assert!(source(&state, path).is_ok());
        // a network path is refused even when held
        let unc = r"\\host\share\x.torrent".to_owned();
        state.hold(unc.clone());
        assert_eq!(source(&state, unc).err().as_deref(), Some("network-path"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_held_list_keeps_the_newest() {
        let state = Torrents::default();
        for i in 0..20 {
            state.hold(format!("/t/{i}.torrent"));
        }
        assert!(!state.holds("/t/0.torrent"));
        assert!(state.holds("/t/19.torrent"));
    }
    #[test]
    fn only_downloading_seeding_or_starting_torrents_keep_the_engine() {
        use ::torrent::TorrentState as S;
        assert!(super::active(S::Downloading) && super::active(S::Seeding));
        assert!(super::active(S::Starting));
        for idle in [S::Paused, S::Done, S::Error] {
            assert!(!super::active(idle));
        }
    }
}
