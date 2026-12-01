//! Device exchange: files on disk (package 2b-2), on the PC and on the phone alike (concept
//! `docs/design/device-exchange/CONCEPT.md` §4–6). [`DiskFiles`] is the receiver's store and the
//! sender's queue; on the PC it is the hub's [`ExchangeFiles`](super::files::ExchangeFiles), on
//! the phone the device client drives it (`exchange::device`).
//!
//! **Receiving.** An accepted file is written to `<folder>/.nemo-incoming/<peer>-<id>.part`
//! (named from the authenticated device and the validated id only, `name::part`), hashed while it
//! is written, next to a small `<peer>-<id>.json` with the offer's size, SHA-256 and start time. A
//! part is resumed only by the same device, for the same id, size and hash, within 24 h; the
//! resumed bytes are hashed again before the accept. At `finish` length and SHA-256 must match
//! the offer (**the authoritative check**, also after a resume); then the file gets its cleaned
//! name create-new through `name::candidates` – a file that is there is never replaced – and,
//! on Windows, the origin mark `Zone.Identifier` (ZoneId 3). A mark that cannot be written makes
//! the file „andere“ (never _Öffnen_). Expired and orphaned parts go at start and once per session
//! ([`DiskFiles::sweep`]); nothing that this store did not name is ever deleted.
//!
//! **Limits** (fixed): without asking up to 100 MB per file and 1 GB per device per day, above
//! either the offer waits for the user (_Annehmen_, [`DiskFiles::answer`]). The day count lives in
//! the app's data (`daycount.json`), counts every byte written to a part – cancelled and failed
//! transfers too, resumed bytes once – and starts again when the local day changes ([`Host::today`];
//! never on a restart). Free space is checked before an accept: what stays free after this file and
//! the rest of every open part must not drop below the floor (PC 1 GB, phone 500 MB); on the phone
//! the folder is capped at 2 GB.
//!
//! **Sending.** A file is queued from a path that only Rust knows (a dialog, a drop, a copy in the
//! app's cache – package 2c), hashed once when queued; the offer carries that hash. While it is
//! read its size and modification time must stay, a read from the start hashes it again and the
//! last read compares (a changed file is cancelled). A resume reads from the offset without that
//! check: the receiver's check against the offer is the guard.
//!
//! **Sessions.** Every call names the connection's [`Session`]. Calls for one (device, id) are
//! serialized and the newest session wins: a call of an older session than the transfer's owner
//! changes nothing.
//!
//! **What leaves Rust.** [`FileView`]: a random token, the cleaned name, size, media type, risk,
//! state and progress – never a path. Paths stay in the app's data (`files.json`). Nothing is
//! logged; `Debug` shows no name, path, size or content.

use super::name::{self, Risk};
use super::wire::{Offer, RefuseCode, ResultCode, WaitReason, MAX_FILE};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};

const MB: u64 = 1024 * 1024;
/// Without asking: one file up to this size …
pub const ASK_ABOVE: u64 = 100 * MB;
/// … and up to this much from one device per local day.
pub const DAILY: u64 = 1024 * MB;
/// A part is resumed within this time, then it goes.
pub const KEEP_PART_MS: u64 = 24 * 60 * 60 * 1000;
/// The folder of half-written files inside the target folder.
pub const INCOMING_DIR: &str = ".nemo-incoming";
/// At most this many progress notes per file and second (one per 250 ms).
pub const PROGRESS_EVERY_MS: u64 = 250;
/// The day count is written to disk at least every this many new bytes (and at every end; a
/// crash loses at most this much of the count).
const COUNT_SAVE_EVERY: u64 = 16 * MB;
/// Records kept (oldest finished ones go first).
pub const MAX_RECORDS: usize = 500;

/// The number of one exchange connection, unique and growing for the process: a larger one is a
/// newer session.
pub type Session = u64;

static SESSIONS: AtomicU64 = AtomicU64::new(1);

/// A fresh, larger session number.
pub fn next_session() -> Session {
    SESSIONS.fetch_add(1, Ordering::SeqCst)
}

/// The receiver's answer to an offer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    /// Take it, from this offset (`> 0`: the part of an earlier session is resumed).
    Accept {
        from: u64,
    },
    /// The user decides first (_Annehmen_); answered later through `decided`.
    Wait(WaitReason),
    Refuse(RefuseCode),
}

/// Why an incoming transfer or a waiting offer ended before `finish`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Stopped {
    /// The session ended (connection lost, replaced, closed): keep the part for a resume
    /// („Pausiert“).
    Lost,
    /// The sending device's user cancelled it: the part may go („Abgebrochen“).
    Cancelled,
    /// An offer that waited for this side's user is gone (cancelled, or the session ended): drop
    /// its _Annehmen_ prompt. A later decision for it is not asked for any more; the device offers
    /// it again on a new session, and `offered` decides again.
    Withdrawn,
}

/// How an outgoing file ended, from the sender's side.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SendOutcome {
    /// The device waits for its user; the file stays queued and the offer stands.
    Waiting(WaitReason),
    /// The device refused it.
    Refused(RefuseCode),
    /// Every byte went out and the device answered.
    Done(ResultCode),
    /// The device's user cancelled it: it leaves the queue.
    Cancelled,
    /// The file could not be read (changed, gone, withdrawn at the PC) or the session ended
    /// first: it stays queued (unless the PC took it out) and is offered again on the next
    /// session, where the device resumes its part.
    Interrupted,
}

/// The receiver's limits on this device.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Limits {
    /// Free space that must stay on the target's volume after an accepted file.
    pub floor: u64,
    /// Most bytes the target folder may hold (the phone's app storage), parts included.
    pub cap: Option<u64>,
}

impl Limits {
    pub const PC: Limits = Limits {
        floor: 1024 * MB,
        cap: None,
    };
    pub const PHONE: Limits = Limits {
        floor: 500 * MB,
        cap: Some(2048 * MB),
    };
}

/// What the store needs from the platform (the shell; tests set the clock and the disk).
pub trait Host: Send + Sync {
    /// Unix milliseconds.
    fn now_ms(&self) -> u64;
    /// The local calendar day (`YYYY-MM-DD`): the day count starts again when it changes.
    fn today(&self) -> String;
    /// Free bytes on the volume that holds `dir`; `None` when unknown (then nothing is accepted).
    fn free(&self, dir: &Path) -> Option<u64>;
    /// Marks a finished file as coming from another device (Windows: `Zone.Identifier`, ZoneId 3).
    /// `false`: the mark could not be written (the file is then „andere“).
    fn mark(&self, path: &Path) -> bool;
    /// The localized name of a file whose name says nothing („Datei“, „File“).
    fn fallback(&self) -> String;
    /// A file changed: its state (`progress == false`, always) or its progress (at most every
    /// [`PROGRESS_EVERY_MS`]). Carries the token only. Must not block.
    fn changed(&self, token: &str, progress: bool);
}

/// The platform's own host: the system clock, the Windows origin mark of `file-names`. The shell
/// gives the local day, free space and the localized fallback name.
pub fn mark_file(path: &Path) -> bool {
    name::mark_of_the_web(path, None).is_ok()
}

/// Which way a file goes, seen from this device.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Direction {
    In,
    Out,
}

