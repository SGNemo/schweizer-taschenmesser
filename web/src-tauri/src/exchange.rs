//! Device exchange on the PC (concept `docs/design/device-exchange/CONCEPT.md`): the hub's
//! exchange side is wired on every desktop and the switch decides, so a device whose PC has the
//! module off hears `exchange-off`, never "unknown device".
//!
//! * Files in `<app data>/lan-sync/exchange/`: `switch.json` (module on at this PC), `inbox.json`,
//!   `outbox.json` (`crate::exchange_store`). The grant per device lives in `trust.json`.
//! * Writers: `exchange_set_enabled` and `exchange_set_device`. A widening (the switch on while a
//!   grant is stored, a device on, un-pausing) is asked in a native dialog and refused while a
//!   mouse/keyboard remote session is open (that phone could click the dialog). Narrowing is
//!   immediate. No frame from the network reaches them.
//! * The web view takes received items over (`exchange_take`, then `exchange_confirm`) and hears
//!   `exchange://changed` (no payload) when something arrived or a device answered.
//! * Files (package 2b-2): the hub gets `FEATURE_FILES` through `Exchange::with_files` with the
//!   disk store (`lan_sync::exchange::store`, state in `exchange/files/`), received files go to
//!   `Downloads/Nemo` (created on the first file; refused when it is a startup or system folder –
//!   then the PC offers no files). `exchange_status` lists them as `files` (token, cleaned name,
//!   size, type, risk, state, progress – never a path); `exchange://file` (`{ token, progress }`)
//!   says one changed, progress at most four times a second per file.
//!
//! * Package 2c, commands by token (never a path in or out): `exchange_pick_files` (Rust's file
//!   dialog), the drop on the page (`exchange_drop`, Windows: WebView2 hands the dropped files to
//!   Rust, the page never sees a path), `exchange_answer` (_Annehmen_ / no), `exchange_withdraw`,
//!   `exchange_forget`, `exchange_resend`, `exchange_open_file` (only `plain`, checked here),
//!   `exchange_reveal` (_Im Ordner zeigen_), `exchange_thumb` (preview bytes of a received image),
//!   and the receive folder (`exchange_folder`, `exchange_choose_folder`, `exchange_reset_folder`,
//!   `exchange_reveal_folder`; stored device-local in `exchange/settings.json`). Picking, dropping
//!   and choosing the folder are refused while a phone controls mouse and keyboard (remote control
//!   never moves files).
//!
//! Nothing here logs: no text, link, name or size.

use crate::exchange_files::{
    checked_folder, default_folder, forbidden_folders, store_folder, stored_folder, ShellHost,
};
use crate::exchange_store::{
    hex, id_from_hex, kind_from, unix_ms, Answer, Entry, Inbox, Key, Outbox,
};
use crate::texts::{self, Lang};
use lan_sync::exchange::control::Stored;
use lan_sync::exchange::store::{DiskFiles, FileView, Limits};
use lan_sync::exchange::wire::{AckState, Item};
use lan_sync::exchange::{Exchange, ExchangeInbox, ExchangeOutbox, InboxFull};
use lan_sync::input::{FileSwitch, MasterSwitch, Remote};
use lan_sync::noise::PublicKey;
use lan_sync::trust::{ExchangeGrant, FileTrustStore, TrustStore};
use serde::Serialize;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter as _, Manager as _, State};

const CHANGED: &str = "exchange://changed";
/// One file changed (payload `FileNote`): its state, or only its progress.
const FILE: &str = "exchange://file";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct FileNote<'a> {
    token: &'a str,
    progress: bool,
}

/// Managed state: inbox and outbox (they outlive a hub restart) and the running hub's parts.
#[derive(Default)]
pub struct ExchangeHost {
    files: Mutex<Option<(Arc<Inbox>, Arc<Outbox>)>>,
    /// The disk store of files (opened once per run; `None` inside when files are off here).
    disk: Mutex<Option<Option<Arc<DiskFiles>>>>,
    slot: Mutex<Option<Parts>>,
    /// The remote-control ticket taken when a drag entered the page (`exchange_drag_start`): a
    /// drop is queued only when no mouse/keyboard session was open at any moment since.
    /// `Some(None)`: a drag began while no hub ran.
    #[allow(clippy::type_complexity)]
    drag: Mutex<Option<Option<(Arc<Remote>, lan_sync::input::remote::Ticket)>>>,
    /// A confirmation is on screen; a second one is refused instead of stacked.
    asking: AtomicBool,
}

#[derive(Clone)]
struct Parts {
    exchange: Arc<Exchange>,
    trust: Arc<FileTrustStore>,
    remote: Arc<Remote>,
}

/// A switch that cannot be read is off and cannot be set (fail-closed).
struct ClosedSwitch;

impl MasterSwitch for ClosedSwitch {
    fn enabled(&self) -> bool {
        false
    }
    fn set(&self, _on: bool) -> Result<(), lan_sync::input::remote::SwitchError> {
        Err(lan_sync::input::remote::SwitchError)
    }
}

struct HubInbox {
    inbox: Arc<Inbox>,
    app: AppHandle,
}

