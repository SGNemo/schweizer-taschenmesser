//! Device exchange, phone side (concept `docs/design/device-exchange/CONCEPT.md`): one exchange
//! session with the paired PC (`lan_sync::exchange_client`), opened by the web view when it wants
//! one (app in front, page open, Wi-Fi change) and kept alive by its pings.
//!
//! * What the PC sends is stored in this device's inbox file first (`crate::exchange_store`), then
//!   acked; the page hears `Received` and takes it over (`exchange_client_take`, then
//!   `exchange_client_confirm`). An id seen before is acked again without a second card.
//! * What this device sends: the page keeps it as „wartet“ until the PC's `Ack` and sends it again
//!   on the next session otherwise (the PC stores an id once).
//! * Files (package 2b-2): the session asks for `FEATURE_FILES`; a worker
//!   (`lan_sync::exchange::device`) writes the PC's files into app storage (`exchange/files/`,
//!   capped at 2 GB, state in `exchange/state/`), answers offers within the limits, sends this
//!   device's queued files and pings while a transfer runs. A file is queued from a cache token
//!   (`exchange_client_send_file`; the copy in `<cache>/exchange-out/` is written by the picker
//!   of package 2c or the share target of package 3). The page lists files with
//!   `exchange_client_files` and hears `File` events (progress at most four times a second).
//! * Package 2c, commands by token (never a path in or out): `exchange_client_pick` (the system
//!   picker of `tauri-plugin-exchange-files` copies into `<cache>/exchange-out/`, then the copies
//!   are queued and the worker offers them at once), `exchange_client_answer` (_Annehmen_ / no),
//!   `exchange_client_withdraw`, `exchange_client_forget` (also deletes the copy and its `.name`),
//!   `exchange_client_resend`, `exchange_client_thumb` (preview bytes), `exchange_client_share`
//!   (share sheet) and `exchange_client_save` (_Speichern unter_). The plugin has no command of its
//!   own: only these reach it, with paths Rust looked up.
//! * Package 3, the share target: `exchange_client_send_shared` has the files another app shared
//!   (held by `tauri-plugin-share-intent`) copied into `<cache>/exchange-out/` and queues them; a
//!   copy that cannot be queued is deleted at once.
//! * Only one session at a time; a new `open` replaces the old one. Nothing is logged.

// compiled on the desktop for the unit tests only; no command of it is registered there
#![cfg_attr(not(mobile), allow(dead_code))]

use crate::exchange_files::{cached, ShellHost};
use crate::exchange_store::{hex, id_from_hex, kind_from, unix_ms, Entry, Inbox, Key};
use lan_sync::exchange::device::{self, DeviceFiles};
use lan_sync::exchange::store::{DiskFiles, FileView, Limits};
use lan_sync::exchange::wire::{AckState, Code, Item, FEATURE_FILES};
use lan_sync::exchange_client::{Event, ExchangeError, ExchangeSession};
use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager as _, Runtime};

/// The session and the acks that came in before it was in the slot.
#[derive(Default)]
struct Shared {
    session: Mutex<Option<Arc<ExchangeSession>>>,
    early: Mutex<Vec<([u8; 16], AckState)>>,
    /// The files worker of this session (when the PC accepted files).
    files: Mutex<Option<DeviceFiles>>,
}

#[derive(Default)]
pub struct ExchangeClient {
    open: Mutex<Option<(u64, Arc<Shared>)>>,
    newest: AtomicU64,
    inbox: Mutex<Option<Arc<Inbox>>>,
    disk: Mutex<Option<(Arc<ShellHost>, Arc<DiskFiles>)>>,
}

/// What the page hears. `session` tells an event of an older session apart.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum EventDto {
    /// Something arrived and is in the inbox.
    #[serde(rename_all = "camelCase")]
    Received { session: u64 },
    /// The PC's answer to an item of this device: `delivered` | `full` | `rejected`.
    #[serde(rename_all = "camelCase")]
    Answer {
        session: u64,
        id: String,
        state: String,
    },
    /// A file changed: its state (`progress: false`) or its progress. Carries the token only.
    #[serde(rename_all = "camelCase")]
    File {
        session: u64,
        token: String,
        progress: bool,
    },
    /// The session is over, with the PC's reason when it gave one.
    #[serde(rename_all = "camelCase")]
    Closed {
        session: u64,
        reason: Option<String>,
        minutes: Option<u8>,
    },
}