/// Where a file stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum FileState {
    /// In: waits for this side's user (_Annehmen_); `reason` says why.
    Asking,
    /// In: being written. Out: being read.
    Receiving,
    Sending,
    /// In: the session ended; the part waits 24 h for a resume.
    Paused,
    /// In: in place. Out: the device has it.
    Done,
    /// In: length or hash did not match (the part is gone). Out: the device said so.
    Mismatch,
    /// No room (this side when receiving, the device when sending).
    Full,
    /// Writing or reading failed.
    Failed,
    /// The other side's user (or this one) cancelled it.
    Cancelled,
    /// In: this side's user said no.
    Declined,
    /// In: the offer is gone before anybody answered (its prompt disappears quietly).
    Withdrawn,
    /// Out: waits for the next session of the device.
    Queued,
    /// Out: the device's user decides first.
    Waiting,
    /// Out: the device does not take it (`reason`: too-large, full, declined, not-granted,
    /// rejected).
    Refused,
}

impl FileState {
    fn finished(self) -> bool {
        !matches!(
            self,
            FileState::Asking
                | FileState::Receiving
                | FileState::Sending
                | FileState::Paused
                | FileState::Queued
                | FileState::Waiting
        )
    }
}

/// One file as the web view sees it: no path, ever.
#[derive(Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FileView {
    /// Opaque and random; names the file in every later call (package 2c).
    pub token: String,
    /// The other device's key (hex) and the file's id (hex).
    pub peer: String,
    pub id: String,
    pub direction: Direction,
    /// The cleaned name (in: the final one once it is in place).
    pub name: String,
    pub size: u64,
    pub mime: String,
    /// `plain` (may be opened on a click) or `other` (only „Im Ordner zeigen“).
    pub risk: &'static str,
    pub state: FileState,
    /// `large` / `daily` (asking), a refuse code (refused).
    pub reason: Option<String>,
    /// Bytes written or read so far.
    pub done: u64,
    /// Unix ms of the record.
    pub at: u64,
}

impl std::fmt::Debug for FileView {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("FileView(..)")
    }
}

/// One file in `files.json` (the app's data; the path never leaves Rust).
#[derive(Clone, Serialize, Deserialize)]
struct Record {
    token: String,
    peer: String,
    id: String,
    direction: Direction,
    name: String,
    size: u64,
    mime: String,
    /// Hex SHA-256 of the offer (in) or taken when queued (out).
    sha: String,
    risk_plain: bool,
    state: FileState,
    reason: Option<String>,
    done: u64,
    at: u64,
    /// In: the user said yes once (a resume after a restart does not ask again).
    #[serde(default)]
    approved: bool,
    /// In: the finished file. Out: the queued file.
    #[serde(default)]
    path: Option<PathBuf>,
    /// Out: modification time (ms) when queued.
    #[serde(default)]
    mtime: Option<u64>,
}

impl Record {
    fn view(&self) -> FileView {
        FileView {
            token: self.token.clone(),
            peer: self.peer.clone(),
            id: self.id.clone(),
            direction: self.direction,
            name: self.name.clone(),
            size: self.size,
            mime: self.mime.clone(),
            risk: if self.risk_plain { "plain" } else { "other" },
            state: self.state,
            reason: self.reason.clone(),
            done: self.done,
            at: self.at,
        }
    }
}

/// The side file of a part: what was offered and when it started.
#[derive(Serialize, Deserialize, PartialEq, Eq)]
struct PartMeta {
    size: u64,
    sha: String,
    started: u64,
}

#[derive(Default, Serialize, Deserialize)]
struct DayFile {
    day: String,
    bytes: HashMap<String, u64>,
}

type Key = ([u8; 32], [u8; 16]);

/// An incoming file being written.
struct Writing {
    file: File,
    hasher: Sha256,
    written: u64,
}

#[derive(Default)]
struct InSlot {
    owner: Session,
    offer: Option<Offer>,
    /// The user's answer to a waiting offer, not asked for yet.
    answer: Option<bool>,
    writing: Option<Writing>,
    /// The same file is already in place (its `result` was lost): accepted at its end, `finish`
    /// answers `ok` without placing it twice.
    already: bool,
}

/// An outgoing file being read.
struct Reading {
    file: File,
    hasher: Option<Sha256>,
    next: u64,
}

#[derive(Default)]
struct OutSlot {
    owner: Session,
    reading: Option<Reading>,
}

#[derive(Default)]
struct Records {
    list: Vec<Record>,
    /// When each token's progress was last told (memory only).
    noted: HashMap<String, u64>,
}

/// Why a file could not be queued.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum QueueError {
    /// Not a readable regular file.
    Unreadable,
    /// Over 4 GB, or the phone's queue would hold more than its cap.
    TooLarge,
    /// The queue's file could not be written.
    Storage,
}

/// The receiver's store and the sender's queue of this device (see the module's header).
pub struct DiskFiles {
    host: Arc<dyn Host>,
    limits: Limits,
    /// The app's data folder for `files.json` and `daycount.json`.
    data: PathBuf,
    /// Where received files go.
    folder: Mutex<PathBuf>,
    /// One slot per incoming file, kept for the run (a slot is never taken out of the map, so a
    /// late call of a replaced session can never remove the newer session's slot).
    incoming: Mutex<HashMap<Key, Arc<Mutex<InSlot>>>>,
    /// Bytes still to come per open part (read for the free-space check without any slot lock).
    rest: Mutex<HashMap<Key, u64>>,
    outgoing: Mutex<HashMap<Key, Arc<Mutex<OutSlot>>>>,
    records: Mutex<Records>,
    days: Mutex<(DayFile, u64)>,
    swept: AtomicU64,
}

impl std::fmt::Debug for DiskFiles {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("DiskFiles(..)")
    }
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    match m.lock() {
        Ok(g) => g,
        Err(p) => p.into_inner(),
    }
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn unhex<const N: usize>(text: &str) -> Option<[u8; N]> {
    // lower case only: the store names its files so, and another spelling is not its file
    if text.len() != N * 2
        || !text
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
    {
        return None;
    }
    let mut out = [0u8; N];
    for (i, pair) in text.as_bytes().chunks(2).enumerate() {
        out[i] = u8::from_str_radix(std::str::from_utf8(pair).ok()?, 16).ok()?;
    }
    Some(out)
}

fn random_hex() -> Option<String> {
    let mut b = [0u8; 16];
    getrandom::fill(&mut b).ok()?;
    Some(hex(&b))
}

/// A full disk, as the OS says it (ENOSPC, ERROR_DISK_FULL, ERROR_HANDLE_DISK_FULL).
fn disk_full(e: &std::io::Error) -> bool {
    match e.raw_os_error() {
        #[cfg(windows)]
        Some(112) | Some(39) => true,
        #[cfg(not(windows))]
        Some(28) => true,
        _ => false,
    }
}

fn read_json<T: for<'de> Deserialize<'de> + Default>(path: &Path) -> T {
    match fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).unwrap_or_else(|_| {
            // never overwrite what cannot be read: move it aside
            let mut aside = path.as_os_str().to_owned();
            aside.push(".broken");
            let _ = fs::rename(path, aside);
            T::default()
        }),
        Err(_) => T::default(),
    }
}

fn write_json<T: Serialize>(path: &Path, value: &T) -> std::io::Result<()> {
    let bytes = serde_json::to_vec(value).map_err(std::io::Error::other)?;
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    {
        let mut f = File::create(&tmp)?;
        f.write_all(&bytes)?;
        f.sync_all()?;
    }
    fs::rename(&tmp, path)
}

