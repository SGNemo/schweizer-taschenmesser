//! Device exchange: the shell's side of the file store (package 2b-2; the store itself is
//! `lan_sync::exchange::store`). Both sides: the platform host of the store (local day, free
//! space, the Windows origin mark, the localized fallback name, change notes), the PC's receive
//! folder (`Downloads/Nemo`, refused when it is a startup or system folder) and the phone's cached
//! files by token.
//!
//! Paths stay here and in the store: no command takes one and no event carries one; the web view
//! sees `FileView`s (token, cleaned name, size, type, risk, state, progress). Nothing is logged.

use lan_sync::exchange::store::{
    folder_refused, mark_file, Direction, DiskFiles, FileState, Host, QueueError,
};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Told when a file changed: its token and whether only its progress moved.
pub type Notify = Box<dyn Fn(&str, bool) + Send + Sync>;

/// Where the UI language is read live (the PC: the language the page last told the shell).
pub type LangSource = Box<dyn Fn() -> String + Send + Sync>;

/// The store's host on this device.
pub struct ShellHost {
    lang: Mutex<String>,
    /// Read at every nameless file, so a language switch counts at once (package 2c).
    live_lang: Option<LangSource>,
    notify: Mutex<Option<Notify>>,
}

impl ShellHost {
    #[cfg_attr(desktop, allow(dead_code))]
    pub fn new(lang: &str) -> ShellHost {
        ShellHost {
            lang: Mutex::new(lang.to_owned()),
            live_lang: None,
            notify: Mutex::new(None),
        }
    }

    /// A host that reads the UI language whenever it names a nameless file (the PC).
    #[cfg_attr(mobile, allow(dead_code))]
    pub fn with_live_lang(source: LangSource) -> ShellHost {
        ShellHost {
            lang: Mutex::new(String::new()),
            live_lang: Some(source),
            notify: Mutex::new(None),
        }
    }

    /// The UI language (`de`, `en`): the word a nameless file gets (the phone passes it at `open`).
    #[cfg_attr(desktop, allow(dead_code))]
    pub fn set_lang(&self, lang: &str) {
        if let Ok(mut l) = self.lang.lock() {
            lang.clone_into(&mut l);
        }
    }

    /// Who hears about changes from now on (the PC's event, the phone's open session).
    pub fn set_notify(&self, notify: Option<Notify>) {
        if let Ok(mut n) = self.notify.lock() {
            *n = notify;
        }
    }
}

impl Host for ShellHost {
    fn now_ms(&self) -> u64 {
        crate::exchange_store::unix_ms()
    }

    fn today(&self) -> String {
        local_day()
    }

    fn free(&self, dir: &Path) -> Option<u64> {
        free_bytes(dir)
    }

    fn mark(&self, path: &Path) -> bool {
        mark_file(path)
    }

    fn fallback(&self) -> String {
        let lang = match &self.live_lang {
            Some(source) => source(),
            None => self.lang.lock().map(|l| l.clone()).unwrap_or_default(),
        };
        fallback_name(&lang).to_owned()
    }

    fn changed(&self, token: &str, progress: bool) {
        if let Ok(n) = self.notify.lock() {
            if let Some(n) = n.as_ref() {
                n(token, progress);
            }
        }
    }
}

/// The local calendar day: the daily count of received bytes starts again at local midnight.
pub fn local_day() -> String {
    chrono::Local::now().format("%Y-%m-%d").to_string()
}

/// The name a received file gets when its own says nothing (only German and English are live).
/// Kept here, not in `texts`: that module is desktop-only, this one also builds for Android.
/// Read at every such file, so a language switch counts at once.
pub fn fallback_name(lang: &str) -> &'static str {
    if lang.starts_with("de") {
        "Datei"
    } else {
        "File"
    }
}

/// Free bytes for this user on the volume of `dir` (or of its nearest existing parent).
pub fn free_bytes(dir: &Path) -> Option<u64> {
    let mut at = dir;
    while !at.exists() {
        at = at.parent()?;
    }
    os_free(at)
}

