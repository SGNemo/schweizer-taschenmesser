//! Tests of the disk store (`exchange::store`): a real temp folder, a set clock and disk.

use super::store::*;
use super::wire::{Offer, RefuseCode, ResultCode, WaitReason};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

const PEER: [u8; 32] = [0xab; 32];
const OTHER: [u8; 32] = [0xcd; 32];
const MB: u64 = 1024 * 1024;

struct TestHost {
    now: AtomicU64,
    day: Mutex<String>,
    free: AtomicU64,
    mark_ok: AtomicBool,
    marked: Mutex<Vec<PathBuf>>,
    changes: Mutex<Vec<(String, bool)>>,
}

impl TestHost {
    fn new() -> Arc<TestHost> {
        Arc::new(TestHost {
            now: AtomicU64::new(1_000_000),
            day: Mutex::new("2026-11-30".into()),
            free: AtomicU64::new(500 * 1024 * MB),
            mark_ok: AtomicBool::new(true),
            marked: Mutex::default(),
            changes: Mutex::default(),
        })
    }
    fn advance(&self, ms: u64) {
        self.now.fetch_add(ms, Ordering::SeqCst);
    }
    fn progress_notes(&self) -> usize {
        self.changes.lock().unwrap().iter().filter(|c| c.1).count()
    }
}

impl Host for TestHost {
    fn now_ms(&self) -> u64 {
        self.now.load(Ordering::SeqCst)
    }
    fn today(&self) -> String {
        self.day.lock().unwrap().clone()
    }
    fn free(&self, _dir: &Path) -> Option<u64> {
        Some(self.free.load(Ordering::SeqCst))
    }
    fn mark(&self, path: &Path) -> bool {
        self.marked.lock().unwrap().push(path.to_owned());
        self.mark_ok.load(Ordering::SeqCst)
    }
    fn fallback(&self) -> String {
        "File".into()
    }
    fn changed(&self, token: &str, progress: bool) {
        self.changes
            .lock()
            .unwrap()
            .push((token.to_owned(), progress));
    }
}

struct Rig {
    _tmp: Tmp,
    host: Arc<TestHost>,
    data: PathBuf,
    folder: PathBuf,
    files: DiskFiles,
}