impl ExchangeInbox for HubInbox {
    fn store(&self, from: &PublicKey, item: &Item) -> Result<Stored, InboxFull> {
        match self.inbox.store(&hex(from.as_bytes()), item, unix_ms()) {
            Ok(crate::exchange_store::StoreResult::New) => {
                let _ = self.app.emit(CHANGED, ());
                Ok(Stored::New)
            }
            Ok(crate::exchange_store::StoreResult::Known) => Ok(Stored::Known),
            Err(_) => Err(InboxFull),
        }
    }
}

struct HubOutbox {
    outbox: Arc<Outbox>,
    app: AppHandle,
}

impl ExchangeOutbox for HubOutbox {
    fn next(&self, to: &PublicKey) -> Option<Item> {
        self.outbox.next_for(&hex(to.as_bytes()))
    }
    fn answered(&self, to: &PublicKey, id: &[u8; 16], state: AckState) {
        self.outbox.answer(&hex(to.as_bytes()), id, state);
        let _ = self.app.emit(CHANGED, ());
    }
}

/// `<app data>/lan-sync/exchange` (the hub's folder; the files outlive a hub that is off).
fn exchange_dir(app: &AppHandle) -> Option<std::path::PathBuf> {
    let dir = crate::capture::app_data_folder(app)?
        .join("lan-sync")
        .join("exchange");
    std::fs::create_dir_all(&dir).ok()?;
    Some(dir)
}

impl ExchangeHost {
    /// Inbox and outbox, opened once from the app's data folder – whether the hub runs or not.
    /// One pair per run: two in-memory copies of a file would overwrite each other.
    fn files(&self, app: &AppHandle) -> Option<(Arc<Inbox>, Arc<Outbox>)> {
        self.files_in(exchange_dir(app))
    }

    fn files_in(&self, dir: Option<std::path::PathBuf>) -> Option<(Arc<Inbox>, Arc<Outbox>)> {
        let mut files = match self.files.lock() {
            Ok(f) => f,
            Err(p) => p.into_inner(),
        };
        if files.is_none() {
            let dir = dir?;
            *files = Some((
                Arc::new(Inbox::open(&dir.join("inbox.json"))),
                Arc::new(Outbox::open(&dir.join("outbox.json"))),
            ));
        }
        files.clone()
    }

    /// "Alle Daten löschen": inbox and outbox held for the run go, so nothing old is served or
    /// written back after the wipe. The file records go too (received files stay in their folder).
    pub(crate) fn forget_files(&self) {
        let mut files = match self.files.lock() {
            Ok(f) => f,
            Err(p) => p.into_inner(),
        };
        *files = None;
        let mut disk = match self.disk.lock() {
            Ok(d) => d,
            Err(p) => p.into_inner(),
        };
        *disk = None;
    }

    /// The disk store of files, opened once per run (its records outlive a hub restart). `None`
    /// when there is no data folder or the receive folder is refused.
    fn disk(&self, app: &AppHandle) -> Option<Arc<DiskFiles>> {
        let mut disk = match self.disk.lock() {
            Ok(d) => d,
            Err(p) => p.into_inner(),
        };
        if disk.is_none() {
            *disk = Some(open_disk(app));
        }
        disk.clone().flatten()
    }

    /// Whether a received file asks or comes in now: its part lives in the current folder, so the
    /// folder may not change before it ends. A paused file does not hold it (it could for up to a
    /// day): its part goes with the change (`drop_paused_parts`) and the file starts again.
    fn receiving(&self, app: &AppHandle) -> bool {
        self.disk(app).is_some_and(|d| {
            d.views().iter().any(|v| {
                v.direction == lan_sync::exchange::store::Direction::In
                    && matches!(
                        v.state,
                        lan_sync::exchange::store::FileState::Asking
                            | lan_sync::exchange::store::FileState::Receiving
                    )
            })
        })
    }

    /// The parts of paused files in the folder that is being left go (they would lie there
    /// unswept; the sender's next offer starts the file again from the start).
    fn drop_paused_parts(&self, app: &AppHandle, old: &std::path::Path) {
        let Some(disk) = self.disk(app) else {
            return;
        };
        let dir = old.join(lan_sync::exchange::store::INCOMING_DIR);
        for v in disk.views() {
            if v.direction != lan_sync::exchange::store::Direction::In
                || v.state != lan_sync::exchange::store::FileState::Paused
            {
                continue;
            }
            // only names the store makes: `<peer hex>-<id hex>.part` and `.json`
            if crate::exchange_files::peer_of(&v.peer).is_none()
                || !v.peer.bytes().all(|b| b.is_ascii_hexdigit())
                || !crate::exchange_files::is_token(&v.id)
            {
                continue;
            }
            let stem = format!("{}-{}", v.peer, v.id);
            let _ = std::fs::remove_file(dir.join(format!("{stem}.part")));
            let _ = std::fs::remove_file(dir.join(format!("{stem}.json")));
        }
    }

    /// Received files go to `folder` from now on. A store that could not open (both folders were
    /// refused) opens at the next use; the hub offers files from its next start.
    fn use_folder(&self, app: &AppHandle, folder: std::path::PathBuf) {
        match self.disk(app) {
            Some(disk) => disk.set_folder(folder),
            None => {
                if let Ok(mut d) = self.disk.lock() {
                    *d = None;
                }
            }
        }
    }