#[cfg(unix)]
fn os_free(dir: &Path) -> Option<u64> {
    use std::os::unix::ffi::OsStrExt as _;
    let c = std::ffi::CString::new(dir.as_os_str().as_bytes()).ok()?;
    // SAFETY: `c` is a NUL-terminated path that outlives the call; `st` is a plain C struct that
    // statvfs fills completely before it is read (only on success).
    let mut st: libc::statvfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statvfs(c.as_ptr(), &mut st) } != 0 {
        return None;
    }
    #[allow(clippy::unnecessary_cast)] // the field types differ between targets
    Some((st.f_bavail as u64).saturating_mul(st.f_frsize as u64))
}

#[cfg(windows)]
fn os_free(dir: &Path) -> Option<u64> {
    use std::os::windows::ffi::OsStrExt as _;
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let wide: Vec<u16> = dir.as_os_str().encode_wide().chain(Some(0)).collect();
    let mut free = 0u64;
    // SAFETY: `wide` is NUL-terminated and outlives the call; `free` is a valid out pointer.
    unsafe { GetDiskFreeSpaceExW(PCWSTR(wide.as_ptr()), Some(&mut free), None, None) }.ok()?;
    Some(free)
}

#[cfg(not(any(unix, windows)))]
fn os_free(_dir: &Path) -> Option<u64> {
    None
}

/// Folders received files never go to on this PC: the Startup folders, Windows, Program Files and
/// the app's own data (the name check in `folder_refused` covers the rest).
#[cfg_attr(mobile, allow(dead_code))]
pub fn forbidden_folders(app_data: Option<PathBuf>, roaming: Option<PathBuf>) -> Vec<PathBuf> {
    let mut list: Vec<PathBuf> = app_data.into_iter().collect();
    if let Some(r) = roaming {
        list.push(r.join("Microsoft").join("Windows").join("Start Menu"));
    }
    for var in [
        "ProgramData",
        "WINDIR",
        "SystemRoot",
        "ProgramFiles",
        "ProgramFiles(x86)",
    ] {
        if let Some(v) = std::env::var_os(var).filter(|v| !v.is_empty()) {
            let p = PathBuf::from(v);
            if var == "ProgramData" {
                list.push(p.join("Microsoft").join("Windows").join("Start Menu"));
            } else {
                list.push(p);
            }
        }
    }
    list
}

/// The PC's receive folder: `Downloads/Nemo` (created on the first file), or `None` when that is
/// refused – then the PC offers no files.
#[cfg_attr(mobile, allow(dead_code))]
pub fn default_folder(downloads: Option<PathBuf>, forbidden: &[PathBuf]) -> Option<PathBuf> {
    let dir = downloads?.join("Nemo");
    (!folder_refused(&dir, forbidden)).then_some(dir)
}

/// Where the phone keeps copies of files to send (package 2c's picker, package 3's share target
/// write them): `<cache>/exchange-out/<token>`, the shown name in `<token>.name`.
#[cfg_attr(desktop, allow(dead_code))]
pub const CACHE_OUT: &str = "exchange-out";

/// Whether `token` has the shape of every token here: 32 lowercase hex digits, nothing else.
pub fn is_token(token: &str) -> bool {
    token.len() == 32
        && token
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// The cached file of a token (32 lowercase hex digits, nothing else) and its shown name.
#[cfg_attr(desktop, allow(dead_code))]
pub fn cached(cache: &Path, token: &str) -> Option<(PathBuf, Option<String>)> {
    if !is_token(token) {
        return None;
    }
    let dir = cache.join(CACHE_OUT);
    let file = dir.join(token);
    if !std::fs::symlink_metadata(&file).is_ok_and(|m| m.is_file()) {
        return None;
    }
    let name = std::fs::read(dir.join(format!("{token}.name")))
        .ok()
        .filter(|b| b.len() <= 255)
        .and_then(|b| String::from_utf8(b).ok());
    Some((file, name))
}

// ---- package 2c: what the commands by token share (PC and phone) ----

/// Previews of received images: `<app cache>/exchange-thumbs/<token>.jpg`.
pub const THUMBS: &str = "exchange-thumbs";

/// The phone's last shared copy (Kotlin, `cacheDir/exchange-share/`; on Android Tauri's app cache
/// is `cacheDir` itself).
#[cfg_attr(desktop, allow(dead_code))]
pub const SHARE_COPY: &str = "exchange-share";

/// One preview is decoded at a time: a decode may take a few hundred MB on a large photo.
pub(crate) static DECODING: Mutex<()> = Mutex::new(());

/// Moves with every wipe (under `DECODING`): a preview whose decode began before a wipe is
/// not written after it.
pub(crate) static WIPES: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// How many wipes ran so far (read before taking the store for a preview).
pub(crate) fn wipes() -> u64 {
    WIPES.load(std::sync::atomic::Ordering::SeqCst)
}

/// Marks a wipe of the exchange's data (the caller holds `DECODING`).
pub(crate) fn wiped() {
    WIPES.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
}

/// A command's short error for the page.
pub fn queue_error(e: QueueError) -> &'static str {
    match e {
        QueueError::TooLarge => "too-large",
        QueueError::Unreadable => "gone",
        QueueError::Storage => "storage",
    }
}