fn code_name(code: Code) -> (&'static str, Option<u8>) {
    match code {
        Code::ExchangeOff => ("exchange-off", None),
        Code::NotGranted => ("not-granted", None),
        Code::Paused => ("paused", None),
        Code::Limit(m) => ("limit", Some(m)),
    }
}

/// Error names for the page; `limit:<minutes>` carries the minutes left.
fn error_name(e: ExchangeError) -> String {
    match e {
        ExchangeError::Network => "network".into(),
        ExchangeError::NoAnswer => "no-answer".into(),
        ExchangeError::UnknownDevice => "unknown-device".into(),
        ExchangeError::Refused(code) => match code_name(code) {
            (name, Some(m)) => format!("{name}:{m}"),
            (name, None) => name.into(),
        },
        ExchangeError::Protocol => "protocol".into(),
        ExchangeError::Closed => "closed".into(),
    }
}

fn inbox<R: Runtime>(app: &AppHandle<R>) -> Result<Arc<Inbox>, String> {
    let state = app.state::<ExchangeClient>();
    let mut slot = state.inbox.lock().map_err(|_| "internal")?;
    if let Some(i) = slot.as_ref() {
        return Ok(i.clone());
    }
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|_| "no-data-dir")?
        .join("exchange");
    let _ = std::fs::create_dir_all(&dir);
    let opened = Arc::new(Inbox::open(&dir.join("inbox.json")));
    *slot = Some(opened.clone());
    Ok(opened)
}

/// `<app data>/exchange` on the phone (inbox, received files, the store's state).
fn exchange_dir<R: Runtime>(app: &AppHandle<R>) -> Result<std::path::PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|_| "no-data-dir")?
        .join("exchange"))
}

/// The phone's file store: received files in `exchange/files/`, its state in `exchange/state/`.
fn disk<R: Runtime>(app: &AppHandle<R>) -> Result<(Arc<ShellHost>, Arc<DiskFiles>), String> {
    let state = app.state::<ExchangeClient>();
    let mut slot = state.disk.lock().map_err(|_| "internal")?;
    if let Some(d) = slot.as_ref() {
        return Ok(d.clone());
    }
    // the same folder the share sheet and the save dialog are checked against (`file_request`)
    let dir = exchange_dir(app)?;
    let host = Arc::new(ShellHost::new("en"));
    let files = Arc::new(DiskFiles::open(
        host.clone(),
        Limits::PHONE,
        &dir.join("state"),
        dir.join("files"),
    ));
    *slot = Some((host.clone(), files.clone()));
    Ok((host, files))
}

/// "Alle Daten löschen" on the phone: ends an open session and removes `exchange/inbox.json`
/// (messages and links that arrived from the PC). Blocking.
pub(crate) fn wipe<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let state = app.state::<ExchangeClient>();
    let taken = state.open.lock().map_err(|_| "internal")?.take();
    end(taken);
    let mut slot = state.inbox.lock().map_err(|_| "internal")?;
    *slot = None;
    if let Ok(mut d) = state.disk.lock() {
        *d = None;
    }
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|_| "no-data-dir")?
        .join("exchange");
    // no preview is written while the data goes, and none begun before is written after
    let _one = crate::exchange_files::DECODING
        .lock()
        .unwrap_or_else(|p| p.into_inner());
    crate::exchange_files::wiped();
    // copies waiting to be sent go too (written by the picker or the share target)
    if let Ok(cache) = app.path().app_cache_dir() {
        let _ = std::fs::remove_dir_all(cache.join(crate::exchange_files::CACHE_OUT));
        // previews of received images and the last shared copy go too
        let _ = std::fs::remove_dir_all(cache.join(crate::exchange_files::THUMBS));
        let _ = std::fs::remove_dir_all(cache.join(crate::exchange_files::SHARE_COPY));
    }
    match std::fs::remove_dir_all(dir) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err("io".to_owned()),
    }
}

fn current<R: Runtime>(app: &AppHandle<R>, session: u64) -> Result<Arc<ExchangeSession>, String> {
    let state = app.state::<ExchangeClient>();
    let open = state.open.lock().map_err(|_| "internal")?;
    match open.as_ref() {
        Some((id, shared)) if *id == session => shared
            .session
            .lock()
            .map_err(|_| "internal")?
            .clone()
            .ok_or_else(|| "closed".to_owned()),
        _ => Err("closed".to_owned()),
    }
}