    fn parts(&self) -> Result<Parts, String> {
        let slot = self.slot.lock().map_err(|_| "internal")?;
        Ok(slot.as_ref().ok_or("not-started")?.clone())
    }
}

fn forbidden(app: &AppHandle) -> Vec<std::path::PathBuf> {
    forbidden_folders(
        crate::capture::app_data_folder(app),
        app.path().config_dir().ok(),
    )
}

/// The receive folder: the one chosen at this PC (if it still may take files), else
/// `Downloads/Nemo`; `None` when both are refused.
fn receive_folder(app: &AppHandle) -> Option<(std::path::PathBuf, bool)> {
    let forbidden = forbidden(app);
    if let Some(dir) = exchange_dir(app) {
        if let Some(chosen) = stored_folder(&dir.join("settings.json"), &forbidden) {
            return Some((chosen, true));
        }
    }
    default_folder(app.path().download_dir().ok(), &forbidden).map(|d| (d, false))
}

fn open_disk(app: &AppHandle) -> Option<Arc<DiskFiles>> {
    let data = exchange_dir(app)?.join("files");
    let (folder, _) = receive_folder(app)?;
    // the word a nameless file gets follows the page's language as it is now
    let lang_app = app.clone();
    let host = Arc::new(ShellHost::with_live_lang(Box::new(move || {
        crate::capture::native_lang(&lang_app).tag().to_owned()
    })));
    let notify = app.clone();
    host.set_notify(Some(Box::new(move |token: &str, progress: bool| {
        let _ = notify.emit(FILE, FileNote { token, progress });
        if !progress {
            let _ = notify.emit(CHANGED, ());
        }
    })));
    Some(Arc::new(DiskFiles::open(host, Limits::PC, &data, folder)))
}

fn switch_at(dir: &Path) -> Arc<dyn MasterSwitch> {
    match FileSwitch::open(&dir.join("switch.json")) {
        Ok(s) => Arc::new(s),
        Err(_) => Arc::new(ClosedSwitch),
    }
}

/// The hub's exchange side, built where the hub is built (`lan_sync::build`).
pub fn parts(app: &AppHandle, lan_dir: &Path, trust: Arc<FileTrustStore>) -> Arc<Exchange> {
    let dir = lan_dir.join("exchange");
    let _ = std::fs::create_dir_all(&dir);
    let host = app.state::<ExchangeHost>();
    let (inbox, outbox) = match host.files(app).or_else(|| host.files_in(Some(dir.clone()))) {
        Some(files) => files,
        None => (
            Arc::new(Inbox::open(&dir.join("inbox.json"))),
            Arc::new(Outbox::open(&dir.join("outbox.json"))),
        ),
    };
    // queues of devices that are no longer paired go
    let active: Vec<String> = trust
        .list()
        .into_iter()
        .filter(|d| !d.revoked)
        .map(|d| hex(d.key.as_bytes()))
        .collect();
    outbox.keep_only(&active);
    let switch = switch_at(&dir);
    let exchange = Exchange::new(
        switch,
        trust,
        Arc::new(HubInbox {
            inbox,
            app: app.clone(),
        }),
        Arc::new(HubOutbox {
            outbox,
            app: app.clone(),
        }),
    );
    // files only with a store and a folder that may take them (`FEATURE_FILES` is offered then)
    Arc::new(match host.disk(app) {
        Some(disk) => exchange.with_files(disk),
        None => exchange,
    })
}

/// The PC's controls reach the running hub.
pub fn attach(
    app: &AppHandle,
    exchange: Arc<Exchange>,
    trust: Arc<FileTrustStore>,
    remote: Arc<Remote>,
) {
    if let Ok(mut slot) = app.state::<ExchangeHost>().slot.lock() {
        // E3: an off written to the file while the hub was being built (no parts yet) holds here
        if let Some(dir) = exchange_dir(app) {
            if !switch_at(&dir).enabled() {
                let _ = exchange.set_enabled(false);
            }
        }
        *slot = Some(Parts {
            exchange,
            trust,
            remote,
        });
    }
}

pub fn detach(app: &AppHandle) {
    if let Ok(mut slot) = app.state::<ExchangeHost>().slot.lock() {
        *slot = None;
    }
}

/// Devices were unpaired (or the key renewed): only the queues of `active` devices stay.
pub fn keep_only(app: &AppHandle, active: &[PublicKey]) {
    if let Some((_, outbox)) = app.state::<ExchangeHost>().files(app) {
        let keep: Vec<String> = active.iter().map(|k| hex(k.as_bytes())).collect();
        outbox.keep_only(&keep);
    }
    // a device that is no longer paired: its queued files go, its open cards end quietly (the
    // unpairing has closed its exchange session at the hub already, so no part is being written)
    if let Some(disk) = app.state::<ExchangeHost>().disk(app) {
        let keep: Vec<String> = active.iter().map(|k| hex(k.as_bytes())).collect();
        let mut gone: Vec<String> = disk.views().into_iter().map(|v| v.peer).collect();
        gone.sort();
        gone.dedup();
        for peer in gone.iter().filter(|p| !keep.contains(p)) {
            if let Some(key) = lan_sync::trust::file::from_hex32(peer) {
                disk.peer_gone(&key);
            }
        }
    }
}

