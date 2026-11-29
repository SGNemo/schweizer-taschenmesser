//! The one watched folder for bank exports (finance & saving, package 4b; CONCEPT-INTAKE §3).
//!
//! - [`check_folder`] decides whether a folder the user picked in the system dialog may be watched.
//!   The path is resolved first (symlinks, `..`, Windows junctions), then compared: never the home
//!   folder, Downloads, Desktop, Documents, a drive root, any folder that holds one of them, the
//!   app's own data/config/cache folders (or anything inside them), or a folder with more than
//!   [`MAX_ENTRIES`] entries.
//! - [`list_new`] lists the bank files lying directly in the folder (fitting extension, regular
//!   file, no link) that `seen` does not know by name + size + modified time.
//! - [`read_child`] reads one of them: a plain name, directly inside, at most [`MAX_BYTES`].
//!
//! Read-only by construction: nothing here creates, renames, moves or deletes a file. No network.
//! Nothing is logged.

use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::{Deserialize, Serialize};

/// The extensions a bank export has (same list as the web app's `checkFile.ts`).
pub const EXTENSIONS: &[&str] = &["csv", "xml", "ofx", "qif"];
/// Largest file that is read (5 MB, as `MAX_BANK_BYTES` in the web app).
pub const MAX_BYTES: u64 = 5 * 1024 * 1024;
/// A folder with more entries is no folder "just for bank exports".
pub const MAX_ENTRIES: usize = 200;

/// Folders the check knows by name. `personal`: refused as themselves and as anything that holds
/// them (home, Downloads, Desktop, Documents). `own`: the app's own folders, refused as themselves,
/// as anything inside them and as anything that holds them.
#[derive(Debug, Default, Clone)]
pub struct Known {
    pub personal: Vec<PathBuf>,
    pub own: Vec<PathBuf>,
}

/// Why a folder may not be watched. The app shows one sentence for both of the first two
/// ("Bitte einen eigenen Ordner nur für Bank-Exporte wählen.").
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refusal {
    /// A personal or the app's own folder, a drive root, or too many entries.
    NotOwn,
    /// The path does not resolve to a folder (gone, unreadable, a file).
    Missing,
}

/// The path with links and `..` resolved; `None` when it does not exist.
fn resolve(p: &Path) -> Option<PathBuf> {
    fs::canonicalize(p).ok()
}

/// Whether `path` may be watched; returns the resolved folder to keep.
pub fn check_folder(path: &Path, known: &Known) -> Result<PathBuf, Refusal> {
    check(path, known, true)
}

/// The check before every look at a folder chosen earlier: the same, except the entry count (a folder
/// that fills up with exports over the years stays watched).
pub fn check_kept(path: &Path, known: &Known) -> Result<PathBuf, Refusal> {
    check(path, known, false)
}

fn check(path: &Path, known: &Known, count: bool) -> Result<PathBuf, Refusal> {
    let dir = resolve(path).ok_or(Refusal::Missing)?;
    if !dir.is_dir() {
        return Err(Refusal::Missing);
    }
    // A drive root (`/`, `C:\`, `\\?\C:\`, a share root) has no parent.
    if dir.parent().is_none() {
        return Err(Refusal::NotOwn);
    }
    for p in known.personal.iter().filter_map(|p| resolve(p)) {
        // The folder itself, or one that holds it (`/home`, `C:\Users`).
        if p.starts_with(&dir) {
            return Err(Refusal::NotOwn);
        }
    }
    for p in known.own.iter().filter_map(|p| resolve(p)) {
        if p.starts_with(&dir) || dir.starts_with(&p) {
            return Err(Refusal::NotOwn);
        }
    }
    let entries = fs::read_dir(&dir).map_err(|_| Refusal::Missing)?;
    if count && entries.take(MAX_ENTRIES + 1).count() > MAX_ENTRIES {
        return Err(Refusal::NotOwn);
    }
    Ok(dir)
}

/// A bank file in the folder, as the web app keys it ("seen": name + size + modified time).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Entry {
    pub name: String,
    pub size: u64,
    /// Milliseconds since 1970 (0 when the system does not say).
    pub modified: u64,
}