/// The other device's key of a file (hex in its view).
pub fn peer_of(hex: &str) -> Option<[u8; 32]> {
    if hex.len() != 64 {
        return None;
    }
    let mut out = [0u8; 32];
    for (i, b) in out.iter_mut().enumerate() {
        *b = u8::from_str_radix(hex.get(i * 2..i * 2 + 2)?, 16).ok()?;
    }
    Some(out)
}

/// The path of a received file that may be opened on a click: in, done, `plain` by the store's
/// record **and** by the name it has on disk now, and still a plain file (not a link). Everything
/// else is never opened by Nemo (only shown in its folder).
pub fn openable(files: &DiskFiles, token: &str) -> Option<PathBuf> {
    let view = files.view(token)?;
    if view.direction != Direction::In || view.state != FileState::Done || view.risk != "plain" {
        return None;
    }
    let path = files.path_of(token)?;
    let name = path.file_name()?.to_string_lossy().into_owned();
    if lan_sync::exchange::name::risk(&name) != lan_sync::exchange::name::Risk::Plain {
        return None;
    }
    std::fs::symlink_metadata(&path)
        .ok()
        .filter(|m| m.is_file())
        .map(|_| path)
}

/// The path of a received file that is in its folder (for „Im Ordner zeigen“, _Teilen_,
/// _Speichern unter_): in, done, still a plain file.
pub fn received(files: &DiskFiles, token: &str) -> Option<PathBuf> {
    let view = files.view(token)?;
    if view.direction != Direction::In || view.state != FileState::Done {
        return None;
    }
    let path = files.path_of(token)?;
    std::fs::symlink_metadata(&path)
        .ok()
        .filter(|m| m.is_file())
        .map(|_| path)
}

/// The preview of a received image as JPEG bytes, made once and kept in `cache/exchange-thumbs`.
/// `None`: not an image that gets one (type, size, pixels; see `thumbs`). Blocking.
/// `since`: [`wipes`] read before the caller took `files` (a wipe after that keeps the preview
/// from being written).
pub fn thumbnail(files: &DiskFiles, cache: &Path, token: &str, since: u64) -> Option<Vec<u8>> {
    if !is_token(token) {
        return None;
    }
    let view = files.view(token)?;
    // a cheap pre-check by the offer's type or the name; the first bytes decide in `thumbs`
    if !thumbs::may_preview(&view.mime)
        && !thumbs::may_preview(lan_sync::exchange::store::mime_of(&view.name))
    {
        return None;
    }
    let dir = cache.join(THUMBS);
    let file = dir.join(format!("{token}.jpg"));
    if let Ok(bytes) = std::fs::read(&file) {
        return Some(bytes);
    }
    let _one = DECODING.lock().unwrap_or_else(|p| p.into_inner());
    if wipes() != since {
        return None;
    }
    // made by a request that waited before this one
    if let Ok(bytes) = std::fs::read(&file) {
        return Some(bytes);
    }
    let bytes = thumbs::from_file(&received(files, token)?)?;
    // the card went while it decoded: keep nothing
    files.view(token)?;
    let _ = std::fs::create_dir_all(&dir);
    // whole or not at all: a temporary file renamed into place
    let part = dir.join(format!("{token}.part"));
    if std::fs::write(&part, &bytes).is_ok() && std::fs::rename(&part, &file).is_err() {
        let _ = std::fs::remove_file(&part);
    }
    Some(bytes)
}