/// Plain text for a dialog (E5): one line, no control, invisible or quote characters from a
/// device name, capped – the same rule as the remote-control questions.
fn plain(name: &str) -> String {
    crate::remote::plain(name)
}

fn shown_name(lang: Lang, name: &str) -> String {
    let name = plain(name);
    if name.is_empty() {
        texts::exchange_unnamed(lang).to_owned()
    } else {
        name
    }
}

fn confirmed(app: &AppHandle, lang: Lang, names: &str, extra: Option<&str>) -> bool {
    let (title, allow, cancel) = texts::exchange_dialog(lang);
    let question = match extra {
        Some(line) => format!("{}\n\n{line}", texts::exchange_question(lang, names)),
        None => texts::exchange_question(lang, names),
    };
    crate::native_ask::ask(app, title, question, false, allow, cancel)
}

/// Takes the "a question is on screen" flag; refused while another one is.
struct Asking<'a>(&'a AtomicBool);

impl<'a> Asking<'a> {
    fn take(flag: &'a AtomicBool) -> Result<Self, String> {
        if flag.swap(true, Ordering::SeqCst) {
            return Err("asking".to_owned());
        }
        Ok(Asking(flag))
    }
}

impl Drop for Asking<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

// ---- what the web view sees ----

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceDto {
    id: String,
    name: String,
    /// Unix seconds of the last sync contact.
    last_seen: Option<u64>,
    on: bool,
    paused: bool,
    connected: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueuedDto {
    peer: String,
    id: String,
    /// `queued` | `full`
    state: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatusDto {
    /// The hub runs (paired devices can reach this PC at home).
    running: bool,
    enabled: bool,
    devices: Vec<DeviceDto>,
    queued: Vec<QueuedDto>,
    /// Files both ways (no path, ever).
    files: Vec<FileView>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TakeDto {
    items: Vec<Entry>,
    answers: Vec<Answer>,
}

// ---- commands (all `async`: two of them wait for a native dialog) ----

#[tauri::command(async)]
pub fn exchange_status(app: AppHandle, state: State<'_, ExchangeHost>) -> StatusDto {
    let queued = state
        .files(&app)
        .map(|(_, o)| o.queued())
        .unwrap_or_default()
        .into_iter()
        .map(|(peer, id, state)| QueuedDto { peer, id, state })
        .collect();
    let files = state.disk(&app).map(|d| d.views()).unwrap_or_default();
    let Ok(parts) = state.parts() else {
        // the hub is off: the stored switch still says what the module is at this PC
        let enabled = exchange_dir(&app).is_some_and(|d| switch_at(&d).enabled());
        return StatusDto {
            running: false,
            enabled,
            devices: Vec::new(),
            queued,
            files,
        };
    };
    let devices = parts
        .trust
        .list()
        .into_iter()
        .filter(|d| !d.revoked)
        .map(|d| {
            let grant = parts.exchange.grant_of(&d.key);
            DeviceDto {
                id: hex(d.key.as_bytes()),
                name: plain(&d.name),
                last_seen: d.last_seen,
                on: grant.on,
                paused: grant.paused,
                connected: parts.exchange.connected(&d.key),
            }
        })
        .collect();
    StatusDto {
        running: true,
        enabled: parts.exchange.enabled(),
        devices,
        queued,
        files,
    }
}

/// Queues a message or link for a paired device; it goes out on that device's next session.
#[tauri::command(async)]
pub fn exchange_send(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    peer: String,
    id: String,
    kind: String,
    body: String,
) -> Result<(), String> {
    let parts = state.parts()?;
    let key = PublicKey::from_bytes(lan_sync::trust::file::from_hex32(&peer).ok_or("bad-peer")?);
    parts
        .trust
        .find_by_key(&key)
        .filter(|d| !d.revoked)
        .ok_or("not-found")?;
    // E4: nothing new is queued for a paused or switched-off device (the card stays waiting and goes
    // out once the device may exchange again), so a pause cannot be undone by a resend
    if !parts.exchange.grant_of(&key).effective() {
        return Err("paused".to_owned());
    }
    let item = Item::new(
        id_from_hex(&id).ok_or("bad-id")?,
        kind_from(&kind).ok_or("bad-kind")?,
        body,
    )
    .map_err(|_| "bad-item")?;
    let (_, outbox) = state.files(&app).ok_or("no-data-dir")?;
    // always the lower-case key: the hub looks the queue up by it
    outbox.push(&hex(key.as_bytes()), &item, unix_ms())
}

/// Received items the web view has not taken over yet, and the devices' answers it has not
/// confirmed (both survive a restart until `exchange_confirm`).
#[tauri::command(async)]
pub fn exchange_take(app: AppHandle, state: State<'_, ExchangeHost>) -> TakeDto {
    match state.files(&app) {
        Some((inbox, outbox)) => TakeDto {
            items: inbox.pending(),
            answers: outbox.answers(),
        },
        None => TakeDto {
            items: Vec::new(),
            answers: Vec::new(),
        },
    }
}

/// The web view stored these items and answers.
#[tauri::command(async)]
pub fn exchange_confirm(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    items: Vec<Key>,
    answers: Vec<Key>,
) {
    if let Some((inbox, outbox)) = state.files(&app) {
        inbox.confirm(&items);
        outbox.confirm_answers(&answers);
    }
}

/// The module at this PC: off is immediate; on with a stored grant is asked first.
#[tauri::command(async)]
pub fn exchange_set_enabled(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    enabled: bool,
) -> Result<(), String> {
    // E3: off is a narrowing and needs no hub – at app start the hub comes up only with the first
    // sync round, after the module services. The switch file is written now; the hub reads it.
    if !enabled {
        // under the slot lock, so `attach` sees this write or the parts see the call
        let slot = state.slot.lock().map_err(|_| "internal")?;
        return match slot.as_ref() {
            Some(parts) => parts.exchange.set_enabled(false),
            None => {
                let dir = exchange_dir(&app).ok_or("no-data-dir")?;
                switch_at(&dir)
                    .set(false)
                    .map_err(|_| lan_sync::trust::TrustError::Storage)
            }
        }
        .map_err(|_| "storage".to_owned());
    }
    let parts = state.parts()?;
    if parts.exchange.enabled() {
        return parts
            .exchange
            .set_enabled(true)
            .map_err(|_| "storage".to_owned());
    }
    let lang = crate::capture::native_lang(&app);
    let granted: Vec<String> = parts
        .trust
        .list()
        .into_iter()
        .filter(|d| !d.revoked && parts.exchange.grant_of(&d.key).effective())
        .map(|d| shown_name(lang, &d.name))
        .collect();
    if !granted.is_empty() {
        ask(&app, &state, &parts, lang, &granted.join(", "), None)?;
    }
    parts
        .exchange
        .set_enabled(true)
        .map_err(|_| "storage".to_owned())
}

/// One device's grant. Switching it on or un-pausing is asked first; off or pause is immediate.
#[tauri::command(async)]
pub fn exchange_set_device(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    id: String,
    on: bool,
    paused: bool,
) -> Result<(), String> {
    let parts = state.parts()?;
    let key = PublicKey::from_bytes(lan_sync::trust::file::from_hex32(&id).ok_or("bad-id")?);
    let device = parts
        .trust
        .find_by_key(&key)
        .filter(|d| !d.revoked)
        .ok_or("not-found")?;
    let grant = ExchangeGrant { on, paused };
    let old = parts.exchange.grant_of(&key);
    if grant.widens(&old) {
        let lang = crate::capture::native_lang(&app);
        // E5: the name is the peer's choice; the last contact tells two "Svens Handy" apart
        let seen = texts::remote_last_contact(lang, device.last_seen, unix_ms() / 1000);
        ask(
            &app,
            &state,
            &parts,
            lang,
            &shown_name(lang, &device.name),
            Some(&seen),
        )?;
        // answered for another state? (changed at the PC while the question was on screen)
        if parts.exchange.grant_of(&key) != old {
            return Err("changed".to_owned());
        }
    }
    parts
        .exchange
        .set_device(&key, grant)
        .map_err(|_| "storage".to_owned())?;
    // E4: paused or off (a lost phone): what waited for it is dropped, its cards say so
    if !grant.on || grant.paused {
        if let Some((_, outbox)) = state.files(&app) {
            outbox.discard_for(&hex(key.as_bytes()));
            let _ = app.emit(CHANGED, ());
        }
        if let Some(disk) = state.disk(&app) {
            disk.withdraw_for(key.as_bytes());
        }
    }
    Ok(())
}

// ---- files by token (package 2c) ----

/// What queuing picked or dropped files gave: their tokens, and how many could not go.
#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct QueuedFiles {
    tokens: Vec<String>,
    /// Over 4 GB.
    too_large: u32,
    /// Not a readable file (a folder, gone, no access).
    unreadable: u32,
}

/// The device a file may be queued for now: paired, granted and not paused; never while a phone
/// controls mouse and keyboard (remote control never moves files).
fn file_target(state: &ExchangeHost, peer: &str) -> Result<PublicKey, String> {
    let parts = state.parts()?;
    if parts.remote.full_session_open() {
        return Err("busy-controlled".to_owned());
    }
    let key = PublicKey::from_bytes(lan_sync::trust::file::from_hex32(peer).ok_or("bad-peer")?);
    parts
        .trust
        .find_by_key(&key)
        .filter(|d| !d.revoked)
        .ok_or("not-found")?;
    if !parts.exchange.enabled() || !parts.exchange.grant_of(&key).effective() {
        return Err("paused".to_owned());
    }
    Ok(key)
}

/// A dialog or an answer that a phone controlling mouse and keyboard could click: the ticket is
/// taken first, and `confirm` after the dialog refuses when such a session was open at any moment
/// in between (the same guard as `ask`). Without a running hub no phone can control this PC.
fn uncontrolled(
    state: &ExchangeHost,
) -> Result<Option<(Arc<Remote>, lan_sync::input::remote::Ticket)>, String> {
    let Ok(parts) = state.parts() else {
        return Ok(None);
    };
    let ticket = parts.remote.ticket();
    if parts.remote.full_session_open() {
        return Err("busy-controlled".to_owned());
    }
    Ok(Some((parts.remote.clone(), ticket)))
}

fn still_uncontrolled(
    guard: Option<(Arc<Remote>, lan_sync::input::remote::Ticket)>,
) -> Result<(), String> {
    match guard {
        Some((remote, ticket)) => remote
            .confirm(ticket)
            .map_err(|_| "busy-controlled".to_owned()),
        None => Ok(()),
    }
}

/// As `still_uncontrolled`, and against the hub that runs now: when it is not the one the ticket
/// was taken from (none ran, or it was restarted – every start makes a new `Remote`), it must not
/// have had a mouse/keyboard session at all.
fn still_uncontrolled_in(
    state: &ExchangeHost,
    guard: Option<(Arc<Remote>, lan_sync::input::remote::Ticket)>,
) -> Result<(), String> {
    if let Ok(parts) = state.parts() {
        let same = guard
            .as_ref()
            .is_some_and(|(remote, _)| Arc::ptr_eq(remote, &parts.remote));
        if !same && (parts.remote.full_session_open() || parts.remote.full_opened().0 > 0) {
            return Err("busy-controlled".to_owned());
        }
    }
    still_uncontrolled(guard)
}

/// Queues files Rust got from the dialog or the drop (hashes each: never on the main thread).
fn queue_paths(disk: &DiskFiles, key: &PublicKey, paths: &[std::path::PathBuf]) -> QueuedFiles {
    let mut out = QueuedFiles::default();
    for path in paths.iter().take(MAX_PICK) {
        match disk.queue(key.as_bytes(), path, None) {
            Ok(token) => out.tokens.push(token),
            Err(lan_sync::exchange::store::QueueError::TooLarge) => out.too_large += 1,
            Err(_) => out.unreadable += 1,
        }
    }
    out.unreadable += paths.len().saturating_sub(MAX_PICK) as u32;
    out
}

/// At most this many files per pick or drop.
const MAX_PICK: usize = 20;

/// Rust's own file dialog: the chosen files are queued for `peer`. `cancelled` when nothing was
/// chosen.
#[tauri::command(async)]
pub fn exchange_pick_files(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    peer: String,
) -> Result<QueuedFiles, String> {
    use tauri_plugin_dialog::DialogExt as _;
    let key = file_target(&state, &peer)?;
    let disk = state.disk(&app).ok_or("no-folder")?;
    let guard = uncontrolled(&state)?;
    let lang = crate::capture::native_lang(&app);
    let mut dialog = app
        .dialog()
        .file()
        .set_title(texts::exchange_pick_title(lang));
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    let picked = dialog.blocking_pick_files().ok_or("cancelled")?;
    let paths: Vec<std::path::PathBuf> = picked
        .into_iter()
        .filter_map(|f| f.into_path().ok())
        .collect();
    // checked again after the dialog: a remote session (even one already closed again) or a
    // pause may have started meanwhile
    still_uncontrolled_in(&state, guard)?;
    file_target(&state, &peer)?;
    Ok(queue_paths(&disk, &key, &paths))
}

/// Files dropped on the page (Windows: handed to Rust by WebView2, see `exchange_drop`); queued
/// on a worker thread, the page hears `exchange://dropped` with the outcome.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn dropped(app: &AppHandle, peer: &str, paths: Vec<std::path::PathBuf>) {
    let app = app.clone();
    let peer = peer.to_owned();
    std::thread::spawn(move || {
        let state = app.state::<ExchangeHost>();
        // the drag's ticket, once: a drop without one (or after a remote session) queues nothing
        let ticket = state.drag.lock().ok().and_then(|mut d| d.take());
        let checked = match ticket {
            Some(guard) => still_uncontrolled_in(&state, guard),
            // no drag began on the page (the page waits for its start before it drops)
            None => Err("failed".to_owned()),
        };
        let outcome = checked
            .and_then(|()| file_target(&state, &peer))
            .and_then(|key| {
                let disk = state.disk(&app).ok_or("no-folder")?;
                Ok(queue_paths(&disk, &key, &paths))
            });
        let _ = app.emit(
            DROPPED,
            match outcome {
                Ok(q) => DropNote {
                    queued: q,
                    error: None,
                },
                Err(e) => DropNote {
                    queued: QueuedFiles::default(),
                    error: Some(e),
                },
            },
        );
    });
}

/// A drag entered the exchange page: the remote-control ticket is taken now and checked at the
/// drop (a phone that controls mouse and keyboard must never move files, also not by dragging).
#[tauri::command(async)]
pub fn exchange_drag_start(state: State<'_, ExchangeHost>) -> Result<(), String> {
    // an older drag's ticket never carries over, also not when this one is refused
    if let Ok(mut d) = state.drag.lock() {
        *d = None;
    }
    let guard = uncontrolled(&state)?;
    if let Ok(mut d) = state.drag.lock() {
        *d = Some(guard);
    }
    Ok(())
}

/// The outcome of a drop (no path, no name).
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DropNote {
    queued: QueuedFiles,
    error: Option<String>,
}

const DROPPED: &str = "exchange://dropped";

fn disk_of(app: &AppHandle, state: &ExchangeHost) -> Result<Arc<DiskFiles>, String> {
    state.disk(app).ok_or_else(|| "no-folder".to_owned())
}

/// _Annehmen_ (`yes`) or no for files that ask; a yes after the session ended counts for the
/// next offer of the same file. Returns how many were answered.
#[tauri::command(async)]
pub fn exchange_answer(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    tokens: Vec<String>,
    yes: bool,
) -> Result<u32, String> {
    let disk = disk_of(&app, &state)?;
    // a controlling phone must not approve its own large file past the PC owner's question
    if yes {
        still_uncontrolled_in(&state, uncontrolled(&state)?)?;
    }
    Ok(tokens.iter().filter(|t| disk.answer(t, yes)).count() as u32)
}

/// Takes an outgoing file out of the queue (cancelled at the device if it was offered).
#[tauri::command(async)]
pub fn exchange_withdraw(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    token: String,
) -> Result<bool, String> {
    Ok(disk_of(&app, &state)?.withdraw(&token))
}

/// Removes finished cards; received files stay in their folder.
#[tauri::command(async)]
pub fn exchange_forget(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    tokens: Vec<String>,
) -> Result<(), String> {
    let disk = disk_of(&app, &state)?;
    let cache = app.path().app_cache_dir().ok();
    crate::exchange_files::forget(&disk, cache.as_deref(), &tokens);
    let _ = app.emit(CHANGED, ());
    Ok(())
}

/// „Nochmal senden“: a finished outgoing file is queued again (new token). `gone`: the file is
/// no longer where it was – the page asks to choose it again.
#[tauri::command(async)]
pub fn exchange_resend(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    token: String,
) -> Result<String, String> {
    let disk = disk_of(&app, &state)?;
    let peer = disk.view(&token).ok_or("not-found")?.peer;
    file_target(&state, &peer)?;
    crate::exchange_files::resend(&disk, &token).map_err(str::to_owned)
}

/// _Öffnen_: only a received `plain` file (checked here, never trusted from the page); „andere“
/// never.
#[tauri::command(async)]
pub fn exchange_open_file(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    token: String,
) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt as _;
    let disk = disk_of(&app, &state)?;
    // remote control never touches files: a click of a controlling phone opens nothing
    still_uncontrolled_in(&state, uncontrolled(&state)?)?;
    let path = crate::exchange_files::openable(&disk, &token).ok_or("not-openable")?;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|_| "failed".to_owned())
}