fn fitting(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    EXTENSIONS
        .iter()
        .any(|ext| lower.len() > ext.len() + 1 && lower.ends_with(&format!(".{ext}")))
}

/// A plain file name: no separator, no `..`, no drive or stream (`:`), no control character.
fn plain(name: &str) -> bool {
    !name.is_empty()
        && name != "."
        && name != ".."
        && !name
            .chars()
            .any(|c| matches!(c, '/' | '\\' | ':') || c.is_control())
}

/// The bank files lying directly in `dir` that `seen` does not hold (same name, size and modified
/// time). Links, subfolders, other extensions and names that are no valid Unicode are left out.
/// Oldest first. Larger files are listed too: the app refuses them with its own sentence.
pub fn list_new(dir: &Path, seen: &[Entry]) -> std::io::Result<Vec<Entry>> {
    let mut out = Vec::new();
    for item in fs::read_dir(dir)?.take(MAX_ENTRIES * 5) {
        let Ok(item) = item else { continue };
        let Ok(name) = item.file_name().into_string() else {
            continue;
        };
        if !plain(&name) || !fitting(&name) {
            continue;
        }
        // `symlink_metadata`: a link is never followed out of the folder.
        let Ok(meta) = fs::symlink_metadata(item.path()) else {
            continue;
        };
        if !meta.file_type().is_file() {
            continue;
        }
        let modified = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX));
        let entry = Entry {
            name,
            size: meta.len(),
            modified,
        };
        if !seen.contains(&entry) {
            out.push(entry);
        }
    }
    out.sort_by(|a, b| a.modified.cmp(&b.modified).then(a.name.cmp(&b.name)));
    Ok(out)
}

/// Why a file is not read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReadError {
    /// Not a plain name, a link, not directly inside, gone, or another extension.
    NotAllowed,
    /// Larger than [`MAX_BYTES`].
    TooLarge,
    Io,
}