/// Removes finished cards (`DiskFiles::forget`; the received files stay in their folder) and what
/// the shell kept for them: the preview and, for a sent copy in `cache/exchange-out` (the phone's
/// picker and share target), that copy and its `.name`.
pub fn forget(files: &DiskFiles, cache: Option<&Path>, tokens: &[String]) {
    let tokens: Vec<String> = tokens.iter().filter(|t| is_token(t)).cloned().collect();
    let copies: Vec<(String, PathBuf)> = tokens
        .iter()
        .filter_map(|t| Some((t.clone(), files.path_of(t)?)))
        .collect();
    files.forget(&tokens);
    let Some(cache) = cache else {
        return;
    };
    let gone: Vec<String> = {
        let left: Vec<String> = files.views().into_iter().map(|v| v.token).collect();
        tokens.into_iter().filter(|t| !left.contains(t)).collect()
    };
    let out = cache.join(CACHE_OUT);
    for token in &gone {
        let _ = std::fs::remove_file(cache.join(THUMBS).join(format!("{token}.jpg")));
        // only a copy the shell made itself: `<cache>/exchange-out/<32 hex>`, never the user's file
        if let Some((_, path)) = copies.iter().find(|(t, _)| t == token) {
            let name = path.file_name().map(|n| n.to_string_lossy().into_owned());
            if path.parent() == Some(out.as_path()) && name.as_deref().is_some_and(is_token) {
                let still_used = files
                    .views()
                    .iter()
                    .any(|v| files.path_of(&v.token).as_deref() == Some(path.as_path()));
                if !still_used {
                    let _ = std::fs::remove_file(path);
                    let _ = std::fs::remove_file(
                        out.join(format!("{}.name", name.unwrap_or_default())),
                    );
                }
            }
        }
    }
}

/// „Nochmal senden“: a finished outgoing file goes into the queue again under a new token (the old
/// card goes). `Unreadable`: the file is no longer there.
pub fn resend(files: &DiskFiles, token: &str) -> Result<String, &'static str> {
    let view = files.view(token).ok_or("not-found")?;
    let finished = !matches!(
        view.state,
        FileState::Queued | FileState::Sending | FileState::Waiting
    );
    if view.direction != Direction::Out || !finished {
        return Err("not-found");
    }
    let path = files.path_of(token).ok_or("gone")?;
    let peer = peer_of(&view.peer).ok_or("not-found")?;
    let new = files
        .queue(&peer, &path, Some(&view.name))
        .map_err(queue_error)?;
    files.forget(&[token.to_owned()]);
    Ok(new)
}

/// The PC's chosen receive folder, device-local (`exchange/settings.json`, never synchronized).
#[derive(Default, Serialize, Deserialize)]
pub struct FolderSetting {
    #[serde(default)]
    pub folder: Option<PathBuf>,
}

/// A folder the user picked, checked: it exists, is no link or junction itself, is taken in its
/// canonical form (without Windows' `\\?\` prefix, so the list compares) and is not refused.
#[cfg_attr(mobile, allow(dead_code))]
pub fn checked_folder(chosen: &Path, forbidden: &[PathBuf]) -> Option<PathBuf> {
    let meta = std::fs::symlink_metadata(chosen).ok()?;
    if meta.file_type().is_symlink() || !meta.is_dir() {
        return None;
    }
    let canonical = plain_form(&std::fs::canonicalize(chosen).ok()?);
    if folder_refused(&canonical, forbidden) {
        return None;
    }
    Some(canonical)
}

/// A canonical Windows path without the `\\?\` (or `\\?\UNC\`) prefix; other paths as they are.
fn plain_form(p: &Path) -> PathBuf {
    let s = p.to_string_lossy();
    if let Some(rest) = s.strip_prefix(r"\\?\UNC\") {
        PathBuf::from(format!(r"\\{rest}"))
    } else if let Some(rest) = s.strip_prefix(r"\\?\") {
        PathBuf::from(rest)
    } else {
        p.to_path_buf()
    }
}

/// The stored folder, if it still exists and may take files; else `None` (the default applies).
#[cfg_attr(mobile, allow(dead_code))]
pub fn stored_folder(settings: &Path, forbidden: &[PathBuf]) -> Option<PathBuf> {
    let bytes = std::fs::read(settings).ok()?;
    let setting: FolderSetting = serde_json::from_slice(&bytes).ok()?;
    checked_folder(&setting.folder?, forbidden)
}