/// _Im Ordner zeigen_: the received file selected in its folder (every risk class). Showing runs
/// nothing and moves nothing, so it needs no remote-control guard (unlike _Öffnen_).
#[tauri::command(async)]
pub fn exchange_reveal(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    token: String,
) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt as _;
    let disk = disk_of(&app, &state)?;
    let path = crate::exchange_files::received(&disk, &token).ok_or("gone")?;
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|_| "failed".to_owned())
}

/// „Zu Unterlagen …“: the bytes of a received, finished file for a copy into the documents module
/// – only a regular, harmless file (the same check as _Öffnen_, `exchange_files::openable`) of at
/// most 10 MB (`crate::file_read`). A token in, bytes out, never a path. Like _Öffnen_ refused
/// while a phone controls mouse and keyboard (remote control never moves files). Codes: `gone`,
/// `too-large`, `not-readable`, `busy-controlled`.
#[tauri::command(async)]
pub fn exchange_read(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    token: String,
) -> Result<tauri::ipc::Response, String> {
    let disk = disk_of(&app, &state)?;
    still_uncontrolled_in(&state, uncontrolled(&state)?)?;
    crate::exchange_files::received(&disk, &token).ok_or(crate::file_read::GONE)?;
    let path =
        crate::exchange_files::openable(&disk, &token).ok_or(crate::file_read::NOT_READABLE)?;
    let bytes = crate::file_read::read_capped(&path)?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// The files either way (the list of `exchange_status` alone, for progress notes).
#[tauri::command(async)]
pub fn exchange_files(app: AppHandle, state: State<'_, ExchangeHost>) -> Vec<FileView> {
    state.disk(&app).map(|d| d.views()).unwrap_or_default()
}

/// The preview of a received image (JPEG bytes), made here on first use; empty when there is none.
#[tauri::command(async)]
pub fn exchange_thumb(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
    token: String,
) -> Result<tauri::ipc::Response, String> {
    let since = crate::exchange_files::wipes();
    let disk = disk_of(&app, &state)?;
    let cache = app.path().app_cache_dir().map_err(|_| "no-data-dir")?;
    let bytes = crate::exchange_files::thumbnail(&disk, &cache, &token, since).unwrap_or_default();
    Ok(tauri::ipc::Response::new(bytes))
}

/// The receive folder as the page may see it: its last name only, whether it was chosen here,
/// and whether files can come in at all.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderDto {
    name: Option<String>,
    chosen: bool,
}