/// Media type → extension, and back (a small, plain table; anything else is unknown).
const TYPES: &[(&str, &str)] = &[
    ("image/jpeg", "jpg"),
    ("image/png", "png"),
    ("image/gif", "gif"),
    ("image/webp", "webp"),
    ("image/heic", "heic"),
    ("image/heif", "heif"),
    ("image/avif", "avif"),
    ("image/bmp", "bmp"),
    ("application/pdf", "pdf"),
    ("text/plain", "txt"),
    ("text/markdown", "md"),
    ("text/csv", "csv"),
    ("audio/mpeg", "mp3"),
    ("audio/mp4", "m4a"),
    ("audio/aac", "aac"),
    ("audio/ogg", "ogg"),
    ("audio/opus", "opus"),
    ("audio/flac", "flac"),
    ("audio/wav", "wav"),
    ("video/mp4", "mp4"),
    ("video/quicktime", "mov"),
    ("video/webm", "webm"),
    ("video/x-matroska", "mkv"),
    ("application/zip", "zip"),
];

/// The extension of a media type, if it is a known plain one.
pub fn extension_of(mime: &str) -> Option<&'static str> {
    TYPES
        .iter()
        .find(|(m, _)| m.eq_ignore_ascii_case(mime))
        .map(|(_, e)| *e)
}

/// The media type of a name's extension, or empty (unknown).
pub fn mime_of(name: &str) -> &'static str {
    match name::extension(name) {
        Some(ext) => TYPES
            .iter()
            .find(|(_, e)| {
                e.eq_ignore_ascii_case(ext) || (ext.eq_ignore_ascii_case("jpeg") && *e == "jpg")
            })
            .map_or("", |(m, _)| *m),
        None => "",
    }
}

/// The name a received file gets: the sender's name cleaned; when that says nothing (`Datei`),
/// the localized fallback with the extension of a known media type.
pub fn received_name(raw: &str, mime: &str, fallback: &str) -> String {
    let cleaned = name::clean(raw);
    if cleaned != name::FALLBACK {
        return cleaned;
    }
    let stem = name::clean(fallback);
    match extension_of(mime) {
        Some(ext) => name::clean(&format!("{stem}.{ext}")),
        None => stem,
    }
}

/// Whether received files must not go to this folder: not absolute, a volume's root, a startup
/// or system folder (by name), or inside one of `forbidden` (the shell's list: the Startup
/// folders, Windows, Program Files, the app's own data). Compared without case.
pub fn folder_refused(dir: &Path, forbidden: &[PathBuf]) -> bool {
    use std::path::Component;
    if !dir.is_absolute() || dir.parent().is_none() {
        return true;
    }
    let parts = |p: &Path| -> Vec<String> {
        p.components()
            .filter_map(|c| match c {
                Component::Normal(s) => Some(s.to_string_lossy().to_lowercase()),
                Component::Prefix(s) => Some(s.as_os_str().to_string_lossy().to_lowercase()),
                Component::RootDir => Some(String::from("/")),
                Component::CurDir => None,
                Component::ParentDir => Some(String::from("..")),
            })
            .collect()
    };
    let mine = parts(dir);
    if mine.len() < 2 || mine.iter().any(|c| c == "..") {
        return true;
    }
    const NAMED: &[&str] = &[
        "startup",
        "autostart",
        "autorun",
        "start menu",
        "system32",
        "syswow64",
        "init.d",
        "launchagents",
        "launchdaemons",
    ];
    if mine.iter().any(|c| NAMED.contains(&c.as_str())) {
        return true;
    }
    forbidden.iter().any(|f| {
        let theirs = parts(f);
        !theirs.is_empty() && mine.len() >= theirs.len() && mine[..theirs.len()] == theirs[..]
    })
}

impl DiskFiles {
    /// Opens the store: records and the day count from `data`, received files into `folder`
    /// (created on the first accept). Transfers that were running when the app ended are paused
    /// (in) or queued again (out); expired and orphaned parts go.
    pub fn open(host: Arc<dyn Host>, limits: Limits, data: &Path, folder: PathBuf) -> DiskFiles {
        let _ = fs::create_dir_all(data);
        let mut list: Vec<Record> = read_json(&data.join("files.json"));
        for r in &mut list {
            r.state = match r.state {
                FileState::Receiving => FileState::Paused,
                // nobody can answer a prompt of a session that is gone: it ends quietly
                FileState::Asking => FileState::Withdrawn,
                FileState::Sending | FileState::Waiting => FileState::Queued,
                s => s,
            };
            if matches!(r.state, FileState::Paused | FileState::Withdrawn) {
                r.reason = None;
            }
        }
        let days: DayFile = read_json(&data.join("daycount.json"));
        let files = DiskFiles {
            host,
            limits,
            data: data.to_owned(),
            folder: Mutex::new(folder),
            incoming: Mutex::default(),
            rest: Mutex::default(),
            outgoing: Mutex::default(),
            records: Mutex::new(Records {
                list,
                noted: HashMap::new(),
            }),
            days: Mutex::new((days, 0)),
            swept: AtomicU64::new(0),
        };
        files.sweep();
        files
    }

    /// Where received files go from now on (the shell checked it with [`folder_refused`]).
    pub fn set_folder(&self, folder: PathBuf) {
        *lock(&self.folder) = folder;
    }

    fn folder(&self) -> PathBuf {
        lock(&self.folder).clone()
    }

    fn parts_dir(&self) -> PathBuf {
        self.folder().join(INCOMING_DIR)
    }

    /// Bytes the received files take: the target folder and its parts (what the phone's cap counts).
    pub fn used_bytes(&self) -> u64 {
        self.used()
    }

    /// Every file this store knows, newest last – as the web view may see them.
    pub fn views(&self) -> Vec<FileView> {
        lock(&self.records).list.iter().map(Record::view).collect()
    }

    pub fn view(&self, token: &str) -> Option<FileView> {
        lock(&self.records)
            .list
            .iter()
            .find(|r| r.token == token)
            .map(Record::view)
    }

    /// The path of a finished incoming file or a queued outgoing one, for Rust only (package 2c's
    /// commands by token).
    pub fn path_of(&self, token: &str) -> Option<PathBuf> {
        let records = lock(&self.records);
        let r = records.list.iter().find(|r| r.token == token)?;
        match (r.direction, r.state) {
            (Direction::In, FileState::Done) | (Direction::Out, _) => r.path.clone(),
            _ => None,
        }
    }

    /// The file's records leave the list (the card was deleted); the file on disk stays.
    pub fn forget(&self, tokens: &[String]) {
        let mut records = lock(&self.records);
        records
            .list
            .retain(|r| !(tokens.contains(&r.token) && r.state.finished()));
        self.save_records(&records);
    }

    // ---- bookkeeping ----

    fn save_records(&self, records: &Records) {
        let _ = write_json(&self.data.join("files.json"), &records.list);
    }

    /// Changes one record (found by direction, peer and id) and tells the shell.
    fn update(
        &self,
        dir: Direction,
        peer: &[u8; 32],
        id: &[u8; 16],
        f: impl FnOnce(&mut Record),
    ) -> Option<String> {
        let (peer, id) = (hex(peer), hex(id));
        let mut records = lock(&self.records);
        let r = records
            .list
            .iter_mut()
            .rev()
            .find(|r| r.direction == dir && r.peer == peer && r.id == id)?;
        let before = (r.state, r.reason.clone(), r.name.clone());
        f(r);
        let token = r.token.clone();
        let changed = before != (r.state, r.reason.clone(), r.name.clone());
        if changed {
            self.save_records(&records);
            records.noted.insert(token.clone(), self.host.now_ms());
            drop(records);
            self.host.changed(&token, false);
        }
        Some(token)
    }