/// Reads the bank file `name` lying directly in `dir` (already checked by [`check_folder`]).
pub fn read_child(dir: &Path, name: &str) -> Result<Vec<u8>, ReadError> {
    if !plain(name) || !fitting(name) {
        return Err(ReadError::NotAllowed);
    }
    let path = dir.join(name);
    let meta = fs::symlink_metadata(&path).map_err(|_| ReadError::NotAllowed)?;
    if !meta.file_type().is_file() {
        return Err(ReadError::NotAllowed);
    }
    // Directly inside, also after resolving (a hard link is a file of its own; that is fine).
    let real = resolve(&path).ok_or(ReadError::NotAllowed)?;
    if real.parent() != resolve(dir).as_deref() {
        return Err(ReadError::NotAllowed);
    }
    if meta.len() > MAX_BYTES {
        return Err(ReadError::TooLarge);
    }
    let mut bytes = Vec::new();
    fs::File::open(&real)
        .map_err(|_| ReadError::Io)?
        .take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| ReadError::Io)?;
    // Grew between the size check and the read.
    if bytes.len() as u64 > MAX_BYTES {
        return Err(ReadError::TooLarge);
    }
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static N: AtomicUsize = AtomicUsize::new(0);

    /// A fresh empty folder under the system temp folder, removed on drop.
    struct Tmp(PathBuf);
    impl Tmp {
        fn new() -> Self {
            let n = N.fetch_add(1, Ordering::SeqCst);
            let p = std::env::temp_dir().join(format!("bank-folder-{}-{n}", std::process::id()));
            let _ = fs::remove_dir_all(&p);
            fs::create_dir_all(&p).unwrap();
            Tmp(fs::canonicalize(&p).unwrap())
        }
        fn dir(&self, name: &str) -> PathBuf {
            let p = self.0.join(name);
            fs::create_dir_all(&p).unwrap();
            p
        }
    }
    impl Drop for Tmp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    /// A home with the four personal folders and the app's own folders inside.
    fn home(t: &Tmp) -> (PathBuf, Known) {
        let home = t.dir("home");
        let personal = ["Downloads", "Desktop", "Documents"]
            .iter()
            .map(|n| t.dir(&format!("home/{n}")))
            .chain([home.clone()])
            .collect();
        let own = ["data", "config", "cache"]
            .iter()
            .map(|n| t.dir(&format!("home/.app/{n}")))
            .collect();
        (home, Known { personal, own })
    }

    #[test]
    fn a_folder_of_its_own_is_accepted() {
        let t = Tmp::new();
        let (home, known) = home(&t);
        let bank = t.dir("home/Bank");
        assert_eq!(check_folder(&bank, &known), Ok(bank.clone()));
        // A folder below Documents is the user's own choice too.
        let sub = t.dir("home/Documents/Kontoauszüge");
        assert_eq!(check_folder(&sub, &known), Ok(sub));
        let _ = home;
    }

    #[test]
    fn home_downloads_desktop_documents_are_refused() {
        let t = Tmp::new();
        let (home, known) = home(&t);
        for p in [
            home.clone(),
            home.join("Downloads"),
            home.join("Desktop"),
            home.join("Documents"),
        ] {
            assert_eq!(check_folder(&p, &known), Err(Refusal::NotOwn), "{p:?}");
        }
        // A folder that holds home (`/home`, `C:\Users`).
        assert_eq!(check_folder(&t.0, &known), Err(Refusal::NotOwn));
    }

    #[test]
    fn the_apps_own_folders_are_refused_also_inside() {
        let t = Tmp::new();
        let (home, known) = home(&t);
        for p in [
            home.join(".app/data"),
            home.join(".app/config"),
            home.join(".app/cache"),
            home.join(".app"),
            t.dir("home/.app/data/backups"),
        ] {
            assert_eq!(check_folder(&p, &known), Err(Refusal::NotOwn), "{p:?}");
        }
    }

    #[test]
    fn drive_roots_are_refused() {
        let root = if cfg!(windows) {
            PathBuf::from(r"C:\")
        } else {
            PathBuf::from("/")
        };
        assert_eq!(check_folder(&root, &Known::default()), Err(Refusal::NotOwn));
    }

    #[test]
    fn a_dotted_path_is_resolved_before_the_check() {
        let t = Tmp::new();
        let (home, known) = home(&t);
        let bank = t.dir("home/Bank");
        assert_eq!(check_folder(&bank.join(".."), &known), Err(Refusal::NotOwn));
        let _ = home;
    }

    #[cfg(unix)]
    #[test]
    fn a_link_to_home_is_refused() {
        let t = Tmp::new();
        let (home, known) = home(&t);
        let link = t.0.join("innocent");
        std::os::unix::fs::symlink(&home, &link).unwrap();
        assert_eq!(check_folder(&link, &known), Err(Refusal::NotOwn));
        let link2 = t.0.join("innocent2");
        std::os::unix::fs::symlink(home.join("Downloads"), &link2).unwrap();
        assert_eq!(check_folder(&link2, &known), Err(Refusal::NotOwn));
    }

    /// Windows: `canonicalize` resolves directory links and junctions alike (both are reparse
    /// points). Creating a link needs developer mode; without it the test has nothing to check.
    #[cfg(windows)]
    #[test]
    fn a_directory_link_to_home_is_refused() {
        let t = Tmp::new();
        let (home, known) = home(&t);
        let link = t.0.join("innocent");
        if std::os::windows::fs::symlink_dir(&home, &link).is_ok() {
            assert_eq!(check_folder(&link, &known), Err(Refusal::NotOwn));
        }
    }

    #[test]
    fn more_than_200_entries_is_refused() {
        let t = Tmp::new();
        let (_, known) = home(&t);
        let full = t.dir("home/Full");
        for i in 0..200 {
            fs::write(full.join(format!("{i}.txt")), b"").unwrap();
        }
        assert!(check_folder(&full, &known).is_ok());
        fs::write(full.join("one-more.txt"), b"").unwrap();
        assert_eq!(check_folder(&full, &known), Err(Refusal::NotOwn));
        // Chosen earlier and filled up since: still watched.
        assert_eq!(check_kept(&full, &known), Ok(full.clone()));
        // Everything else is checked again.
        assert_eq!(check_kept(&t.0.join("home"), &known), Err(Refusal::NotOwn));
    }

    #[test]
    fn a_missing_folder_or_a_file_is_missing() {
        let t = Tmp::new();
        assert_eq!(
            check_folder(&t.0.join("nope"), &Known::default()),
            Err(Refusal::Missing)
        );
        let f = t.0.join("f.csv");
        fs::write(&f, b"x").unwrap();
        assert_eq!(check_folder(&f, &Known::default()), Err(Refusal::Missing));
    }

    #[test]
    fn list_new_sees_only_new_bank_files() {
        let t = Tmp::new();
        let d = t.dir("bank");
        fs::write(d.join("a.csv"), b"1").unwrap();
        fs::write(d.join("B.OFX"), b"12").unwrap();
        fs::write(d.join("c.pdf"), b"pdf").unwrap();
        fs::write(d.join(".csv"), b"no name").unwrap();
        t.dir("bank/sub.csv");
        let all = list_new(&d, &[]).unwrap();
        let mut names: Vec<_> = all.iter().map(|e| e.name.as_str()).collect();
        names.sort();
        assert_eq!(names, ["B.OFX", "a.csv"]);
        // Seen by name + size + modified time: nothing new.
        assert!(list_new(&d, &all).unwrap().is_empty());
        // Same name, other size (rewritten in place): new again.
        fs::write(d.join("a.csv"), b"123").unwrap();
        let again = list_new(&d, &all).unwrap();
        assert_eq!(again.len(), 1);
        assert_eq!(again[0].name, "a.csv");
        assert_eq!(again[0].size, 3);
    }

    #[cfg(unix)]
    #[test]
    fn list_new_skips_links() {
        let t = Tmp::new();
        let d = t.dir("bank");
        let outside = t.0.join("secret.csv");
        fs::write(&outside, b"x").unwrap();
        std::os::unix::fs::symlink(&outside, d.join("link.csv")).unwrap();
        assert!(list_new(&d, &[]).unwrap().is_empty());
    }

    #[test]
    fn read_child_reads_only_a_plain_name_directly_inside() {
        let t = Tmp::new();
        let d = t.dir("bank");
        fs::write(d.join("a.csv"), b"Datum;Betrag").unwrap();
        fs::write(t.0.join("x.csv"), b"outside").unwrap();
        t.dir("bank/a");
        fs::write(d.join("a/b.csv"), b"deeper").unwrap();
        fs::write(d.join("c.pdf"), b"pdf").unwrap();
        assert_eq!(read_child(&d, "a.csv").unwrap(), b"Datum;Betrag");
        for bad in [
            "../x.csv",
            "a/b.csv",
            r"a\b.csv",
            "..",
            ".",
            "",
            "c.pdf",
            "C:x.csv",
            "a.csv:stream",
            "nope.csv",
        ] {
            assert_eq!(read_child(&d, bad), Err(ReadError::NotAllowed), "{bad}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn read_child_refuses_a_link() {
        let t = Tmp::new();
        let d = t.dir("bank");
        fs::write(t.0.join("secret.csv"), b"x").unwrap();
        std::os::unix::fs::symlink(t.0.join("secret.csv"), d.join("link.csv")).unwrap();
        assert_eq!(read_child(&d, "link.csv"), Err(ReadError::NotAllowed));
    }

    #[test]
    fn read_child_refuses_a_file_over_5_mb() {
        let t = Tmp::new();
        let d = t.dir("bank");
        let f = fs::File::create(d.join("big.csv")).unwrap();
        f.set_len(MAX_BYTES + 1).unwrap();
        assert_eq!(read_child(&d, "big.csv"), Err(ReadError::TooLarge));
        let f = fs::File::create(d.join("edge.csv")).unwrap();
        f.set_len(MAX_BYTES).unwrap();
        assert_eq!(read_child(&d, "edge.csv").unwrap().len() as u64, MAX_BYTES);
    }

    /// Read-only and offline by construction: the source has no call that writes, moves or
    /// deletes, and no network code.
    #[test]
    fn the_source_never_writes_moves_deletes_or_connects() {
        let src = include_str!("lib.rs");
        let code = &src[..src.find("#[cfg(test)]").unwrap()];
        for word in [
            "remove_file",
            "remove_dir",
            "rename(",
            "fs::write",
            "fs::copy",
            "File::create",
            "OpenOptions",
            "create_dir",
            "set_permissions",
            "std::net",
            "reqwest",
            "ureq",
            "TcpStream",
        ] {
            assert!(!code.contains(word), "{word}");
        }
    }
}