#[tauri::command(async)]
pub fn exchange_folder(app: AppHandle) -> FolderDto {
    match receive_folder(&app) {
        Some((dir, chosen)) => FolderDto {
            name: dir.file_name().map(|n| n.to_string_lossy().into_owned()),
            chosen,
        },
        None => FolderDto {
            name: None,
            chosen: false,
        },
    }
}

/// Rust's folder dialog: `set`, `refused` (a startup, system or linked folder; nothing stored) or
/// `cancelled`. Received files go there from the next file on.
#[tauri::command(async)]
pub fn exchange_choose_folder(
    app: AppHandle,
    state: State<'_, ExchangeHost>,
) -> Result<String, String> {
    use tauri_plugin_dialog::DialogExt as _;
    let guard = uncontrolled(&state)?;
    // a part of a file that is still coming in lives in the current folder
    if state.receiving(&app) {
        return Err("busy".to_owned());
    }
    let lang = crate::capture::native_lang(&app);
    let mut dialog = app
        .dialog()
        .file()
        .set_title(texts::exchange_folder_title(lang));
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    let Some(chosen) = dialog.blocking_pick_folder() else {
        return Ok("cancelled".into());
    };
    still_uncontrolled_in(&state, guard)?;
    if state.receiving(&app) {
        return Err("busy".to_owned());
    }
    let chosen = chosen.into_path().map_err(|_| "dir")?;
    let Some(folder) = checked_folder(&chosen, &forbidden(&app)) else {
        return Ok("refused".into());
    };
    let dir = exchange_dir(&app).ok_or("no-data-dir")?;
    let old = receive_folder(&app).map(|(d, _)| d);
    store_folder(&dir.join("settings.json"), Some(&folder))?;
    if let Some(old) = old.filter(|o| *o != folder) {
        state.drop_paused_parts(&app, &old);
    }
    state.use_folder(&app, folder);
    Ok("set".into())
}