    /// Progress of one record, told at most every [`PROGRESS_EVERY_MS`] (memory only).
    fn progress(&self, dir: Direction, peer: &[u8; 32], id: &[u8; 16], done: u64) {
        let (peer, id) = (hex(peer), hex(id));
        let now = self.host.now_ms();
        let mut records = lock(&self.records);
        let Some(r) = records
            .list
            .iter_mut()
            .rev()
            .find(|r| r.direction == dir && r.peer == peer && r.id == id)
        else {
            return;
        };
        r.done = done;
        let token = r.token.clone();
        let last = records.noted.get(&token).copied();
        if last.is_some_and(|t| now.saturating_sub(t) < PROGRESS_EVERY_MS) {
            return;
        }
        records.noted.insert(token.clone(), now);
        drop(records);
        self.host.changed(&token, true);
    }

    fn push_record(&self, record: Record) {
        let token = record.token.clone();
        let mut records = lock(&self.records);
        records.list.push(record);
        while records.list.len() > MAX_RECORDS {
            match records.list.iter().position(|r| r.state.finished()) {
                Some(i) => {
                    let gone = records.list.remove(i);
                    records.noted.remove(&gone.token);
                }
                None => break,
            }
        }
        self.save_records(&records);
        drop(records);
        self.host.changed(&token, false);
    }

    /// Bytes this device received today (local day).
    pub fn today(&self, peer: &[u8; 32]) -> u64 {
        let mut days = lock(&self.days);
        self.roll(&mut days);
        days.0.bytes.get(&hex(peer)).copied().unwrap_or(0)
    }

    fn roll(&self, days: &mut (DayFile, u64)) {
        let today = self.host.today();
        if days.0.day != today {
            days.0 = DayFile {
                day: today,
                bytes: HashMap::new(),
            };
            days.1 = 0;
            let _ = write_json(&self.data.join("daycount.json"), &days.0);
        }
    }

    fn count(&self, peer: &[u8; 32], n: u64) {
        let mut days = lock(&self.days);
        self.roll(&mut days);
        *days.0.bytes.entry(hex(peer)).or_insert(0) += n;
        days.1 += n;
        if days.1 >= COUNT_SAVE_EVERY {
            days.1 = 0;
            let _ = write_json(&self.data.join("daycount.json"), &days.0);
        }
    }

    #[cfg(test)]
    pub(crate) fn count_for_tests(&self, peer: &[u8; 32], n: u64) {
        self.count(peer, n);
    }

    fn save_count(&self) {
        let mut days = lock(&self.days);
        if days.1 > 0 {
            days.1 = 0;
            let _ = write_json(&self.data.join("daycount.json"), &days.0);
        }
    }

    fn in_slot(&self, peer: &[u8; 32], id: &[u8; 16]) -> Arc<Mutex<InSlot>> {
        lock(&self.incoming)
            .entry((*peer, *id))
            .or_default()
            .clone()
    }

    fn out_slot(&self, peer: &[u8; 32], id: &[u8; 16]) -> Arc<Mutex<OutSlot>> {
        lock(&self.outgoing)
            .entry((*peer, *id))
            .or_default()
            .clone()
    }

    fn part_paths(&self, peer: &[u8; 32], id: &[u8; 16]) -> (PathBuf, PathBuf) {
        let dir = self.parts_dir();
        let part = name::part(peer, id);
        let meta = format!("{}.json", part.trim_end_matches(".part"));
        (dir.join(part), dir.join(meta))
    }

    /// Removes expired parts (over 24 h) and parts without their side file, and side files without
    /// a part – only names this store makes, never a part that is being written. Run at start and
    /// once per session.
    pub fn sweep(&self) {
        // a parts folder that cannot be read (a drive offline) says nothing about the parts
        if !self.sweep_parts() {
            return;
        }
        // a paused card whose part is gone (expired, the folder removed) cannot go on any more
        let paused: Vec<([u8; 32], [u8; 16])> = lock(&self.records)
            .list
            .iter()
            .filter(|r| r.direction == Direction::In && r.state == FileState::Paused)
            .filter_map(|r| Some((unhex::<32>(&r.peer)?, unhex::<16>(&r.id)?)))
            .collect();
        for (peer, id) in paused {
            if !self.part_paths(&peer, &id).0.is_file() {
                self.update(Direction::In, &peer, &id, |r| {
                    // only if still paused: another session may have taken it on meanwhile
                    if r.state == FileState::Paused {
                        r.state = FileState::Failed;
                        r.reason = Some("expired".to_owned());
                    }
                });
            }
        }
    }

    /// `false` when the parts folder cannot be read (missing counts as read: no parts).
    fn sweep_parts(&self) -> bool {
        let dir = self.parts_dir();
        let entries = match fs::read_dir(&dir) {
            Ok(e) => e,
            // missing parts in a folder that is there: no parts; a missing folder (a drive gone)
            // says nothing
            Err(e) => return e.kind() == std::io::ErrorKind::NotFound && self.folder().is_dir(),
        };
        let now = self.host.now_ms();
        // the slots are copied out first: no slot is ever locked while the map is (lock order)
        let slots: Vec<(Key, Arc<Mutex<InSlot>>)> = lock(&self.incoming)
            .iter()
            .map(|(k, s)| (*k, s.clone()))
            .collect();
        let busy: Vec<String> = slots
            .iter()
            .filter(|(_, s)| {
                // a slot in use right now, or one with an offer, is never swept
                s.try_lock()
                    .map_or(true, |s| s.writing.is_some() || s.offer.is_some())
            })
            .map(|((p, i), _)| name::part(p, i))
            .collect();
        for entry in entries.flatten() {
            let file = entry.file_name().to_string_lossy().into_owned();
            let Some(stem) = file
                .strip_suffix(".part")
                .or_else(|| file.strip_suffix(".json"))
            else {
                continue;
            };
            let Some((p, i)) = stem.split_once('-') else {
                continue;
            };
            let (Some(peer), Some(id)) = (unhex::<32>(p), unhex::<16>(i)) else {
                continue;
            };
            if busy.contains(&name::part(&peer, &id)) {
                continue;
            }
            let (part, meta) = self.part_paths(&peer, &id);
            let fresh = fs::read(&meta)
                .ok()
                .and_then(|b| serde_json::from_slice::<PartMeta>(&b).ok())
                .is_some_and(|m| now.saturating_sub(m.started) < KEEP_PART_MS);
            if !(fresh && part.is_file()) {
                let _ = fs::remove_file(&part);
                let _ = fs::remove_file(&meta);
                // a paused file whose part is gone cannot go on any more
                self.update(Direction::In, &peer, &id, |r| {
                    if r.state == FileState::Paused {
                        r.state = FileState::Failed;
                        r.reason = Some("expired".to_owned());
                    }
                });
            }
        }
        true
    }

    fn sweep_once_per(&self, session: Session) {
        if self.swept.swap(session, Ordering::SeqCst) != session {
            self.sweep();
        }
    }

    // ---- receiving ----