/// A temp folder removed at the end (no extra crate).
struct Tmp(PathBuf);
impl Drop for Tmp {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn tmp() -> Tmp {
    let mut b = [0u8; 8];
    getrandom::fill(&mut b).unwrap();
    let p = std::env::temp_dir().join(format!("nemo-store-{}", hex(&b)));
    std::fs::create_dir_all(&p).unwrap();
    Tmp(p)
}

fn rig_with(limits: Limits) -> Rig {
    let t = tmp();
    let host = TestHost::new();
    let data = t.0.join("data");
    let folder = t.0.join("Downloads").join("Nemo");
    let files = DiskFiles::open(host.clone(), limits, &data, folder.clone());
    Rig {
        _tmp: t,
        host,
        data,
        folder,
        files,
    }
}

fn rig() -> Rig {
    rig_with(Limits::PC)
}

impl Rig {
    fn reopen(&mut self) {
        self.files = DiskFiles::open(
            self.host.clone(),
            Limits::PC,
            &self.data,
            self.folder.clone(),
        );
    }
    fn view(&self, id: u8) -> FileView {
        let id = hex(&[id; 16]);
        self.files
            .views()
            .into_iter()
            .rev()
            .find(|v| v.id == id)
            .unwrap()
    }
    fn parts(&self) -> Vec<String> {
        names(&self.folder.join(INCOMING_DIR))
    }
    fn received(&self) -> Vec<String> {
        names(&self.folder)
            .into_iter()
            .filter(|n| n != INCOMING_DIR)
            .collect()
    }
}

fn names(dir: &Path) -> Vec<String> {
    let mut v: Vec<String> = std::fs::read_dir(dir)
        .map(|es| {
            es.flatten()
                .map(|e| e.file_name().to_string_lossy().into_owned())
                .collect()
        })
        .unwrap_or_default();
    v.sort();
    v
}

fn data(size: usize) -> Vec<u8> {
    (0..size).map(|i| (i * 13 % 251) as u8).collect()
}

fn offer_of(id: u8, name: &str, mime: &str, bytes: &[u8]) -> Offer {
    let sha: [u8; 32] = Sha256::digest(bytes).into();
    Offer::new([id; 16], bytes.len() as u64, sha, name.into(), mime.into()).unwrap()
}

/// Writes `bytes[from..]` in chunks of 1000.
fn write_all(f: &DiskFiles, peer: &[u8; 32], s: Session, id: u8, bytes: &[u8], from: usize) {
    let mut at = from;
    for c in bytes[from..].chunks(1000) {
        f.write(peer, s, &[id; 16], at as u64, c).unwrap();
        at += c.len();
    }
}

#[test]
fn a_file_lands_under_its_cleaned_name_marked_and_hashed() {
    let r = rig();
    let bytes = data(10_000);
    let o = offer_of(1, "../../Windows/Foto.JPG", "image/jpeg", &bytes);
    let s = next_session();
    assert!(!r.folder.exists(), "the folder comes with the first file");
    assert_eq!(r.files.offered(&PEER, s, &o), Decision::Accept { from: 0 });
    assert_eq!(r.parts().len(), 2, "part and its side file");
    write_all(&r.files, &PEER, s, 1, &bytes, 0);
    assert_eq!(r.files.finish(&PEER, s, &[1; 16]), ResultCode::Ok);
    assert_eq!(r.received(), vec!["Foto.JPG".to_string()]);
    assert_eq!(std::fs::read(r.folder.join("Foto.JPG")).unwrap(), bytes);
    assert!(r.parts().is_empty());
    assert_eq!(r.host.marked.lock().unwrap().len(), 1);
    let v = r.view(1);
    assert_eq!(
        (v.state, v.risk, v.done),
        (FileState::Done, "plain", 10_000)
    );
    // the web view never sees a path
    let json = serde_json::to_string(&r.files.views()).unwrap();
    assert!(
        !json.contains("Downloads") && !json.contains("path"),
        "{json}"
    );
    assert!(r.files.path_of(&v.token).is_some());
    assert_eq!(format!("{v:?}"), "FileView(..)");
    assert_eq!(format!("{:?}", r.files), "DiskFiles(..)");
}

#[test]
fn a_file_never_replaces_one_that_is_there() {
    let r = rig();
    std::fs::create_dir_all(&r.folder).unwrap();
    std::fs::write(r.folder.join("Foto.jpg"), b"mine").unwrap();
    let bytes = data(100);
    let s = next_session();
    let o = offer_of(1, "Foto.jpg", "", &bytes);
    r.files.offered(&PEER, s, &o);
    write_all(&r.files, &PEER, s, 1, &bytes, 0);
    assert_eq!(r.files.finish(&PEER, s, &[1; 16]), ResultCode::Ok);
    assert_eq!(std::fs::read(r.folder.join("Foto.jpg")).unwrap(), b"mine");
    assert_eq!(std::fs::read(r.folder.join("Foto (2).jpg")).unwrap(), bytes);
    assert_eq!(r.view(1).name, "Foto (2).jpg");
}

#[test]
fn a_wrong_hash_is_thrown_away() {
    let r = rig();
    let bytes = data(5000);
    let mut bad = bytes.clone();
    bad[4000] ^= 1;
    let s = next_session();
    r.files.offered(&PEER, s, &offer_of(2, "a.pdf", "", &bytes));
    write_all(&r.files, &PEER, s, 2, &bad, 0);
    assert_eq!(r.files.finish(&PEER, s, &[2; 16]), ResultCode::Mismatch);
    assert!(r.received().is_empty() && r.parts().is_empty());
    assert_eq!(r.view(2).state, FileState::Mismatch);
}

#[test]
fn a_part_resumes_for_the_same_device_within_a_day_and_the_offer_hash_decides() {
    let mut r = rig();
    let bytes = data(30_000);
    let o = offer_of(3, "Video.mp4", "video/mp4", &bytes);
    let s1 = next_session();
    r.files.offered(&PEER, s1, &o);
    write_all(&r.files, &PEER, s1, 3, &bytes[..12_000], 0);
    r.files.stopped(&PEER, s1, &[3; 16], Stopped::Lost);
    assert_eq!(r.view(3).state, FileState::Paused);
    // even across a restart of the app
    r.reopen();
    let s2 = next_session();
    assert_eq!(
        r.files.offered(&PEER, s2, &o),
        Decision::Accept { from: 12_000 }
    );
    write_all(&r.files, &PEER, s2, 3, &bytes, 12_000);
    assert_eq!(r.files.finish(&PEER, s2, &[3; 16]), ResultCode::Ok);
    assert_eq!(std::fs::read(r.folder.join("Video.mp4")).unwrap(), bytes);

    // a part whose first bytes were changed on disk: the resume still fails the offer's hash
    let o4 = offer_of(4, "b.bin", "", &bytes);
    let s3 = next_session();
    r.files.offered(&PEER, s3, &o4);
    write_all(&r.files, &PEER, s3, 4, &bytes[..5000], 0);
    r.files.stopped(&PEER, s3, &[4; 16], Stopped::Lost);
    let part = r
        .folder
        .join(INCOMING_DIR)
        .join(super::name::part(&PEER, &[4; 16]));
    let mut kept = std::fs::read(&part).unwrap();
    kept[10] ^= 0xff;
    std::fs::write(&part, kept).unwrap();
    let s4 = next_session();
    assert_eq!(
        r.files.offered(&PEER, s4, &o4),
        Decision::Accept { from: 5000 }
    );
    write_all(&r.files, &PEER, s4, 4, &bytes, 5000);
    assert_eq!(r.files.finish(&PEER, s4, &[4; 16]), ResultCode::Mismatch);
}

#[test]
fn another_device_or_a_day_later_starts_from_the_beginning() {
    let r = rig();
    let bytes = data(8000);
    let o = offer_of(5, "x.txt", "", &bytes);
    let s = next_session();
    r.files.offered(&PEER, s, &o);
    write_all(&r.files, &PEER, s, 5, &bytes[..3000], 0);
    r.files.stopped(&PEER, s, &[5; 16], Stopped::Lost);
    // the same id from another device is another part
    assert_eq!(
        r.files.offered(&OTHER, next_session(), &o),
        Decision::Accept { from: 0 }
    );
    // after 24 h the part goes (at the next session's sweep) and the file starts over
    r.host.advance(KEEP_PART_MS + 1);
    assert_eq!(
        r.files.offered(&PEER, next_session(), &o),
        Decision::Accept { from: 0 }
    );
}

#[test]
fn late_calls_of_a_replaced_session_change_nothing() {
    let r = rig();
    let bytes = data(9000);
    let o = offer_of(6, "c.txt", "", &bytes);
    let old = next_session();
    r.files.offered(&PEER, old, &o);
    write_all(&r.files, &PEER, old, 6, &bytes[..4000], 0);
    // the device opened a new session before the old one's thread noticed it is over
    let new = next_session();
    assert_eq!(
        r.files.offered(&PEER, new, &o),
        Decision::Accept { from: 4000 }
    );
    // the old thread is still inside a write and then says the session ended
    assert_eq!(
        r.files
            .write(&PEER, old, &[6; 16], 4000, &bytes[4000..5000]),
        Err(ResultCode::Failed)
    );
    r.files.stopped(&PEER, old, &[6; 16], Stopped::Lost);
    r.files.stopped(&PEER, old, &[6; 16], Stopped::Cancelled);
    assert_eq!(r.files.finish(&PEER, old, &[6; 16]), ResultCode::Failed);
    assert_eq!(r.view(6).state, FileState::Receiving);
    write_all(&r.files, &PEER, new, 6, &bytes, 4000);
    assert_eq!(r.files.finish(&PEER, new, &[6; 16]), ResultCode::Ok);
    // and after the finish a late stop of the old session does not undo it
    r.files.stopped(&PEER, old, &[6; 16], Stopped::Lost);
    assert_eq!(r.view(6).state, FileState::Done);
    assert_eq!(std::fs::read(r.folder.join("c.txt")).unwrap(), bytes);
}

#[test]
fn a_cancel_removes_the_part() {
    let r = rig();
    let bytes = data(3000);
    let s = next_session();
    r.files.offered(&PEER, s, &offer_of(7, "d.txt", "", &bytes));
    write_all(&r.files, &PEER, s, 7, &bytes[..1000], 0);
    r.files.stopped(&PEER, s, &[7; 16], Stopped::Cancelled);
    assert!(r.parts().is_empty());
    assert_eq!(r.view(7).state, FileState::Cancelled);
}

#[test]
fn large_files_and_a_full_day_wait_for_the_user() {
    let r = rig();
    let big = Offer::new(
        [8; 16],
        100 * MB + 1,
        [0; 32],
        "big.mkv".into(),
        String::new(),
    )
    .unwrap();
    let s = next_session();
    assert_eq!(
        r.files.offered(&PEER, s, &big),
        Decision::Wait(WaitReason::Large)
    );
    let v = r.view(8);
    assert_eq!(
        (v.state, v.reason.as_deref()),
        (FileState::Asking, Some("large"))
    );
    assert_eq!(
        r.files.decided(&PEER, s, &[8; 16]),
        None,
        "nobody answered yet"
    );
    assert!(r.files.answer(&v.token, true));
    assert_eq!(
        r.files.decided(&PEER, s, &[8; 16]),
        Some(Decision::Accept { from: 0 })
    );
    assert_eq!(r.files.decided(&PEER, s, &[8; 16]), None, "once");

    // exactly 100 MB passes
    let edge = Offer::new([9; 16], 100 * MB, [0; 32], "e.bin".into(), String::new()).unwrap();
    assert_eq!(
        r.files.offered(&OTHER, s, &edge),
        Decision::Accept { from: 0 }
    );

    // a no
    let no = Offer::new([10; 16], 200 * MB, [0; 32], "f.bin".into(), String::new()).unwrap();
    r.files.offered(&OTHER, s, &no);
    assert!(r.files.answer(&r.view(10).token, false));
    assert_eq!(
        r.files.decided(&OTHER, s, &[10; 16]),
        Some(Decision::Refuse(RefuseCode::Declined))
    );
    assert_eq!(r.view(10).state, FileState::Declined);
}

#[test]
fn the_day_count_holds_written_bytes_of_every_transfer_and_resets_at_local_midnight() {
    let mut r = rig();
    let bytes = data(4 * MB as usize);
    let s = next_session();
    r.files
        .offered(&PEER, s, &offer_of(11, "g.bin", "", &bytes));
    write_all(&r.files, &PEER, s, 11, &bytes[..3 * MB as usize], 0);
    // cancelled: the written bytes still count
    r.files.stopped(&PEER, s, &[11; 16], Stopped::Cancelled);
    assert_eq!(r.files.today(&PEER), 3 * MB);
    assert_eq!(r.files.today(&OTHER), 0);
    // a restart keeps the count
    r.reopen();
    assert_eq!(r.files.today(&PEER), 3 * MB);
    // a device that sent close to 1 GB today is asked even for a small file
    let small = offer_of(14, "j.bin", "", &data(10));
    r.files.count_for_tests(&PEER, DAILY - 3 * MB - 5);
    assert_eq!(
        r.files.offered(&PEER, next_session(), &small),
        Decision::Wait(WaitReason::Daily)
    );
    assert_eq!(r.view(14).reason.as_deref(), Some("daily"));
    // the next local day the count starts again (never on a restart)
    *r.host.day.lock().unwrap() = "2026-12-01".into();
    assert_eq!(r.files.today(&PEER), 0);
    assert_eq!(
        r.files.offered(&PEER, next_session(), &small),
        Decision::Accept { from: 0 }
    );
}

#[test]
fn too_little_free_space_or_the_phone_cap_refuses() {
    let r = rig();
    let bytes = data(2000);
    r.host.free.store(1024 * MB + 1999, Ordering::SeqCst);
    assert_eq!(
        r.files
            .offered(&PEER, next_session(), &offer_of(16, "l.bin", "", &bytes)),
        Decision::Refuse(RefuseCode::Full)
    );
    r.host.free.store(1024 * MB + 2000, Ordering::SeqCst);
    assert_eq!(
        r.files
            .offered(&PEER, next_session(), &offer_of(17, "m.bin", "", &bytes)),
        Decision::Accept { from: 0 }
    );

    let p = rig_with(Limits::PHONE);
    std::fs::create_dir_all(&p.folder).unwrap();
    // the app storage already holds files close to the 2 GB cap (a sparse file)
    let f = std::fs::File::create(p.folder.join("old.bin")).unwrap();
    f.set_len(2048 * MB - 1000).unwrap();
    assert_eq!(
        p.files
            .offered(&PEER, next_session(), &offer_of(18, "n.bin", "", &bytes)),
        Decision::Refuse(RefuseCode::Full)
    );
}

#[test]
fn without_the_origin_mark_a_file_is_other() {
    let r = rig();
    r.host.mark_ok.store(false, Ordering::SeqCst);
    let bytes = data(10);
    let s = next_session();
    r.files
        .offered(&PEER, s, &offer_of(19, "Foto.jpg", "", &bytes));
    write_all(&r.files, &PEER, s, 19, &bytes, 0);
    assert_eq!(r.files.finish(&PEER, s, &[19; 16]), ResultCode::Ok);
    assert_eq!(r.view(19).risk, "other");
}

#[test]
fn shortcuts_and_programs_are_other_and_defused() {
    let r = rig();
    let bytes = data(10);
    let s = next_session();
    r.files
        .offered(&PEER, s, &offer_of(20, "Ordner.url", "", &bytes));
    write_all(&r.files, &PEER, s, 20, &bytes, 0);
    r.files.finish(&PEER, s, &[20; 16]);
    let v = r.view(20);
    assert_eq!((v.name.as_str(), v.risk), ("Ordner.url_", "other"));
}

#[test]
fn a_name_that_says_nothing_gets_the_local_word_and_the_type_extension() {
    assert_eq!(received_name("..", "image/jpeg", "File"), "File.jpg");
    assert_eq!(received_name("", "application/pdf", "Datei"), "Datei.pdf");
    assert_eq!(received_name("\u{202E}", "", "File"), "File");
    assert_eq!(
        received_name("..", "application/x-msdownload", "File"),
        "File"
    );
    assert_eq!(
        received_name("Rechnung.pdf", "image/png", "File"),
        "Rechnung.pdf"
    );
    assert_eq!(mime_of("Foto.JPEG"), "image/jpeg");
    assert_eq!(mime_of("setup.exe"), "");
}

#[test]
fn startup_and_system_folders_are_refused() {
    // absolute on every platform (a Unix path like "/home" has no drive on Windows)
    let base = std::env::temp_dir();
    let root = base.ancestors().last().unwrap().to_path_buf();
    let home = base.join("home").join("sven");
    let appdata = home.join("AppData").join("Roaming");
    let data = base.join("opt").join("nemo-data");
    let forbidden = vec![
        appdata.join("Microsoft/Windows/Start Menu/Programs/Startup"),
        data.clone(),
    ];
    for bad in [
        appdata.join("Microsoft/Windows/Start Menu/Programs/Startup"),
        appdata.join("Microsoft/Windows/Start Menu/Programs/STARTUP/x"),
        data.join("exchange"),
        root,
        PathBuf::from("relative/dir"),
        home.join(".config/autostart"),
        base.join("Windows").join("System32"),
        home.join("Downloads/../.config/autostart"),
        home.join("Downloads/../x"),
    ] {
        assert!(folder_refused(&bad, &forbidden), "{bad:?}");
    }
    for good in [
        home.join("Downloads/Nemo"),
        home.join("Bilder/Handy"),
        base.join("opt").join("nemo"),
    ] {
        assert!(!folder_refused(&good, &forbidden), "{good:?}");
    }
}

#[test]
fn the_sweep_removes_old_and_orphaned_parts_only() {
    let r = rig();
    let bytes = data(3000);
    let s = next_session();
    r.files
        .offered(&PEER, s, &offer_of(21, "o.bin", "", &bytes));
    write_all(&r.files, &PEER, s, 21, &bytes[..1000], 0);
    r.files.stopped(&PEER, s, &[21; 16], Stopped::Lost);
    let dir = r.folder.join(INCOMING_DIR);
    // an orphaned part (its side file is gone) and a file this store did not name
    let orphan = super::name::part(&OTHER, &[1; 16]);
    std::fs::write(dir.join(&orphan), b"x").unwrap();
    std::fs::write(dir.join("notes.txt"), b"keep").unwrap();
    r.files.sweep();
    let left = r.parts();
    assert!(!left.contains(&orphan));
    assert!(left.contains(&"notes.txt".to_string()));
    assert!(
        left.contains(&super::name::part(&PEER, &[21; 16])),
        "fresh part stays"
    );
    r.host.advance(KEEP_PART_MS);
    r.files.sweep();
    assert_eq!(r.parts(), vec!["notes.txt".to_string()]);
}

#[test]
fn progress_is_told_at_most_four_times_a_second() {
    let r = rig();
    let bytes = data(200_000);
    let s = next_session();
    r.files
        .offered(&PEER, s, &offer_of(22, "p.bin", "", &bytes));
    // 200 writes within the same instant: at most one note
    write_all(&r.files, &PEER, s, 22, &bytes[..100_000], 0);
    assert!(r.host.progress_notes() <= 1, "{}", r.host.progress_notes());
    // one second later, 100 more writes spread over it: at most four more
    let before = r.host.progress_notes();
    for (i, c) in bytes[100_000..].chunks(1000).enumerate() {
        r.host.advance(10);
        r.files
            .write(&PEER, s, &[22; 16], 100_000 + (i as u64) * 1000, c)
            .unwrap();
    }
    assert!(r.host.progress_notes() - before <= 4);
}

#[test]
fn a_queued_file_is_offered_with_its_hash_and_a_changed_one_is_stopped() {
    let r = rig();
    let src = r.data.join("send.pdf");
    let bytes = data(150_000);
    std::fs::write(&src, &bytes).unwrap();
    let token = r.files.queue(&PEER, &src, None).unwrap();
    let o = r.files.next_offer(&PEER, 1, &[]).unwrap();
    let sha: [u8; 32] = Sha256::digest(&bytes).into();
    assert_eq!(
        (o.size(), o.sha256(), o.name(), o.mime()),
        (150_000, &sha, "send.pdf", "application/pdf")
    );
    assert!(r.files.next_offer(&OTHER, 1, &[]).is_none());
    assert!(r.files.next_offer(&PEER, 1, &[*o.id()]).is_none());
    let s = next_session();
    let mut got = Vec::new();
    let mut buf = vec![0u8; 65_000];
    loop {
        let n = r
            .files
            .read(&PEER, s, o.id(), got.len() as u64, &mut buf)
            .unwrap();
        if n == 0 {
            break;
        }
        got.extend_from_slice(&buf[..n]);
    }
    assert_eq!(got, bytes);
    r.files
        .sent(&PEER, s, o.id(), SendOutcome::Done(ResultCode::Ok));
    assert_eq!(r.files.view(&token).unwrap().state, FileState::Done);
    assert!(!r.files.queued(&PEER, o.id()));

    // a file changed after it was queued: the read fails, the device gets a cancel
    let src2 = r.data.join("change.txt");
    std::fs::write(&src2, data(70_000)).unwrap();
    r.files.queue(&PEER, &src2, None).unwrap();
    let o2 = r.files.next_offer(&PEER, 1, &[]).unwrap();
    let mut changed = data(70_000);
    changed[69_999] ^= 1;
    std::fs::write(&src2, &changed).unwrap();
    let s2 = next_session();
    let mut at = 0u64;
    let failed = loop {
        match r.files.read(&PEER, s2, o2.id(), at, &mut buf) {
            Ok(0) => break false,
            Ok(n) => at += n as u64,
            Err(()) => break true,
        }
    };
    assert!(
        failed,
        "the last read compares the hash (or the time stamp differs)"
    );
    // a changed file leaves the queue: it is never offered again with a stale hash
    r.files.sent(&PEER, s2, o2.id(), SendOutcome::Interrupted);
    assert!(!r.files.queued(&PEER, o2.id()));
    let v2 = r
        .files
        .views()
        .into_iter()
        .find(|v| v.id == hex(o2.id()))
        .unwrap();
    assert_eq!(
        (v2.state, v2.reason.as_deref()),
        (FileState::Failed, Some("changed"))
    );

    // interrupted (the session ended): it stays queued for the next session
    let src3 = r.data.join("later.txt");
    std::fs::write(&src3, data(1000)).unwrap();
    // a name given with a cached copy is cleaned like a received one
    let t3 = r
        .files
        .queue(&PEER, &src3, Some("../../Später\u{202E}.txt"))
        .unwrap();
    assert_eq!(r.files.view(&t3).unwrap().name, "Später.txt");
    let o3 = r.files.next_offer(&PEER, 1, &[]).unwrap();
    let s3 = next_session();
    r.files.read(&PEER, s3, o3.id(), 0, &mut buf).unwrap();
    r.files.sent(&PEER, s3, o3.id(), SendOutcome::Interrupted);
    assert!(r.files.queued(&PEER, o3.id()));
    // withdrawn at the PC: gone from the queue, and a late outcome does not bring it back
    assert!(r.files.withdraw(&t3));
    assert!(!r.files.queued(&PEER, o3.id()));
    r.files.sent(&PEER, s3, o3.id(), SendOutcome::Interrupted);
    assert_eq!(r.files.view(&t3).unwrap().state, FileState::Cancelled);
}

#[cfg(windows)]
#[test]
fn on_windows_a_file_carries_zone_three() {
    let t = tmp();
    let p = t.0.join("Foto.jpg");
    std::fs::write(&p, b"x").unwrap();
    assert!(mark_file(&p));
    let mut stream = p.as_os_str().to_owned();
    stream.push(":Zone.Identifier");
    let text = std::fs::read_to_string(std::path::PathBuf::from(stream)).unwrap();
    assert!(text.contains("ZoneId=3"), "{text}");
}

#[cfg(not(windows))]
#[test]
fn elsewhere_the_mark_is_nothing_to_do() {
    let t = tmp();
    let p = t.0.join("Foto.jpg");
    std::fs::write(&p, b"x").unwrap();
    assert!(mark_file(&p));
}

#[test]
fn a_sweep_while_another_offer_starts_never_deadlocks() {
    // council R1: the sweep held the map while it waited for a slot, `start` held a slot while it
    // waited for the map – two connection threads could hang for good
    let r = Arc::new(rig());
    let bytes = data(2 * MB as usize);
    let s = next_session();
    let o = offer_of(30, "a.bin", "", &bytes);
    r.files.offered(&PEER, s, &o);
    write_all(&r.files, &PEER, s, 30, &bytes[..MB as usize], 0);
    r.files.stopped(&PEER, s, &[30; 16], Stopped::Lost);
    let done = Arc::new(AtomicBool::new(false));
    let threads: Vec<_> = (0..4)
        .map(|t| {
            let (r, done, o) = (r.clone(), done.clone(), o.clone());
            std::thread::spawn(move || {
                for i in 0..50u8 {
                    if t % 2 == 0 {
                        // resumes (re-hashes the kept MB) while holding its slot
                        r.files.offered(&PEER, next_session(), &o);
                    } else {
                        // a new session of another device: sweeps first
                        let other = offer_of(100 + i, "b.bin", "", &data(10));
                        r.files.offered(&OTHER, next_session(), &other);
                    }
                }
                done.store(true, Ordering::SeqCst);
            })
        })
        .collect();
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(60);
    for t in threads {
        while !t.is_finished() {
            assert!(std::time::Instant::now() < deadline, "deadlocked");
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        t.join().unwrap();
    }
}

#[test]
fn a_yes_after_the_session_ended_counts_for_the_next_offer() {
    let r = rig();
    let big = Offer::new(
        [31; 16],
        100 * MB + 1,
        [0; 32],
        "big.mkv".into(),
        String::new(),
    )
    .unwrap();
    let s = next_session();
    assert_eq!(
        r.files.offered(&PEER, s, &big),
        Decision::Wait(WaitReason::Large)
    );
    r.files.stopped(&PEER, s, &[31; 16], Stopped::Withdrawn);
    let v = r.view(31);
    assert_eq!(v.state, FileState::Withdrawn);
    assert!(r.files.answer(&v.token, true));
    // the device offers it again: no second question, the same card
    assert_eq!(
        r.files.offered(&PEER, next_session(), &big),
        Decision::Accept { from: 0 }
    );
    let ids: Vec<_> = r
        .files
        .views()
        .into_iter()
        .filter(|x| x.id == hex(&[31; 16]))
        .collect();
    assert_eq!(ids.len(), 1);
}

#[test]
fn a_file_offered_again_after_its_result_was_lost_is_not_placed_twice() {
    let r = rig();
    let bytes = data(3000);
    let o = offer_of(32, "Brief.pdf", "", &bytes);
    let s = next_session();
    r.files.offered(&PEER, s, &o);
    write_all(&r.files, &PEER, s, 32, &bytes, 0);
    assert_eq!(r.files.finish(&PEER, s, &[32; 16]), ResultCode::Ok);
    let counted = r.files.today(&PEER);
    // the connection dropped before the sender heard `ok`: it offers the same file again
    let s2 = next_session();
    assert_eq!(
        r.files.offered(&PEER, s2, &o),
        Decision::Accept { from: 3000 }
    );
    assert_eq!(r.files.finish(&PEER, s2, &[32; 16]), ResultCode::Ok);
    assert_eq!(r.received(), vec!["Brief.pdf".to_string()]);
    assert_eq!(r.files.today(&PEER), counted);
}

#[test]
fn a_resumed_part_is_not_counted_twice_against_the_day() {
    let r = rig();
    let bytes = data(4 * MB as usize);
    let o = offer_of(33, "c.bin", "", &bytes);
    let s = next_session();
    r.files.offered(&PEER, s, &o);
    write_all(&r.files, &PEER, s, 33, &bytes[..3 * MB as usize], 0);
    r.files.stopped(&PEER, s, &[33; 16], Stopped::Lost);
    // the day is now full but for 2 MB: the resume needs only 1 MB more
    r.files.count_for_tests(&PEER, DAILY - 5 * MB);
    assert_eq!(
        r.files.offered(&PEER, next_session(), &o),
        Decision::Accept { from: 3 * MB }
    );
}

#[test]
fn after_a_restart_an_unanswered_prompt_ends_quietly_and_an_expired_part_fails() {
    let mut r = rig();
    let big = Offer::new(
        [34; 16],
        100 * MB + 1,
        [0; 32],
        "big.mkv".into(),
        String::new(),
    )
    .unwrap();
    r.files.offered(&PEER, next_session(), &big);
    let bytes = data(3000);
    let s = next_session();
    r.files
        .offered(&PEER, s, &offer_of(35, "d.bin", "", &bytes));
    write_all(&r.files, &PEER, s, 35, &bytes[..1000], 0);
    r.files.stopped(&PEER, s, &[35; 16], Stopped::Lost);
    r.reopen();
    assert_eq!(r.view(34).state, FileState::Withdrawn);
    assert_eq!(r.view(35).state, FileState::Paused);
    r.host.advance(KEEP_PART_MS + 1);
    r.files.sweep();
    let v = r.view(35);
    assert_eq!(
        (v.state, v.reason.as_deref()),
        (FileState::Failed, Some("expired"))
    );
    // the device offers it again: the same card starts from the beginning
    assert_eq!(
        r.files
            .offered(&PEER, next_session(), &offer_of(35, "d.bin", "", &bytes)),
        Decision::Accept { from: 0 }
    );
    let cards: Vec<_> = r
        .files
        .views()
        .into_iter()
        .filter(|x| x.id == hex(&[35; 16]))
        .collect();
    assert_eq!(cards.len(), 1);
    assert_eq!(cards[0].token, v.token);
}

#[cfg(unix)]
#[test]
fn a_linked_parts_folder_takes_nothing() {
    let r = rig();
    let elsewhere = r.data.join("elsewhere");
    std::fs::create_dir_all(&elsewhere).unwrap();
    std::fs::create_dir_all(&r.folder).unwrap();
    std::os::unix::fs::symlink(&elsewhere, r.folder.join(INCOMING_DIR)).unwrap();
    assert_eq!(
        r.files
            .offered(&PEER, next_session(), &offer_of(36, "e.bin", "", &data(10))),
        Decision::Refuse(RefuseCode::Full)
    );
    assert!(names(&elsewhere).is_empty());
}

#[test]
fn an_unpaired_device_leaves_no_open_cards() {
    let r = rig();
    let big = Offer::new(
        [37; 16],
        100 * MB + 1,
        [0; 32],
        "big.mkv".into(),
        String::new(),
    )
    .unwrap();
    r.files.offered(&PEER, next_session(), &big);
    let src = r.data.join("q.txt");
    std::fs::write(&src, b"x").unwrap();
    let t = r.files.queue(&PEER, &src, None).unwrap();
    r.files.peer_gone(&PEER);
    assert_eq!(r.view(37).state, FileState::Withdrawn);
    assert_eq!(r.files.view(&t).unwrap().state, FileState::Cancelled);
}

#[test]
fn a_yes_never_carries_over_to_a_new_pairing() {
    let r = rig();
    let big = Offer::new(
        [38; 16],
        100 * MB + 1,
        [0; 32],
        "big.mkv".into(),
        String::new(),
    )
    .unwrap();
    let s = next_session();
    r.files.offered(&PEER, s, &big);
    assert!(r.files.answer(&r.view(38).token, true));
    r.files.stopped(&PEER, s, &[38; 16], Stopped::Withdrawn);
    // unpaired and paired again: the same file asks again
    r.files.peer_gone(&PEER);
    assert_eq!(
        r.files.offered(&PEER, next_session(), &big),
        Decision::Wait(WaitReason::Large)
    );
}