/// Back to `Downloads/Nemo`. (An offer that arrives between the `busy` check and the switch
/// still writes its part to the old folder and ends `failed`; accepted – the window is one call.)
#[tauri::command(async)]
pub fn exchange_reset_folder(app: AppHandle, state: State<'_, ExchangeHost>) -> Result<(), String> {
    still_uncontrolled_in(&state, uncontrolled(&state)?)?;
    if state.receiving(&app) {
        return Err("busy".to_owned());
    }
    let forbidden = forbidden(&app);
    let folder = default_folder(app.path().download_dir().ok(), &forbidden).ok_or("no-folder")?;
    let dir = exchange_dir(&app).ok_or("no-data-dir")?;
    let old = receive_folder(&app).map(|(d, _)| d);
    store_folder(&dir.join("settings.json"), None)?;
    if let Some(old) = old.filter(|o| *o != folder) {
        state.drop_paused_parts(&app, &old);
    }
    state.use_folder(&app, folder);
    Ok(())
}

/// Opens the receive folder in the file manager (created when it is not there yet).
#[tauri::command(async)]
pub fn exchange_reveal_folder(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt as _;
    let (dir, _) = receive_folder(&app).ok_or("no-folder")?;
    std::fs::create_dir_all(&dir).map_err(|_| "io")?;
    app.opener()
        .open_path(dir.to_string_lossy(), None::<&str>)
        .map_err(|_| "failed".to_owned())
}