    /// A device offers a file (checked by the wire; its name is raw and untrusted).
    pub fn offered(&self, peer: &[u8; 32], session: Session, offer: &Offer) -> Decision {
        self.sweep_once_per(session);
        let slot = self.in_slot(peer, offer.id());
        let mut slot = lock(&slot);
        if session < slot.owner {
            return Decision::Refuse(RefuseCode::Rejected);
        }
        slot.owner = session;
        slot.offer = Some(offer.clone());
        slot.answer = None;
        if let Some(w) = slot.writing.take() {
            // a newer session of the same device: the older writer is done
            drop(w);
            self.set_rest((*peer, *offer.id()), None);
        }
        slot.already = false;
        let name = received_name(offer.name(), offer.mime(), &self.host.fallback());
        let (approved, placed) = self.record_in(peer, offer, &name);
        if placed {
            // its `result` was lost: answered `ok` at its end, never placed twice
            slot.already = true;
            return Decision::Accept { from: offer.size() };
        }
        if !approved {
            let reason = if offer.size() > ASK_ABOVE {
                Some(WaitReason::Large)
            } else if self
                .today(peer)
                .saturating_add(offer.size() - self.kept(peer, offer))
                > DAILY
            {
                Some(WaitReason::Daily)
            } else {
                None
            };
            if let Some(reason) = reason {
                self.update(Direction::In, peer, offer.id(), |r| {
                    r.state = FileState::Asking;
                    r.reason = Some(
                        match reason {
                            WaitReason::Large => "large",
                            WaitReason::Daily => "daily",
                        }
                        .to_owned(),
                    );
                });
                return Decision::Wait(reason);
            }
        }
        self.start(&mut slot, peer, offer)
    }

    /// Finds or makes the record of an incoming file: whether its user said yes before, and
    /// whether the same file is already in place.
    fn record_in(&self, peer: &[u8; 32], offer: &Offer, name: &str) -> (bool, bool) {
        let (p, i) = (hex(peer), hex(offer.id()));
        let sha = hex(offer.sha256());
        let ended = {
            let mut records = lock(&self.records);
            let found = records
                .list
                .iter_mut()
                .rev()
                .find(|r| r.direction == Direction::In && r.peer == p && r.id == i);
            match found {
                Some(r) => {
                    let same = r.sha == sha && r.size == offer.size();
                    match r.state {
                        FileState::Done if same && r.path.as_ref().is_some_and(|x| x.is_file()) => {
                            return (true, true);
                        }
                        // the same file again: its card goes on (a later yes counts)
                        FileState::Asking
                        | FileState::Receiving
                        | FileState::Paused
                        | FileState::Withdrawn
                            if same =>
                        {
                            return (r.approved, false);
                        }
                        // its part expired: the same card starts again from the beginning
                        FileState::Failed if same && r.reason.as_deref() == Some("expired") => {
                            r.state = FileState::Asking;
                            r.reason = None;
                            r.done = 0;
                            return (r.approved, false);
                        }
                        // the same id with other content: the old card ends quietly
                        st if !st.finished() => {
                            r.state = FileState::Withdrawn;
                            let token = r.token.clone();
                            self.save_records(&records);
                            Some(token)
                        }
                        _ => None,
                    }
                }
                None => None,
            }
        };
        if let Some(token) = ended {
            self.host.changed(&token, false);
        }
        let Some(token) = random_hex() else {
            return (false, false);
        };
        self.push_record(Record {
            token,
            peer: p,
            id: i,
            direction: Direction::In,
            name: name.to_owned(),
            size: offer.size(),
            mime: offer.mime().to_owned(),
            sha,
            risk_plain: false,
            state: FileState::Asking,
            reason: None,
            done: 0,
            at: self.host.now_ms(),
            approved: false,
            path: None,
            mtime: None,
        });
        (false, false)
    }

    /// Bytes still to come for every open part but this one.
    fn others_remaining(&self, key: &Key) -> u64 {
        lock(&self.rest)
            .iter()
            .filter(|(k, _)| *k != key)
            .map(|(_, n)| *n)
            .sum()
    }

    fn set_rest(&self, key: Key, rest: Option<u64>) {
        let mut map = lock(&self.rest);
        match rest {
            Some(n) => {
                map.insert(key, n);
            }
            None => {
                map.remove(&key);
            }
        }
    }

    /// The target folder and its parts folder are plain folders (never a link into elsewhere).
    fn plain_dirs(&self) -> bool {
        let plain = |p: &Path| {
            fs::symlink_metadata(p).is_ok_and(|m| m.is_dir() && !m.file_type().is_symlink())
        };
        plain(&self.folder()) && plain(&self.parts_dir())
    }

    /// Bytes in the target folder and its parts (the phone's cap).
    fn used(&self) -> u64 {
        let size_of = |dir: &Path| -> u64 {
            fs::read_dir(dir)
                .map(|es| {
                    es.flatten()
                        .filter_map(|e| e.metadata().ok())
                        .filter(|m| m.is_file())
                        .map(|m| m.len())
                        .sum()
                })
                .unwrap_or(0)
        };
        size_of(&self.folder()) + size_of(&self.parts_dir())
    }

    /// Bytes of a part that a new offer of the same file would resume from (already counted).
    fn kept(&self, peer: &[u8; 32], offer: &Offer) -> u64 {
        let (part, meta) = self.part_paths(peer, offer.id());
        let now = self.host.now_ms();
        let fits = fs::read(&meta)
            .ok()
            .and_then(|b| serde_json::from_slice::<PartMeta>(&b).ok())
            .is_some_and(|m| {
                m.size == offer.size()
                    && m.sha == hex(offer.sha256())
                    && now.saturating_sub(m.started) < KEEP_PART_MS
            });
        let len = fs::metadata(part).map_or(0, |m| m.len());
        if fits && len <= offer.size() {
            len
        } else {
            0
        }
    }

    /// Opens (or resumes) the part and accepts – or refuses when there is no room.
    fn start(&self, slot: &mut InSlot, peer: &[u8; 32], offer: &Offer) -> Decision {
        let id = offer.id();
        let full = |s: &Self, slot: &mut InSlot| {
            // refused: nothing stands for this file any more (the sweep may take an old part)
            slot.offer = None;
            s.set_rest((*peer, *id), None);
            s.update(Direction::In, peer, id, |r| {
                r.state = FileState::Full;
                r.reason = None;
            });
            Decision::Refuse(RefuseCode::Full)
        };
        if fs::create_dir_all(self.parts_dir()).is_err() || !self.plain_dirs() {
            return full(self, slot);
        }
        let (part, meta_path) = self.part_paths(peer, id);
        let now = self.host.now_ms();
        let meta = fs::read(&meta_path)
            .ok()
            .and_then(|b| serde_json::from_slice::<PartMeta>(&b).ok());
        let wanted = PartMeta {
            size: offer.size(),
            sha: hex(offer.sha256()),
            started: meta.as_ref().map_or(now, |m| m.started),
        };
        let kept = fs::metadata(&part).map(|m| m.len()).ok();
        let resumable = meta.as_ref().is_some_and(|m| {
            m.size == wanted.size
                && m.sha == wanted.sha
                && now.saturating_sub(m.started) < KEEP_PART_MS
        }) && kept.is_some_and(|k| k <= offer.size());
        let from = if resumable { kept.unwrap_or(0) } else { 0 };
        // room for the rest of this file and of every other open part, above the floor
        let need = offer.size() - from;
        let others = self.others_remaining(&(*peer, *id));
        let free = self.host.free(&self.folder());
        let room = free
            .is_some_and(|f| f.saturating_sub(need).saturating_sub(others) >= self.limits.floor);
        let capped = self
            .limits
            .cap
            .is_some_and(|cap| self.used().saturating_add(need).saturating_add(others) > cap);
        if !room || capped {
            return full(self, slot);
        }
        let writing = if resumable {
            Self::rehash(&part, from)
        } else {
            let _ = fs::remove_file(&part);
            let fresh = PartMeta {
                started: now,
                ..wanted
            };
            write_json(&meta_path, &fresh).ok().and_then(|()| {
                OpenOptions::new()
                    .write(true)
                    .create(true)
                    .truncate(true)
                    .open(&part)
                    .ok()
                    .map(|file| Writing {
                        file,
                        hasher: Sha256::new(),
                        written: 0,
                    })
            })
        };
        let Some(writing) = writing else {
            return full(self, slot);
        };
        let from = writing.written;
        slot.writing = Some(writing);
        self.set_rest((*peer, *id), Some(offer.size() - from));
        self.update(Direction::In, peer, id, |r| {
            r.state = FileState::Receiving;
            r.reason = None;
            r.done = from;
        });
        Decision::Accept { from }
    }