/// Ends a session for good. The reader's callback holds `Shared`, and `Shared` holds the session:
/// taking it out of `Shared` breaks that cycle, so the session really closes now.
fn end(open: Option<(u64, Arc<Shared>)>) {
    if let Some((_, shared)) = open {
        // the worker first: it pauses what runs and lets go of the session
        let worker = shared.files.lock().ok().and_then(|mut f| f.take());
        if let Some(w) = worker {
            w.stop();
        }
        let session = shared.session.lock().ok().and_then(|mut s| s.take());
        if let Some(session) = session {
            match Arc::try_unwrap(session) {
                Ok(s) => s.close(),
                // a send still holds it: dropping the last reference shuts it
                Err(s) => drop(s),
            }
        }
    }
}

fn ack(shared: &Shared, id: [u8; 16], state: AckState) {
    let Ok(slot) = shared.session.lock() else {
        return;
    };
    match slot.as_ref() {
        Some(s) => {
            let _ = s.ack(&id, state);
        }
        None => {
            if let Ok(mut early) = shared.early.lock() {
                early.push((id, state));
            }
        }
    }
}

/// Opens a session with the paired PC (replacing an open one). Returns its number.
#[tauri::command]
pub async fn exchange_client_open<R: Runtime>(
    app: AppHandle<R>,
    on_event: Channel<EventDto>,
    lang: Option<String>,
) -> Result<u64, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<ExchangeClient>();
        let id = state.newest.fetch_add(1, Ordering::SeqCst) + 1;
        // the session this one replaces ends now
        let old = state.open.lock().ok().and_then(|mut o| o.take());
        end(old);
        let (hub, addr, name) = crate::lan_client::dial_target(&app)?;
        let key = crate::lan_client::stored_key(&app)?;
        let inbox = inbox(&app)?;
        let (host, files) = disk(&app)?;
        host.set_lang(lang.as_deref().unwrap_or("en"));
        let (feed, pending) = device::feed();
        let shared = Arc::new(Shared::default());
        let hub_hex = hex(hub.as_bytes());
        let events = {
            let shared = shared.clone();
            let on_event = on_event.clone();
            let feed = feed.clone();
            Box::new(move |event: Event| {
                // file frames go to the worker (never blocking this reader thread)
                if feed.event(&event) {
                    return;
                }
                match event {
                    Event::Item(item) => {
                        let state = match inbox.store(&hub_hex, &item, unix_ms()) {
                            Ok(_) => AckState::Stored,
                            Err(_) => AckState::Refused,
                        };
                        ack(&shared, *item.id(), state);
                        if state == AckState::Stored {
                            let _ = on_event.send(EventDto::Received { session: id });
                        }
                    }
                    Event::Unusable(item_id) => ack(&shared, item_id, AckState::Rejected),
                    Event::Ack(item_id, state) => {
                        let _ = on_event.send(EventDto::Answer {
                            session: id,
                            id: hex(&item_id),
                            state: crate::exchange_store::state_name(state).to_owned(),
                        });
                    }
                    Event::Closed(code) => {
                        let (reason, minutes) = match code.map(code_name) {
                            Some((name, m)) => (Some(name.to_owned()), m),
                            None => (None, None),
                        };
                        let _ = on_event.send(EventDto::Closed {
                            session: id,
                            reason,
                            minutes,
                        });
                    }
                    // the feed took every file event above
                    _ => {}
                }
            })
        };
        let session = ExchangeSession::open_with(addr, &key, &hub, &name, FEATURE_FILES, events)
            .map_err(error_name)?;
        let session = Arc::new(session);
        let mut open = state.open.lock().map_err(|_| "internal")?;
        // a newer `open` overtook this one while it connected
        if state.newest.load(Ordering::SeqCst) != id {
            return Err("closed".to_owned());
        }
        {
            let mut slot = shared.session.lock().map_err(|_| "internal")?;
            *slot = Some(session.clone());
            if let Ok(mut early) = shared.early.lock() {
                for (item_id, ack_state) in early.drain(..) {
                    let _ = session.ack(&item_id, ack_state);
                }
            }
        }
        {
            // file notes go to this session's page (set only once this `open` won)
            let on_event = on_event.clone();
            host.set_notify(Some(Box::new(move |token: &str, progress: bool| {
                let _ = on_event.send(EventDto::File {
                    session: id,
                    token: token.to_owned(),
                    progress,
                });
            })));
        }
        if session.files() {
            let worker =
                DeviceFiles::start(session.clone(), files, *hub.as_bytes(), &feed, pending);
            if let Ok(mut slot) = shared.files.lock() {
                *slot = worker;
            }
        }
        *open = Some((id, shared));
        Ok(id)
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// Sends one message or link; its answer comes as an `Answer` event.
#[tauri::command]
pub async fn exchange_client_send<R: Runtime>(
    app: AppHandle<R>,
    session: u64,
    id: String,
    kind: String,
    body: String,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let item = Item::new(
            id_from_hex(&id).ok_or("bad-id")?,
            kind_from(&kind).ok_or("bad-kind")?,
            body,
        )
        .map_err(|_| "bad-item")?;
        current(&app, session)?.send_item(&item).map_err(error_name)
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// Keeps the session against the PC's idle close (at least every 60 s while it is wanted).
#[tauri::command]
pub async fn exchange_client_ping<R: Runtime>(
    app: AppHandle<R>,
    session: u64,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || current(&app, session)?.ping().map_err(error_name))
        .await
        .map_err(|_| "internal".to_owned())?
}

