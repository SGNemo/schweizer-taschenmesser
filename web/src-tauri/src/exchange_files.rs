//! Device exchange: the shell's side of the file store (package 2b-2; the store itself is
//! `lan_sync::exchange::store`). Both sides: the platform host of the store (local day, free
//! space, the Windows origin mark, the localized fallback name, change notes), the PC's receive
//! folder (`Downloads/Nemo`, refused when it is a startup or system folder) and the phone's cached
//! files by token.
//!
//! Paths stay here and in the store: no command takes one and no event carries one; the web view
//! sees `FileView`s (token, cleaned name, size, type, risk, state, progress). Nothing is logged.

use lan_sync::exchange::store::{folder_refused, mark_file, Host};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Told when a file changed: its token and whether only its progress moved.
pub type Notify = Box<dyn Fn(&str, bool) + Send + Sync>;

/// The store's host on this device.
pub struct ShellHost {
    lang: Mutex<String>,
    notify: Mutex<Option<Notify>>,
}

impl ShellHost {
    pub fn new(lang: &str) -> ShellHost {
        ShellHost {
            lang: Mutex::new(lang.to_owned()),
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
        let lang = self.lang.lock().map(|l| l.clone()).unwrap_or_default();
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

/// The cached file of a token (32 lowercase hex digits, nothing else) and its shown name.
#[cfg_attr(desktop, allow(dead_code))]
pub fn cached(cache: &Path, token: &str) -> Option<(PathBuf, Option<String>)> {
    if token.len() != 32
        || !token
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
    {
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
        let token = "0123456789abcdef0123456789abcdef";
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
}