    /// Hashes the kept bytes of a part again and opens it for appending.
    fn rehash(part: &Path, len: u64) -> Option<Writing> {
        let mut file = OpenOptions::new().read(true).write(true).open(part).ok()?;
        let mut hasher = Sha256::new();
        let mut buf = vec![0u8; 1 << 20];
        let mut left = len;
        while left > 0 {
            let want = usize::try_from(left.min(buf.len() as u64)).ok()?;
            let n = file.read(&mut buf[..want]).ok()?;
            if n == 0 {
                return None;
            }
            hasher.update(&buf[..n]);
            left -= n as u64;
        }
        file.seek(SeekFrom::Start(len)).ok()?;
        file.set_len(len).ok()?;
        Some(Writing {
            file,
            hasher,
            written: len,
        })
    }

    /// The user's answer (_Annehmen_ / no) to a file that asks. `false`: nothing asks under this
    /// token. With the session gone, a yes is kept for the next offer of the same file.
    pub fn answer(&self, token: &str, yes: bool) -> bool {
        let found = {
            let records = lock(&self.records);
            records
                .list
                .iter()
                .find(|r| {
                    r.token == token
                        && r.direction == Direction::In
                        && matches!(
                            r.state,
                            FileState::Asking | FileState::Paused | FileState::Withdrawn
                        )
                })
                .and_then(|r| Some((unhex::<32>(&r.peer)?, unhex::<16>(&r.id)?, r.state)))
        };
        let Some((peer, id, state)) = found else {
            return false;
        };
        if state == FileState::Asking {
            let slot = lock(&self.incoming).get(&(peer, id)).cloned();
            if let Some(slot) = slot {
                lock(&slot).answer = Some(yes);
            }
        }
        self.update(Direction::In, &peer, &id, |r| {
            r.approved = yes;
            if !yes {
                r.state = FileState::Declined;
                r.reason = None;
            }
        });
        true
    }

    /// The user's later answer to a waiting offer, once.
    pub fn decided(&self, peer: &[u8; 32], session: Session, id: &[u8; 16]) -> Option<Decision> {
        let slot = lock(&self.incoming).get(&(*peer, *id)).cloned()?;
        let mut slot = lock(&slot);
        if session < slot.owner {
            return None;
        }
        slot.owner = session;
        let yes = slot.answer.take()?;
        if !yes {
            slot.offer = None;
            return Some(Decision::Refuse(RefuseCode::Declined));
        }
        let offer = slot.offer.clone()?;
        Some(self.start(&mut slot, peer, &offer))
    }

    /// Bytes of an accepted file, in order.
    pub fn write(
        &self,
        peer: &[u8; 32],
        session: Session,
        id: &[u8; 16],
        offset: u64,
        bytes: &[u8],
    ) -> Result<(), ResultCode> {
        let slot = lock(&self.incoming)
            .get(&(*peer, *id))
            .cloned()
            .ok_or(ResultCode::Failed)?;
        let mut slot = lock(&slot);
        if session != slot.owner {
            return Err(ResultCode::Failed);
        }
        let size = slot.offer.as_ref().map_or(0, Offer::size);
        let w = slot.writing.as_mut().ok_or(ResultCode::Failed)?;
        if offset != w.written || w.written + bytes.len() as u64 > size {
            return Err(ResultCode::Failed);
        }
        if let Err(e) = w.file.write_all(bytes) {
            let code = if disk_full(&e) {
                ResultCode::Full
            } else {
                ResultCode::Failed
            };
            slot.writing = None;
            slot.offer = None;
            self.set_rest((*peer, *id), None);
            self.drop_part(peer, id);
            self.save_count();
            self.update(Direction::In, peer, id, |r| {
                r.state = if code == ResultCode::Full {
                    FileState::Full
                } else {
                    FileState::Failed
                };
            });
            return Err(code);
        }
        w.hasher.update(bytes);
        w.written += bytes.len() as u64;
        let done = w.written;
        self.set_rest((*peer, *id), Some(size - done));
        drop(slot);
        self.count(peer, bytes.len() as u64);
        self.progress(Direction::In, peer, id, done);
        Ok(())
    }

    fn drop_part(&self, peer: &[u8; 32], id: &[u8; 16]) {
        let (part, meta) = self.part_paths(peer, id);
        let _ = fs::remove_file(part);
        let _ = fs::remove_file(meta);
    }

    /// Every byte is out: check length and hash, put the file in place.
    pub fn finish(&self, peer: &[u8; 32], session: Session, id: &[u8; 16]) -> ResultCode {
        let Some(slot) = lock(&self.incoming).get(&(*peer, *id)).cloned() else {
            return ResultCode::Failed;
        };
        let mut slot = lock(&slot);
        if session != slot.owner {
            return ResultCode::Failed;
        }
        if std::mem::take(&mut slot.already) {
            slot.offer = None;
            return ResultCode::Ok;
        }
        let (Some(w), Some(offer)) = (slot.writing.take(), slot.offer.take()) else {
            return ResultCode::Failed;
        };
        self.set_rest((*peer, *id), None);
        self.save_count();
        let Writing {
            file,
            hasher,
            written,
        } = w;
        let synced = file.sync_all().is_ok();
        drop(file);
        let matches = written == offer.size() && hasher.finalize().as_slice() == offer.sha256();
        if !matches || !synced {
            self.drop_part(peer, id);
            let state = if matches {
                FileState::Failed
            } else {
                FileState::Mismatch
            };
            self.update(Direction::In, peer, id, |r| r.state = state);
            return if matches {
                ResultCode::Failed
            } else {
                ResultCode::Mismatch
            };
        }
        let wanted = self
            .view_of(Direction::In, peer, id)
            .map_or_else(|| name::clean(offer.name()), |v| v.name);
        let (part, meta) = self.part_paths(peer, id);
        let folder = self.folder();
        let Some((final_name, path)) = Self::place(&part, &folder, &wanted) else {
            // the sender hears `failed` and drops it: so does this side
            self.drop_part(peer, id);
            self.update(Direction::In, peer, id, |r| r.state = FileState::Failed);
            return ResultCode::Failed;
        };
        let _ = fs::remove_file(meta);
        // the origin mark first; without it the file is never opened by Nemo
        let plain = self.host.mark(&path) && name::risk(&final_name) == Risk::Plain;
        drop(slot);
        self.update(Direction::In, peer, id, |r| {
            r.name = final_name;
            r.path = Some(path);
            r.risk_plain = plain;
            r.done = written;
            r.state = FileState::Done;
            r.reason = None;
        });
        ResultCode::Ok
    }

    fn view_of(&self, dir: Direction, peer: &[u8; 32], id: &[u8; 16]) -> Option<FileView> {
        let (p, i) = (hex(peer), hex(id));
        lock(&self.records)
            .list
            .iter()
            .rev()
            .find(|r| r.direction == dir && r.peer == p && r.id == i)
            .map(Record::view)
    }