/// Stores the chosen folder (`None`: back to the default).
#[cfg_attr(mobile, allow(dead_code))]
pub fn store_folder(settings: &Path, folder: Option<&Path>) -> Result<(), &'static str> {
    if let Some(parent) = settings.parent() {
        std::fs::create_dir_all(parent).map_err(|_| "io")?;
    }
    let json = serde_json::to_vec(&FolderSetting {
        folder: folder.map(Path::to_path_buf),
    })
    .map_err(|_| "internal")?;
    std::fs::write(settings, json).map_err(|_| "io")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_nameless_file_gets_the_local_word() {
        assert_eq!(fallback_name("de"), "Datei");
        assert_eq!(fallback_name("de-CH"), "Datei");
        assert_eq!(fallback_name("en"), "File");
        assert_eq!(fallback_name(""), "File");
        let host = ShellHost::new("de");
        assert_eq!(host.fallback(), "Datei");
        host.set_lang("en");
        assert_eq!(host.fallback(), "File");
    }

    #[test]
    fn the_local_day_is_a_plain_date() {
        let d = local_day();
        assert_eq!(d.len(), 10);
        assert_eq!(&d[4..5], "-");
    }

    #[test]
    fn free_space_is_known_for_a_folder_that_does_not_exist_yet() {
        let dir = std::env::temp_dir().join("nemo-not-there-yet").join("Nemo");
        assert!(free_bytes(&dir).is_some_and(|f| f > 0));
    }

    #[test]
    fn the_default_folder_is_downloads_nemo_unless_refused() {
        let home = std::env::temp_dir().join("nemo-home");
        assert_eq!(
            default_folder(Some(home.join("Downloads")), &[]),
            Some(home.join("Downloads").join("Nemo"))
        );
        assert_eq!(default_folder(None, &[]), None);
        // a Downloads folder redirected into the Startup folder is refused
        let startup = home.join("Start Menu").join("Programs").join("Startup");
        assert_eq!(default_folder(Some(startup.clone()), &[]), None);
        // or into the app's own data
        let data = home.join("data");
        assert_eq!(default_folder(Some(data.clone()), &[data]), None);
        let roaming = home.join("AppData").join("Roaming");
        let list = forbidden_folders(Some(home.join("app")), Some(roaming.clone()));
        assert!(list.contains(&roaming.join("Microsoft").join("Windows").join("Start Menu")));
    }

    #[test]
    fn a_cache_token_names_only_a_file_in_the_cache_folder() {
        let cache = std::env::temp_dir().join(format!("nemo-cache-{}", std::process::id()));
        let dir = cache.join(CACHE_OUT);
        std::fs::create_dir_all(&dir).unwrap();
        let token = &"0123456789abcdef".repeat(2);
        std::fs::write(dir.join(token), b"x").unwrap();
        std::fs::write(dir.join(format!("{token}.name")), "Urlaub.jpg").unwrap();
        let (path, name) = cached(&cache, token).unwrap();
        assert_eq!(path, dir.join(token));
        assert_eq!(name.as_deref(), Some("Urlaub.jpg"));
        for bad in [
            "../../etc/passwd",
            "0123456789ABCDEF0123456789ABCDEF",
            "0123456789abcdef0123456789abcde",
            "0123456789abcdef0123456789abcdeg",
            "ffffffffffffffffffffffffffffffff",
        ] {
            assert!(cached(&cache, bad).is_none(), "{bad}");
        }
        let _ = std::fs::remove_dir_all(&cache);
    }
    // ---- package 2c ----

    use lan_sync::exchange::store::{next_session, Decision, Limits, SendOutcome};
    use lan_sync::exchange::wire::{Offer, ResultCode};
    use sha2::{Digest, Sha256};
    use std::sync::Arc;

    fn scratch(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("nemo-2c-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn store(dir: &Path) -> DiskFiles {
        DiskFiles::open(
            Arc::new(ShellHost::new("de")),
            Limits::PC,
            &dir.join("state"),
            dir.join("in"),
        )
    }

    /// A file that came in from `peer` under `name` (offered, written, finished).
    fn receive(files: &DiskFiles, peer: &[u8; 32], name: &str, bytes: &[u8]) -> String {
        let sha: [u8; 32] = Sha256::digest(bytes).into();
        let mut id = [0u8; 16];
        id[..name.len().min(16)].copy_from_slice(&name.as_bytes()[..name.len().min(16)]);
        let offer = Offer::new(id, bytes.len() as u64, sha, name.into(), String::new()).unwrap();
        let s = next_session();
        assert_eq!(files.offered(peer, s, &offer), Decision::Accept { from: 0 });
        files.write(peer, s, &id, 0, bytes).unwrap();
        assert_eq!(files.finish(peer, s, &id), ResultCode::Ok);
        files
            .views()
            .into_iter()
            .rev()
            .find(|v| v.direction == Direction::In)
            .unwrap()
            .token
    }

    #[test]
    fn tokens_and_peers_have_one_shape() {
        assert!(is_token(&"0a".repeat(16)));
        assert!(!is_token(&"0A".repeat(16)) && !is_token("../x") && !is_token(""));
        assert_eq!(peer_of(&"ab".repeat(32)), Some([0xab; 32]));
        assert_eq!(peer_of(&"ab".repeat(31)), None);
        assert_eq!(peer_of(&"zz".repeat(32)), None);
    }

    #[test]
    fn only_a_plain_received_file_opens_and_other_ones_only_show() {
        let dir = scratch("open");
        let files = store(&dir);
        let peer = [7u8; 32];
        let photo = receive(&files, &peer, "Urlaub.jpg", b"jpeg bytes");
        let script = receive(&files, &peer, "setup.exe", b"MZ");
        assert!(openable(&files, &photo).is_some());
        // „andere“: never opened by Nemo, only shown in its folder
        assert!(openable(&files, &script).is_none());
        assert!(received(&files, &script).is_some());
        // renamed on disk to something risky meanwhile: no longer opened
        let path = files.path_of(&photo).unwrap();
        std::fs::remove_file(&path).unwrap();
        assert!(openable(&files, &photo).is_none() && received(&files, &photo).is_none());
        assert!(openable(&files, "nope").is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_preview_is_made_once_only_for_an_image_and_goes_with_its_card() {
        let dir = scratch("thumb");
        let cache = dir.join("cache");
        let files = store(&dir);
        let peer = [8u8; 32];
        // a real PNG (1×1) under an image name, and a text under one
        use base64::Engine as _;
        let png = base64::engine::general_purpose::STANDARD
            .decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
            .unwrap();
        let png = png.as_slice();
        let image = receive(&files, &peer, "Bild.png", png);
        let fake = receive(&files, &peer, "fake.jpg", b"not an image");
        let notes = receive(&files, &peer, "notes.txt", b"hello");
        let thumb = thumbnail(&files, &cache, &image, wipes()).expect("a preview");
        assert!(thumb.starts_with(&[0xff, 0xd8]));
        assert!(cache.join(THUMBS).join(format!("{image}.jpg")).is_file());
        assert!(thumbnail(&files, &cache, &fake, wipes()).is_none());
        assert!(thumbnail(&files, &cache, &notes, wipes()).is_none());
        forget(&files, Some(&cache), std::slice::from_ref(&image));
        assert!(!cache.join(THUMBS).join(format!("{image}.jpg")).exists());
        assert!(files.view(&image).is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn forgetting_a_sent_copy_deletes_only_the_shells_own_copy() {
        let dir = scratch("forget");
        let cache = dir.join("cache");
        let out = cache.join(CACHE_OUT);
        std::fs::create_dir_all(&out).unwrap();
        let files = store(&dir);
        let peer = [9u8; 32];
        let copy_id = "0123456789abcdef".repeat(2);
        std::fs::write(out.join(&copy_id), b"x").unwrap();
        std::fs::write(out.join(format!("{copy_id}.name")), "Foto.jpg").unwrap();
        let own = dir.join("Eigenes.pdf");
        std::fs::write(&own, b"pdf").unwrap();
        let a = files
            .queue(&peer, &out.join(&copy_id), Some("Foto.jpg"))
            .unwrap();
        let b = files.queue(&peer, &own, None).unwrap();
        // still queued: forget changes nothing
        forget(&files, Some(&cache), std::slice::from_ref(&a));
        assert!(files.view(&a).is_some() && out.join(&copy_id).exists());
        files.withdraw(&a);
        files.withdraw(&b);
        forget(&files, Some(&cache), &[a.clone(), b.clone()]);
        assert!(files.view(&a).is_none() && files.view(&b).is_none());
        assert!(!out.join(&copy_id).exists());
        assert!(!out.join(format!("{copy_id}.name")).exists());
        // the user's own file is never touched
        assert!(own.exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn sending_again_queues_a_new_card_or_says_the_file_is_gone() {
        let dir = scratch("resend");
        let files = store(&dir);
        let peer = [10u8; 32];
        let own = dir.join("Plan.pdf");
        std::fs::write(&own, b"pdf").unwrap();
        let first = files.queue(&peer, &own, None).unwrap();
        // not finished yet: nothing to send again
        assert_eq!(resend(&files, &first), Err("not-found"));
        let id = files.view(&first).unwrap().id;
        let mut raw = [0u8; 16];
        for (i, b) in raw.iter_mut().enumerate() {
            *b = u8::from_str_radix(&id[i * 2..i * 2 + 2], 16).unwrap();
        }
        files.sent(&peer, next_session(), &raw, SendOutcome::Cancelled);
        let second = resend(&files, &first).unwrap();
        assert_ne!(second, first);
        assert!(files.view(&first).is_none());
        assert_eq!(files.view(&second).unwrap().name, "Plan.pdf");
        files.withdraw(&second);
        std::fs::remove_file(&own).unwrap();
        assert_eq!(resend(&files, &second), Err("gone"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_chosen_folder_is_canonical_and_never_a_startup_system_or_linked_one() {
        let dir = scratch("folder");
        let plain = dir.join("Empfang");
        std::fs::create_dir_all(&plain).unwrap();
        // canonical, without Windows' `\\?\` prefix
        let canonical = plain_form(&std::fs::canonicalize(&plain).unwrap());
        assert_eq!(checked_folder(&plain, &[]), Some(canonical.clone()));
        // with `..` in it: the canonical form is taken (and checked)
        assert_eq!(
            checked_folder(&plain.join("..").join("Empfang"), &[]),
            Some(canonical.clone())
        );
        let startup = dir.join("Start Menu").join("Programs").join("Startup");
        std::fs::create_dir_all(&startup).unwrap();
        assert_eq!(checked_folder(&startup, &[]), None);
        let autostart = dir.join(".config").join("autostart");
        std::fs::create_dir_all(&autostart).unwrap();
        assert_eq!(checked_folder(&autostart, &[]), None);
        let system = dir.join("Windows");
        std::fs::create_dir_all(system.join("Temp")).unwrap();
        let system = plain_form(&std::fs::canonicalize(&system).unwrap());
        assert_eq!(
            checked_folder(&system.join("Temp"), std::slice::from_ref(&system)),
            None
        );
        // a file, a missing folder
        std::fs::write(dir.join("f"), b"").unwrap();
        assert_eq!(checked_folder(&dir.join("f"), &[]), None);
        assert_eq!(checked_folder(&dir.join("missing"), &[]), None);
        #[cfg(unix)]
        {
            let link = dir.join("link");
            std::os::unix::fs::symlink(&plain, &link).unwrap();
            assert_eq!(checked_folder(&link, &[]), None);
            // a link into the Startup folder is refused either way
            let sneaky = dir.join("sneaky");
            std::os::unix::fs::symlink(&startup, &sneaky).unwrap();
            assert_eq!(checked_folder(&sneaky, &[]), None);
        }
        // stored and read back; a stored folder that became refused falls back to the default
        let settings = dir.join("exchange").join("settings.json");
        store_folder(&settings, Some(&canonical)).unwrap();
        assert_eq!(stored_folder(&settings, &[]), Some(canonical.clone()));
        assert_eq!(
            stored_folder(&settings, std::slice::from_ref(&canonical)),
            None
        );
        store_folder(&settings, None).unwrap();
        assert_eq!(stored_folder(&settings, &[]), None);
        assert_eq!(
            plain_form(Path::new(r"\\?\C:\Users\a")),
            PathBuf::from(r"C:\Users\a")
        );
        assert_eq!(
            plain_form(Path::new(r"\\?\UNC\server\share")),
            PathBuf::from(r"\\server\share")
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_fallback_word_follows_a_live_language() {
        let lang = Arc::new(Mutex::new("de".to_owned()));
        let source = lang.clone();
        let host = ShellHost::with_live_lang(Box::new(move || source.lock().unwrap().clone()));
        assert_eq!(host.fallback(), "Datei");
        *lang.lock().unwrap() = "en".into();
        assert_eq!(host.fallback(), "File");
    }
}
