//! „Zu Unterlagen …“ (package L1b): the bytes of one file that already arrived – a finished web
//! download or a file received from the phone – for a copy into the documents module. The caller
//! names the file by a job id or a token and resolves the path itself; the path never leaves Rust.
//!
//! Only a regular file (no link, read without following one), only a harmless type (the same
//! allow-list as _Öffnen_ in the exchange, `lan_sync::exchange::name::risk`), at most
//! [`MAX_BYTES`] (the documents module's own limit, `MAX_FILE_BYTES` in
//! `modules/vault/logic.ts`): the size is checked before the read and the read itself stops one
//! byte past the limit. Nothing is logged.

use std::{
    io::Read as _,
    path::{Path, PathBuf},
};

/// The documents module's limit for one file (10 MB).
pub const MAX_BYTES: u64 = 10 * 1024 * 1024;

/// Error codes the page shows a reason for.
pub const TOO_LARGE: &str = "too-large";
pub const NOT_READABLE: &str = "not-readable";
pub const GONE: &str = "gone";

/// Whether the name is of a harmless type (the exchange's _Öffnen_ list).
pub fn plain(name: &str) -> bool {
    lan_sync::exchange::name::risk(name) == lan_sync::exchange::name::Risk::Plain
}

/// Reads `path` under the rules above. Blocking.
pub fn read_capped(path: &Path) -> Result<Vec<u8>, &'static str> {
    read_at_most(path, MAX_BYTES)
}

fn read_at_most(path: &Path, max: u64) -> Result<Vec<u8>, &'static str> {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .ok_or(NOT_READABLE)?;
    if !plain(&name) {
        return Err(NOT_READABLE);
    }
    let before = std::fs::symlink_metadata(path).map_err(io_code)?;
    if !before.is_file() {
        return Err(NOT_READABLE);
    }
    if before.len() > max {
        return Err(TOO_LARGE);
    }
    let file = open_no_follow(path).map_err(io_code)?;
    let opened = file.metadata().map_err(|_| NOT_READABLE)?;
    if !opened.is_file() || !same_file(&before, &opened) {
        // swapped for a link or another file between the check and the open (Windows: a link, or a
        // file of another size or time; see `same_file`)
        return Err(NOT_READABLE);
    }
    let mut bytes = Vec::with_capacity(usize::try_from(opened.len().min(max)).unwrap_or(0));
    file.take(max + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| NOT_READABLE)?;
    if bytes.len() as u64 > max {
        // grew while it was read
        return Err(TOO_LARGE);
    }
    Ok(bytes)
}

fn io_code(e: std::io::Error) -> &'static str {
    if e.kind() == std::io::ErrorKind::NotFound {
        GONE
    } else {
        NOT_READABLE
    }
}

/// Opens without following a link at the last segment (Unix: `O_NOFOLLOW`; Windows: the reparse
/// point itself is opened, which is then no plain file).
fn open_no_follow(path: &Path) -> std::io::Result<std::fs::File> {
    let mut options = std::fs::OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt as _;
        // non-blocking: a FIFO swapped in after the check never hangs the read (refused below)
        options.custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt as _;
        // FILE_FLAG_OPEN_REPARSE_POINT
        options.custom_flags(0x0020_0000);
    }
    options.open(path)
}

#[cfg(unix)]
fn same_file(a: &std::fs::Metadata, b: &std::fs::Metadata) -> bool {
    use std::os::unix::fs::MetadataExt as _;
    a.dev() == b.dev() && a.ino() == b.ino()
}

/// Windows: the file index is not stable Rust yet, so size and write time stand in; a link is
/// refused by opening the reparse point itself.
#[cfg(not(unix))]
fn same_file(a: &std::fs::Metadata, b: &std::fs::Metadata) -> bool {
    a.len() == b.len() && a.modified().ok() == b.modified().ok()
}

/// The finished file of a download job; `None` while it is not done.
pub fn finished(job: &::downloader::Job) -> Option<PathBuf> {
    (job.state == ::downloader::State::Done).then(|| job.final_path())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("nemo-l1b-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_harmless_file_is_read_whole() {
        let dir = scratch("plain");
        let file = dir.join("Rechnung.pdf");
        std::fs::write(&file, b"%PDF-1.7").unwrap();
        assert_eq!(read_capped(&file).unwrap(), b"%PDF-1.7");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_file_over_the_limit_is_too_large_before_and_while_it_is_read() {
        let dir = scratch("large");
        let file = dir.join("Scan.jpg");
        std::fs::write(&file, vec![0u8; 11]).unwrap();
        assert_eq!(read_at_most(&file, 10), Err(TOO_LARGE));
        assert_eq!(read_at_most(&file, 11).unwrap().len(), 11);
        // the real limit: one byte past 10 MB is refused
        let big = dir.join("Gross.png");
        let f = std::fs::File::create(&big).unwrap();
        f.set_len(MAX_BYTES + 1).unwrap();
        assert_eq!(read_capped(&big), Err(TOO_LARGE));
        f.set_len(MAX_BYTES).unwrap();
        assert_eq!(read_capped(&big).unwrap().len() as u64, MAX_BYTES);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_program_or_an_unknown_type_is_never_read() {
        let dir = scratch("program");
        for name in [
            "setup.exe",
            "run.bat",
            "script.ps1",
            "link.lnk",
            "ohne-endung",
            "a.pdf.exe",
        ] {
            let file = dir.join(name);
            std::fs::write(&file, b"MZ").unwrap();
            assert_eq!(read_capped(&file), Err(NOT_READABLE), "{name}");
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[cfg(unix)]
    #[test]
    fn a_link_is_never_followed_even_with_a_harmless_name() {
        let dir = scratch("link");
        let secret = dir.join("secret.txt");
        std::fs::write(&secret, b"geheim").unwrap();
        let link = dir.join("Rechnung.pdf");
        std::os::unix::fs::symlink(&secret, &link).unwrap();
        assert_eq!(read_capped(&link), Err(NOT_READABLE));
        // a folder named like a document is no file either
        let folder = dir.join("Ordner.pdf");
        std::fs::create_dir_all(&folder).unwrap();
        assert_eq!(read_capped(&folder), Err(NOT_READABLE));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_missing_file_is_gone() {
        let dir = scratch("gone");
        assert_eq!(read_capped(&dir.join("weg.pdf")), Err(GONE));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn only_a_finished_download_has_a_file() {
        let dir = scratch("job");
        let job = |state| ::downloader::Job {
            id: 1,
            url: "https://example.org/Rechnung.pdf".into(),
            file_name: "Rechnung.pdf".into(),
            dir: dir.clone(),
            state,
            done: 0,
            total: None,
            limit_bps: 0,
            speed_bps: 0,
            error: None,
            sha256: None,
            expected_hash: None,
            hash_check: None,
        };
        for state in [
            ::downloader::State::Queued,
            ::downloader::State::Running,
            ::downloader::State::Paused,
            ::downloader::State::Failed,
        ] {
            assert_eq!(finished(&job(state)), None);
        }
        assert_eq!(
            finished(&job(::downloader::State::Done)),
            Some(dir.join("Rechnung.pdf"))
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