    /// Puts the part under the first free name, never over an existing file: a hard link is
    /// created new (then the part goes); where links are not supported (FAT, exFAT) a placeholder
    /// is created new and the part renamed over it.
    fn place(part: &Path, folder: &Path, wanted: &str) -> Option<(String, PathBuf)> {
        for candidate in name::candidates(wanted) {
            let path = folder.join(&candidate);
            match fs::hard_link(part, &path) {
                Ok(()) => {
                    let _ = fs::remove_file(part);
                    return Some((candidate, path));
                }
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(_) => {}
            }
            match OpenOptions::new().write(true).create_new(true).open(&path) {
                Ok(placeholder) => {
                    drop(placeholder);
                    return match fs::rename(part, &path) {
                        Ok(()) => Some((candidate, path)),
                        Err(_) => {
                            let _ = fs::remove_file(&path);
                            None
                        }
                    };
                }
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(_) => return None,
            }
        }
        None
    }

    /// An incoming transfer or a waiting offer ended before `finish`.
    pub fn stopped(&self, peer: &[u8; 32], session: Session, id: &[u8; 16], how: Stopped) {
        let Some(slot) = lock(&self.incoming).get(&(*peer, *id)).cloned() else {
            return;
        };
        let mut slot = lock(&slot);
        if session < slot.owner {
            // a replaced session: the newer one owns this file now
            return;
        }
        let had = slot.writing.take();
        slot.answer = None;
        slot.offer = None;
        slot.already = false;
        drop(slot);
        self.set_rest((*peer, *id), None);
        self.save_count();
        match how {
            Stopped::Lost => {
                let done = had.as_ref().map(|w| w.written);
                if let Some(w) = had {
                    let _ = w.file.sync_all();
                }
                self.update(Direction::In, peer, id, |r| {
                    if r.state == FileState::Receiving {
                        r.state = FileState::Paused;
                    } else if r.state == FileState::Asking {
                        r.state = FileState::Withdrawn;
                    }
                    if let Some(d) = done {
                        r.done = d;
                    }
                });
            }
            Stopped::Cancelled => {
                drop(had);
                self.drop_part(peer, id);
                self.update(Direction::In, peer, id, |r| {
                    if !r.state.finished() {
                        r.state = FileState::Cancelled;
                        r.reason = None;
                    }
                });
            }
            Stopped::Withdrawn => {
                self.update(Direction::In, peer, id, |r| {
                    if r.state == FileState::Asking {
                        r.state = FileState::Withdrawn;
                        r.reason = None;
                    }
                });
            }
        }
    }

    // ---- sending ----

    /// Queues a file for a device (a path that only Rust knows), shown as `name` (cleaned; else
    /// the file's own name). Hashes it once (a long call: off the main thread). Returns its token.
    pub fn queue(
        &self,
        to: &[u8; 32],
        path: &Path,
        name: Option<&str>,
    ) -> Result<String, QueueError> {
        let meta = fs::metadata(path).map_err(|_| QueueError::Unreadable)?;
        if !meta.is_file() {
            return Err(QueueError::Unreadable);
        }
        let size = meta.len();
        if size > MAX_FILE {
            return Err(QueueError::TooLarge);
        }
        if let Some(cap) = self.limits.cap {
            let pending: u64 = lock(&self.records)
                .list
                .iter()
                .filter(|r| r.direction == Direction::Out && !r.state.finished())
                .map(|r| r.size)
                .sum();
            if pending.saturating_add(size) > cap {
                return Err(QueueError::TooLarge);
            }
        }
        let mtime = mtime_ms(&meta);
        let mut file = File::open(path).map_err(|_| QueueError::Unreadable)?;
        let mut hasher = Sha256::new();
        let mut buf = vec![0u8; 1 << 20];
        let mut total = 0u64;
        loop {
            let n = file.read(&mut buf).map_err(|_| QueueError::Unreadable)?;
            if n == 0 {
                break;
            }
            hasher.update(&buf[..n]);
            total += n as u64;
        }
        if total != size {
            return Err(QueueError::Unreadable);
        }
        let raw = match name {
            Some(n) => n.to_owned(),
            None => path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default(),
        };
        let name = name::clean(&raw);
        let token = random_hex().ok_or(QueueError::Storage)?;
        let id = random_hex().ok_or(QueueError::Storage)?;
        self.push_record(Record {
            token: token.clone(),
            peer: hex(to),
            id,
            direction: Direction::Out,
            mime: mime_of(&name).to_owned(),
            risk_plain: name::risk(&name) == Risk::Plain,
            name,
            size,
            sha: hex(&hasher.finalize()),
            state: FileState::Queued,
            reason: None,
            done: 0,
            at: self.host.now_ms(),
            approved: false,
            path: Some(path.to_owned()),
            mtime,
        });
        Ok(token)
    }

    /// Takes a file out of the queue (the PC cancels it at the device if it was offered).
    pub fn withdraw(&self, token: &str) -> bool {
        let mut records = lock(&self.records);
        let Some(r) = records
            .list
            .iter_mut()
            .find(|r| r.token == token && r.direction == Direction::Out && !r.state.finished())
        else {
            return false;
        };
        r.state = FileState::Cancelled;
        let token = r.token.clone();
        self.save_records(&records);
        drop(records);
        self.host.changed(&token, false);
        true
    }

    /// Every file queued for this device leaves the queue (paused, switched off, unpaired).
    pub fn withdraw_for(&self, to: &[u8; 32]) {
        let p = hex(to);
        let tokens: Vec<String> = lock(&self.records)
            .list
            .iter()
            .filter(|r| r.direction == Direction::Out && r.peer == p && !r.state.finished())
            .map(|r| r.token.clone())
            .collect();
        for t in tokens {
            self.withdraw(&t);
        }
    }

    /// A device is no longer paired: what it queued here goes, and its open incoming cards end
    /// quietly: their parts go now and no yes given before carries over to a new pairing. Its
    /// exchange session is closed by the unpairing itself (the hub), so no part is being written.
    pub fn peer_gone(&self, peer: &[u8; 32]) {
        self.withdraw_for(peer);
        let p = hex(peer);
        {
            let mut records = lock(&self.records);
            for r in records
                .list
                .iter_mut()
                .filter(|r| r.direction == Direction::In && r.peer == p)
            {
                r.approved = false;
            }
            self.save_records(&records);
        }
        let ids: Vec<[u8; 16]> = lock(&self.records)
            .list
            .iter()
            .filter(|r| r.direction == Direction::In && r.peer == p && !r.state.finished())
            .filter_map(|r| unhex::<16>(&r.id))
            .collect();
        for id in ids {
            // a yes given before does not carry over to a new pairing, and its part goes
            self.drop_part(peer, &id);
            self.update(Direction::In, peer, &id, |r| {
                r.state = FileState::Withdrawn;
                r.reason = None;
            });
        }
    }

    /// The oldest file queued for this device that is not in `skip`.
    pub fn next_offer(&self, to: &[u8; 32], _session: Session, skip: &[[u8; 16]]) -> Option<Offer> {
        let p = hex(to);
        let records = lock(&self.records);
        records
            .list
            .iter()
            .filter(|r| r.direction == Direction::Out && r.peer == p && !r.state.finished())
            .find_map(|r| {
                let id = unhex::<16>(&r.id)?;
                if skip.contains(&id) {
                    return None;
                }
                let sha = unhex::<32>(&r.sha)?;
                let name = if r.name.is_empty() {
                    name::FALLBACK.to_owned()
                } else {
                    r.name.clone()
                };
                Offer::new(id, r.size, sha, name, r.mime.clone()).ok()
            })
    }