/// The native question, never while a phone controls mouse and keyboard (it could click it).
fn ask(
    app: &AppHandle,
    state: &ExchangeHost,
    parts: &Parts,
    lang: Lang,
    names: &str,
    extra: Option<&str>,
) -> Result<(), String> {
    // The ticket comes first: a mouse/keyboard session opened at any moment from here on –
    // before the question, while it is on screen (and closed again), or still open – refuses.
    let ticket = parts.remote.ticket();
    if parts.remote.full_session_open() {
        return Err("busy-controlled".to_owned());
    }
    let _asking = Asking::take(&state.asking)?;
    if !confirmed(app, lang, names, extra) {
        return Err("cancelled".to_owned());
    }
    parts
        .remote
        .confirm(ticket)
        .map_err(|_| "busy-controlled".to_owned())?;
    // F2: a hub restarted while the question was on screen has other controls
    if !state
        .parts()
        .is_ok_and(|now| Arc::ptr_eq(&now.exchange, &parts.exchange))
    {
        return Err("changed".to_owned());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_in_a_dialog_are_plain_text() {
        assert_eq!(plain("Svens\u{202E}Handy\n"), "SvensHandy");
        assert_eq!(shown_name(Lang::De, "  "), "Dein Handy");
        assert_eq!(shown_name(Lang::En, ""), "Your phone");
        assert_eq!(plain("Pi\u{FEFF}xel\u{2060} 7\u{00AD}"), "Pixel 7");
    }

    // E5 (launch review 2026-11): the peer chooses its name. In the native question it must stay
    // one line (U+2028/U+2029 are line breaks there) and must not close the quotes or turn the
    // sentence around – the same rule as the remote-control questions.
    #[test]
    fn a_peer_name_cannot_break_or_steer_the_native_question() {
        assert_eq!(
            plain("Handy\u{2028}Erlaubt nur Links"),
            "Handy Erlaubt nur Links"
        );
        assert_eq!(plain("Handy\u{2029}\u{2029}x"), "Handy x");
        assert_eq!(plain("Handy“ darf nichts. „"), "Handy' darf nichts. '");
        assert_eq!(plain("  viel   Platz  "), "viel Platz");
        let long = plain(&"x".repeat(100));
        assert_eq!(long.chars().count(), 40);
        assert!(long.ends_with('…'));
    }
}