#[tauri::command]
pub async fn exchange_client_close<R: Runtime>(app: AppHandle<R>, session: u64) {
    let _ = tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<ExchangeClient>();
        let taken = match state.open.lock() {
            Ok(mut open) if open.as_ref().is_some_and(|(id, _)| *id == session) => open.take(),
            _ => None,
        };
        end(taken);
    })
    .await;
}

/// Files both ways as the page may see them (no path, ever).
#[tauri::command]
pub async fn exchange_client_files<R: Runtime>(app: AppHandle<R>) -> Result<Vec<FileView>, String> {
    tauri::async_runtime::spawn_blocking(move || Ok(disk(&app)?.1.views()))
        .await
        .map_err(|_| "internal".to_owned())?
}

/// Queues a cached copy (`<cache>/exchange-out/<token>`) for the paired PC; it goes out on this
/// session, or the next. Returns the file's token in the list. Hashes the file: off the main
/// thread.
#[tauri::command]
pub async fn exchange_client_send_file<R: Runtime>(
    app: AppHandle<R>,
    token: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let cache = app.path().app_cache_dir().map_err(|_| "no-data-dir")?;
        let (path, name) = cached(&cache, &token).ok_or("not-found")?;
        let hub = crate::lan_client::hub_key(&app)?;
        let (_, files) = disk(&app)?;
        let queued = files
            .queue(hub.as_bytes(), &path, name.as_deref())
            .map_err(|e| match e {
                lan_sync::exchange::store::QueueError::TooLarge => "too-large",
                lan_sync::exchange::store::QueueError::Unreadable => "not-found",
                lan_sync::exchange::store::QueueError::Storage => "storage",
            })?;
        // an open session offers it now
        kick(&app);
        Ok(queued)
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// The open session's worker looks at the store now (a new file, an answer, a withdrawal).
fn kick<R: Runtime>(app: &AppHandle<R>) {
    let state = app.state::<ExchangeClient>();
    let shared = match state.open.lock() {
        Ok(open) => open.as_ref().map(|(_, shared)| shared.clone()),
        Err(_) => None,
    };
    if let Some(shared) = shared {
        if let Ok(w) = shared.files.lock() {
            if let Some(w) = w.as_ref() {
                w.kick();
            }
        }
    }
}

/// What the picker queued: tokens in the list, and how many files could not go.
#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct QueuedDto {
    tokens: Vec<String>,
    too_large: u32,
    unreadable: u32,
}

/// The room the phone's queue has left (it holds at most 2 GB): the cap of every copy into the cache.
fn queue_room(files: &DiskFiles) -> u64 {
    use lan_sync::exchange::store::{Direction, FileState};
    let pending: u64 = files
        .views()
        .iter()
        .filter(|v| {
            v.direction == Direction::Out
                && matches!(
                    v.state,
                    FileState::Queued | FileState::Sending | FileState::Waiting
                )
        })
        .map(|v| v.size)
        .sum();
    Limits::PHONE.cap.unwrap_or(0).saturating_sub(pending)
}

/// Queues fresh copies in `<cache>/exchange-out/` by their cache tokens; a copy that cannot be
/// queued is deleted at once (it is of no use any more), so no copy stays without a record.
fn queue_copies(
    files: &DiskFiles,
    hub: &[u8; 32],
    cache: &std::path::Path,
    copied: Vec<String>,
    out: &mut QueuedDto,
) {
    let dir = cache.join(crate::exchange_files::CACHE_OUT);
    for token in copied {
        let Some((path, name)) = cached(cache, &token) else {
            out.unreadable += 1;
            continue;
        };
        match files.queue(hub, &path, name.as_deref()) {
            Ok(t) => out.tokens.push(t),
            Err(e) => {
                let _ = std::fs::remove_file(&path);
                let _ = std::fs::remove_file(dir.join(format!("{token}.name")));
                if e == lan_sync::exchange::store::QueueError::TooLarge {
                    out.too_large += 1;
                } else {
                    out.unreadable += 1;
                }
            }
        }
    }
}