    /// Whether this file is still queued.
    pub fn queued(&self, to: &[u8; 32], id: &[u8; 16]) -> bool {
        let (p, i) = (hex(to), hex(id));
        lock(&self.records).list.iter().any(|r| {
            r.direction == Direction::Out && r.peer == p && r.id == i && !r.state.finished()
        })
    }

    /// Bytes of a queued file from `offset`; `Ok(0)` only at its end. A changed file is an error.
    pub fn read(
        &self,
        to: &[u8; 32],
        session: Session,
        id: &[u8; 16],
        offset: u64,
        buf: &mut [u8],
    ) -> Result<usize, ()> {
        let (path, size, sha, mtime) = {
            let (p, i) = (hex(to), hex(id));
            let records = lock(&self.records);
            let r = records
                .list
                .iter()
                .find(|r| {
                    r.direction == Direction::Out && r.peer == p && r.id == i && !r.state.finished()
                })
                .ok_or(())?;
            (r.path.clone().ok_or(())?, r.size, r.sha.clone(), r.mtime)
        };
        let slot = self.out_slot(to, id);
        let mut slot = lock(&slot);
        if session < slot.owner {
            return Err(());
        }
        if session != slot.owner || slot.reading.as_ref().map_or(true, |r| r.next != offset) {
            slot.owner = session;
            let meta = fs::metadata(&path).ok();
            let same = meta
                .as_ref()
                .is_some_and(|m| m.len() == size && mtime_ms(m) == mtime);
            if !same || offset > size {
                drop(slot);
                self.changed_out(to, id);
                return Err(());
            }
            let mut file = File::open(&path).map_err(|_| ())?;
            file.seek(SeekFrom::Start(offset)).map_err(|_| ())?;
            slot.reading = Some(Reading {
                file,
                hasher: (offset == 0).then(Sha256::new),
                next: offset,
            });
            drop(slot);
            self.update(Direction::Out, to, id, |r| {
                r.state = FileState::Sending;
                r.reason = None;
            });
            return self.read(to, session, id, offset, buf);
        }
        let r = slot.reading.as_mut().ok_or(())?;
        let want = usize::try_from((size - r.next).min(buf.len() as u64)).map_err(|_| ())?;
        let n = r.file.read(&mut buf[..want]).map_err(|_| ())?;
        if n == 0 && r.next < size {
            return Err(());
        }
        if let Some(h) = r.hasher.as_mut() {
            h.update(&buf[..n]);
        }
        r.next += n as u64;
        let next = r.next;
        if next == size && n > 0 {
            if let Some(h) = r.hasher.take() {
                if hex(&h.finalize()) != sha {
                    slot.reading = None;
                    drop(slot);
                    self.changed_out(to, id);
                    return Err(());
                }
            }
        }
        drop(slot);
        self.progress(Direction::Out, to, id, next);
        Ok(n)
    }

    /// A queued file changed or went away after it was queued: it leaves the queue („Fehlgeschlagen“).
    fn changed_out(&self, to: &[u8; 32], id: &[u8; 16]) {
        self.update(Direction::Out, to, id, |r| {
            r.state = FileState::Failed;
            r.reason = Some("changed".to_owned());
        });
    }

    /// How an outgoing file ended (or that it waits for the device's user).
    pub fn sent(&self, to: &[u8; 32], session: Session, id: &[u8; 16], outcome: SendOutcome) {
        let slot = lock(&self.outgoing).get(&(*to, *id)).cloned();
        if let Some(slot) = slot {
            let mut slot = lock(&slot);
            if session < slot.owner {
                return;
            }
            slot.owner = session;
            slot.reading = None;
        }
        use SendOutcome as S;
        self.update(Direction::Out, to, id, |r| {
            // withdrawn here, or changed on disk: that stays
            if r.state.finished() {
                return;
            }
            let (state, reason) = match outcome {
                S::Waiting(_) => (FileState::Waiting, None),
                S::Refused(code) => (FileState::Refused, Some(refuse_name(code).to_owned())),
                S::Done(ResultCode::Ok) => (FileState::Done, None),
                S::Done(ResultCode::Mismatch) => (FileState::Mismatch, None),
                S::Done(ResultCode::Full) => (FileState::Full, None),
                S::Done(ResultCode::Failed) => (FileState::Failed, None),
                S::Cancelled => (FileState::Cancelled, None),
                S::Interrupted => (FileState::Queued, None),
            };
            if state == FileState::Done {
                r.done = r.size;
            }
            r.state = state;
            r.reason = reason;
        });
        if !matches!(outcome, S::Waiting(_) | S::Interrupted) {
            lock(&self.outgoing).remove(&(*to, *id));
        }
    }
}

fn mtime_ms(meta: &fs::Metadata) -> Option<u64> {
    let t = meta.modified().ok()?;
    let d = t.duration_since(std::time::UNIX_EPOCH).ok()?;
    u64::try_from(d.as_millis()).ok()
}

pub fn refuse_name(code: RefuseCode) -> &'static str {
    match code {
        RefuseCode::TooLarge => "too-large",
        RefuseCode::Full => "full",
        RefuseCode::Declined => "declined",
        RefuseCode::NotGranted => "not-granted",
        RefuseCode::Rejected => "rejected",
    }
}

/// The hub's boundary (PC): the store with the device's key.
#[cfg(not(any(target_os = "android", target_os = "ios")))]
impl super::files::ExchangeFiles for DiskFiles {
    fn offered(&self, from: &crate::noise::PublicKey, session: Session, offer: &Offer) -> Decision {
        DiskFiles::offered(self, from.as_bytes(), session, offer)
    }
    fn decided(
        &self,
        from: &crate::noise::PublicKey,
        session: Session,
        id: &[u8; 16],
    ) -> Option<Decision> {
        DiskFiles::decided(self, from.as_bytes(), session, id)
    }
    fn write(
        &self,
        from: &crate::noise::PublicKey,
        session: Session,
        id: &[u8; 16],
        offset: u64,
        bytes: &[u8],
    ) -> Result<(), ResultCode> {
        DiskFiles::write(self, from.as_bytes(), session, id, offset, bytes)
    }
    fn finish(
        &self,
        from: &crate::noise::PublicKey,
        session: Session,
        id: &[u8; 16],
    ) -> ResultCode {
        DiskFiles::finish(self, from.as_bytes(), session, id)
    }
    fn stopped(
        &self,
        from: &crate::noise::PublicKey,
        session: Session,
        id: &[u8; 16],
        how: Stopped,
    ) {
        DiskFiles::stopped(self, from.as_bytes(), session, id, how);
    }
    fn next_offer(
        &self,
        to: &crate::noise::PublicKey,
        session: Session,
        skip: &[[u8; 16]],
    ) -> Option<Offer> {
        DiskFiles::next_offer(self, to.as_bytes(), session, skip)
    }
    fn queued(&self, to: &crate::noise::PublicKey, _session: Session, id: &[u8; 16]) -> bool {
        DiskFiles::queued(self, to.as_bytes(), id)
    }
    fn read(
        &self,
        to: &crate::noise::PublicKey,
        session: Session,
        id: &[u8; 16],
        offset: u64,
        buf: &mut [u8],
    ) -> Result<usize, ()> {
        DiskFiles::read(self, to.as_bytes(), session, id, offset, buf)
    }
    fn sent(
        &self,
        to: &crate::noise::PublicKey,
        session: Session,
        id: &[u8; 16],
        outcome: SendOutcome,
    ) {
        DiskFiles::sent(self, to.as_bytes(), session, id, outcome);
    }
}