/// The system picker; the chosen files are copied into the cache and queued for the PC (offered
/// at once on an open session). Nothing chosen: no tokens.
#[tauri::command]
pub async fn exchange_client_pick<R: Runtime>(app: AppHandle<R>) -> Result<QueuedDto, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use tauri_plugin_exchange_files::{ExchangeFilesExt as _, PickRequest};
        let hub = crate::lan_client::hub_key(&app)?;
        let (_, files) = disk(&app)?;
        let cache = app.path().app_cache_dir().map_err(|_| "no-data-dir")?;
        let dir = cache.join(crate::exchange_files::CACHE_OUT);
        std::fs::create_dir_all(&dir).map_err(|_| "storage")?;
        let picked = app
            .exchange_files()
            .pick(PickRequest {
                dir: dir.to_string_lossy().into_owned(),
                cap: queue_room(&files),
            })
            .map_err(|_| "unavailable")?;
        let mut out = QueuedDto {
            too_large: picked.too_large,
            unreadable: picked.unreadable,
            ..QueuedDto::default()
        };
        queue_copies(&files, hub.as_bytes(), &cache, picked.tokens, &mut out);
        if !out.tokens.is_empty() {
            kick(&app);
        }
        Ok(out)
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// „An deinen PC senden“ from the share target (package 3): the files another app shared (held by
/// `tauri-plugin-share-intent` as URIs, nothing read yet) are copied into the cache folder Rust
/// names here, within the queue's room, and queued for the PC like picked files (offered at once on
/// an open session). The page never sees a path or a cache token: it gets the files' tokens in the
/// list. Not paired: `not-paired`, before anything is copied (the held files stay for a retry).
#[tauri::command]
pub async fn exchange_client_send_shared<R: Runtime>(
    app: AppHandle<R>,
) -> Result<QueuedDto, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use tauri_plugin_share_intent::{CopyRequest, ShareIntentExt as _};
        let hub = crate::lan_client::hub_key(&app)?;
        let (_, files) = disk(&app)?;
        let cache = app.path().app_cache_dir().map_err(|_| "no-data-dir")?;
        let dir = cache.join(crate::exchange_files::CACHE_OUT);
        std::fs::create_dir_all(&dir).map_err(|_| "storage")?;
        let copied = app
            .share_intent()
            .copy_shared(CopyRequest {
                dir: dir.to_string_lossy().into_owned(),
                cap: queue_room(&files),
            })
            .map_err(|_| "unavailable")?;
        let mut out = QueuedDto {
            too_large: copied.too_large,
            unreadable: copied.unreadable,
            ..QueuedDto::default()
        };
        queue_copies(&files, hub.as_bytes(), &cache, copied.tokens, &mut out);
        if !out.tokens.is_empty() {
            kick(&app);
        }
        Ok(out)
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// _Annehmen_ (`yes`) or no for files of the PC that ask. Returns how many were answered.
#[tauri::command]
pub async fn exchange_client_answer<R: Runtime>(
    app: AppHandle<R>,
    tokens: Vec<String>,
    yes: bool,
) -> Result<u32, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (_, files) = disk(&app)?;
        let n = tokens.iter().filter(|t| files.answer(t, yes)).count() as u32;
        kick(&app);
        Ok(n)
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// Takes a file of this phone out of the queue (cancelled at the PC if it was offered).
#[tauri::command]
pub async fn exchange_client_withdraw<R: Runtime>(
    app: AppHandle<R>,
    token: String,
) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let done = disk(&app)?.1.withdraw(&token);
        kick(&app);
        Ok(done)
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// Removes finished cards; a sent copy in the cache goes with its card, received files stay.
#[tauri::command]
pub async fn exchange_client_forget<R: Runtime>(
    app: AppHandle<R>,
    tokens: Vec<String>,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (_, files) = disk(&app)?;
        let cache = app.path().app_cache_dir().ok();
        crate::exchange_files::forget(&files, cache.as_deref(), &tokens);
        Ok(())
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// „Nochmal senden“ (new token). `gone`: the copy is no longer there – the page opens the picker.
#[tauri::command]
pub async fn exchange_client_resend<R: Runtime>(
    app: AppHandle<R>,
    token: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (_, files) = disk(&app)?;
        let new = crate::exchange_files::resend(&files, &token).map_err(str::to_owned)?;
        kick(&app);
        Ok(new)
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// The preview of a received image (JPEG bytes, made on first use); empty when there is none.
#[tauri::command]
pub async fn exchange_client_thumb<R: Runtime>(
    app: AppHandle<R>,
    token: String,
) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let since = crate::exchange_files::wipes();
        let (_, files) = disk(&app)?;
        let cache = app.path().app_cache_dir().map_err(|_| "no-data-dir")?;
        let bytes =
            crate::exchange_files::thumbnail(&files, &cache, &token, since).unwrap_or_default();
        Ok(tauri::ipc::Response::new(bytes))
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

fn file_request<R: Runtime>(
    app: &AppHandle<R>,
    token: &str,
) -> Result<tauri_plugin_exchange_files::FileRequest, String> {
    let (_, files) = disk(app)?;
    let view = files.view(token).ok_or("not-found")?;
    let path = crate::exchange_files::received(&files, token).ok_or("gone")?;
    let mime = if view.mime.is_empty() {
        lan_sync::exchange::store::mime_of(&view.name).to_owned()
    } else {
        view.mime
    };
    let root = exchange_dir(app)?.join("files");
    Ok(tauri_plugin_exchange_files::FileRequest {
        root: root.to_string_lossy().into_owned(),
        path: path.to_string_lossy().into_owned(),
        name: view.name,
        mime,
    })
}

/// _Teilen_: the share sheet for a received file (every risk class: the other app decides).
#[tauri::command]
pub async fn exchange_client_share<R: Runtime>(
    app: AppHandle<R>,
    token: String,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        use tauri_plugin_exchange_files::ExchangeFilesExt as _;
        let request = file_request(&app, &token)?;
        app.exchange_files()
            .share(request)
            .map_err(|_| "failed".to_owned())
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// _Speichern unter_: the system dialog; `true` when the file was saved.
#[tauri::command]
pub async fn exchange_client_save<R: Runtime>(
    app: AppHandle<R>,
    token: String,
) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use tauri_plugin_exchange_files::ExchangeFilesExt as _;
        let request = file_request(&app, &token)?;
        app.exchange_files()
            .save(request)
            .map(|s| s.saved)
            .map_err(|_| "failed".to_owned())
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

/// What arrived and is not taken over yet (off the main thread: the file can be large).
#[tauri::command]
pub async fn exchange_client_take<R: Runtime>(app: AppHandle<R>) -> Result<Vec<Entry>, String> {
    tauri::async_runtime::spawn_blocking(move || Ok(inbox(&app)?.pending()))
        .await
        .map_err(|_| "internal".to_owned())?
}

/// The page keeps these now.
#[tauri::command]
pub async fn exchange_client_confirm<R: Runtime>(
    app: AppHandle<R>,
    items: Vec<Key>,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        inbox(&app)?.confirm(&items);
        Ok(())
    })
    .await
    .map_err(|_| "internal".to_owned())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn errors_have_names_the_page_knows() {
        assert_eq!(
            error_name(ExchangeError::Refused(Code::Limit(12))),
            "limit:12"
        );
        assert_eq!(
            error_name(ExchangeError::Refused(Code::ExchangeOff)),
            "exchange-off"
        );
        assert_eq!(error_name(ExchangeError::UnknownDevice), "unknown-device");
        assert_eq!(error_name(ExchangeError::NoAnswer), "no-answer");
    }

    #[test]
    fn events_serialise_without_any_content() {
        let e = serde_json::to_string(&EventDto::Answer {
            session: 2,
            id: "ab".into(),
            state: "delivered".into(),
        })
        .unwrap();
        assert_eq!(
            e,
            r#"{"type":"answer","session":2,"id":"ab","state":"delivered"}"#
        );
        let c = serde_json::to_string(&EventDto::Closed {
            session: 1,
            reason: Some("limit".into()),
            minutes: Some(5),
        })
        .unwrap();
        assert!(c.contains(r#""type":"closed""#) && c.contains(r#""minutes":5"#));
        let f = serde_json::to_string(&EventDto::File {
            session: 3,
            token: "ab".into(),
            progress: true,
        })
        .unwrap();
        assert_eq!(
            f,
            r#"{"type":"file","session":3,"token":"ab","progress":true}"#
        );
    }
}
