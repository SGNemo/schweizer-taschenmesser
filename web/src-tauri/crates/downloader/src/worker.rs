use std::{
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    path::Path,
    sync::{
        atomic::{AtomicU8, Ordering},
        Arc,
    },
    thread,
    time::{Duration, Instant},
};

use sha2::{Digest, Sha256, Sha512};
use url::Url;

use crate::{
    job::{HashCheck, Job, State},
    manager::{has_room, Inner, REMOVE_DELETE, RUN},
    name::{file_name_from_disposition, unique_name},
    net,
};

const CHUNK: usize = 64 * 1024;
const REPORT_EVERY: Duration = Duration::from_millis(250);
const SAVE_EVERY: Duration = Duration::from_secs(2);

type Response = ureq::http::Response<ureq::Body>;

enum Outcome {
    Done,
    Stopped,
    Failed(&'static str),
}

/// Hex digest of a file: SHA-512 when `long`, else SHA-256.
pub(crate) fn hash_file(path: &Path, long: bool) -> Option<String> {
    let mut file = File::open(path).ok()?;
    let mut buf = vec![0u8; 1 << 20];
    if long {
        let mut h = Sha512::new();
        loop {
            let n = file.read(&mut buf).ok()?;
            if n == 0 {
                break;
            }
            h.update(&buf[..n]);
        }
        Some(hex(&h.finalize()))
    } else {
        let mut h = Sha256::new();
        loop {
            let n = file.read(&mut buf).ok()?;
            if n == 0 {
                break;
            }
            h.update(&buf[..n]);
        }
        Some(hex(&h.finalize()))
    }
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// `total` from a `Content-Range: bytes a-b/total` header (`None` for `*`).
fn range_total(value: &str) -> Option<u64> {
    value.rsplit('/').next()?.trim().parse().ok()
}

/// `a` from a `Content-Range: bytes a-b/total` header: where the sent part starts.
///
/// ```text
/// "bytes 100-199/200" → Some(100); "bytes */200" → None
/// ```
fn range_start(value: &str) -> Option<u64> {
    let rest = value.trim().strip_prefix("bytes")?.trim_start();
    rest.split('-').next()?.trim().parse().ok()
}

/// A write that failed because the volume is full (`ENOSPC`; Windows: disk full).
fn disk_full(e: &std::io::Error) -> bool {
    let code = e.raw_os_error();
    if cfg!(windows) {
        matches!(code, Some(39 | 112))
    } else {
        code == Some(28)
    }
}

/// The bytes per second this job may use now: its own limit, else an equal share of the global one.
fn rate_now(inner: &Inner, id: u64) -> u64 {
    let own = inner.limit_bps(id);
    let global = inner.global_bps.load(Ordering::Relaxed);
    if own > 0 {
        own
    } else if global > 0 {
        (global / inner.running().max(1) as u64).max(1)
    } else {
        0
    }
}

/// Entry point of a job's thread: downloads, then records the outcome in the job list.
pub(crate) fn run(inner: &Arc<Inner>, id: u64, stop: &Arc<AtomicU8>) {
    let outcome = download(inner, id, stop);
    // A removed job is already gone from the list, so these updates then change nothing.
    match outcome {
        Outcome::Done => {}
        Outcome::Stopped => inner.update(id, |j| {
            j.state = State::Paused;
            j.speed_bps = 0;
        }),
        Outcome::Failed(why) => inner.update(id, |j| {
            j.state = State::Failed;
            j.error = Some(why.into());
            j.speed_bps = 0;
        }),
    }
}

/// One download from the request to the finished file; an early `Err` is how it ended.
fn download(inner: &Arc<Inner>, id: u64, stop: &AtomicU8) -> Outcome {
    try_download(inner, id, stop).unwrap_or_else(|ended| ended)
}

fn try_download(inner: &Arc<Inner>, id: u64, stop: &AtomicU8) -> Result<Outcome, Outcome> {
    let job = inner.job(id).ok_or(Outcome::Stopped)?;
    if !job.dir.is_dir() {
        return Err(Outcome::Failed("io"));
    }
    let Answer {
        response,
        have,
        source,
    } = request(inner, id, &job)?;

    let append = have > 0;
    let total = if response.status().as_u16() == 206 {
        header(&response, "content-range").and_then(range_total)
    } else {
        header(&response, "content-length").and_then(|v| v.trim().parse().ok())
    };
    // A fresh start may take the server's file name (once; a partial file keeps its name).
    if !append {
        let wanted = header(&response, "content-disposition").and_then(file_name_from_disposition);
        if let Some(name) = wanted {
            take_server_name(inner, id, &job.dir, &name);
        }
    }
    inner.update(id, |j| {
        j.total = total;
        j.done = have;
        j.error = None;
    });
    let part = inner.job(id).ok_or(Outcome::Stopped)?.part_path();
    // Checked before the file is opened: a partial file stays as it is, to resume once there is room.
    if let Some(t) = total {
        if !has_room((inner.free_space)(&job.dir), t.saturating_sub(have)) {
            return Err(Outcome::Failed("space"));
        }
    }
    let file = OpenOptions::new()
        .create(true)
        .write(true)
        .append(append)
        .truncate(!append)
        .open(&part)
        .map_err(|_| Outcome::Failed("io"))?;

    let body = response.into_body().into_reader();
    receive(inner, id, stop, body, file, &part, &job.dir, have, total)?;
    Ok(finish(inner, id, &part, total, &source))
}

/// The server's answer a download starts from.
struct Answer {
    response: Response,
    /// Bytes of the partial file that stay (0: the file starts over).
    have: u64,
    /// The address after all redirects.
    source: Url,
}

fn header<'a>(response: &'a Response, name: &str) -> Option<&'a str> {
    response.headers().get(name).and_then(|v| v.to_str().ok())
}

/// Asks for the file, or for the rest of a partial one. Two tries: a 416 (the partial file is longer
/// than the file on the server) or a 206 that does not start where the partial file ends restarts from zero.
fn request(inner: &Inner, id: u64, job: &Job) -> Result<Answer, Outcome> {
    // The address with its credentials when they were given in this run (the job list has none).
    let start = Url::parse(&inner.request_url(id).unwrap_or(job.url.clone()))
        .map_err(|_| Outcome::Failed("url"))?;
    net::check_url_for(&start, inner.reach).map_err(|why| Outcome::Failed(why.code()))?;
    let mut retried = false;
    loop {
        let part = inner.job(id).ok_or(Outcome::Stopped)?.part_path();
        let have = fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
        let (response, source) = follow(inner.reach, &start, have)?;
        let usable = match response.status().as_u16() {
            200 => {
                return Ok(Answer {
                    response,
                    have: 0,
                    source,
                })
            }
            // appended at another offset the file would be corrupt and still pass the size check
            206 => header(&response, "content-range").and_then(range_start) == Some(have),
            416 => false,
            _ => return Err(Outcome::Failed("http")),
        };
        if usable {
            return Ok(Answer {
                response,
                have,
                source,
            });
        }
        if retried {
            return Err(Outcome::Failed("http"));
        }
        let _ = fs::remove_file(&part);
        retried = true;
    }
}

/// Follows redirects one hop at a time, each one checked again (DL4).
fn follow(reach: net::Reach, start: &Url, have: u64) -> Result<(Response, Url), Outcome> {
    let (agent, blocked) = net::agent(reach);
    let mut url = start.clone();
    let mut hops = 0;
    loop {
        let mut request = agent.get(url.as_str());
        if have > 0 {
            request = request.header("Range", format!("bytes={have}-"));
        }
        let response = request.call().map_err(|_| {
            Outcome::Failed(if blocked.load(Ordering::Relaxed) {
                "blocked"
            } else {
                "http"
            })
        })?;
        if !matches!(response.status().as_u16(), 301 | 302 | 303 | 307 | 308) {
            return Ok((response, url));
        }
        let location = header(&response, "location").ok_or(Outcome::Failed("http"))?;
        if hops >= net::MAX_REDIRECTS {
            return Err(Outcome::Failed("redirect"));
        }
        url =
            net::next_hop_for(&url, location, reach).map_err(|why| Outcome::Failed(why.code()))?;
        hops += 1;
    }
}

/// Renames the job to the name the server gave, made unique in its folder.
fn take_server_name(inner: &Inner, id: u64, dir: &Path, name: &str) {
    let current = inner.job(id).map(|j| j.file_name).unwrap_or_default();
    let _ = fs::remove_file(dir.join(format!("{current}.part")));
    let unique = unique_name(dir, name, &|n| inner.name_taken(dir, n, id));
    inner.update(id, |j| j.file_name = unique);
}

/// Writes the body to the partial file: speed limit, progress, stop and size checks.
#[allow(clippy::too_many_arguments)]
fn receive(
    inner: &Inner,
    id: u64,
    stop: &AtomicU8,
    mut body: impl Read,
    mut file: File,
    part: &Path,
    dir: &Path,
    already: u64,
    total: Option<u64>,
) -> Result<(), Outcome> {
    let mut buf = vec![0u8; CHUNK];
    let mut done = already;
    let mut window = Instant::now();
    let mut window_bytes: u64 = 0;
    let mut last_report = Instant::now();
    let mut last_save = Instant::now();
    let mut last_report_bytes = done;
    let mut rate = rate_now(inner, id);

    loop {
        if stop.load(Ordering::Relaxed) != RUN {
            let _ = file.flush();
            drop(file);
            cleanup_if_removed(stop, part);
            inner.update(id, |j| j.done = done);
            return Err(Outcome::Stopped);
        }
        let n = match body.read(&mut buf) {
            Ok(n) => n,
            Err(_) => {
                let _ = file.flush();
                return Err(Outcome::Failed("http"));
            }
        };
        if n == 0 {
            break;
        }
        if let Err(e) = file.write_all(&buf[..n]) {
            return Err(Outcome::Failed(if disk_full(&e) { "space" } else { "io" }));
        }
        done += n as u64;
        window_bytes += n as u64;
        // a server that sends more than it announced never fills the disk
        if total.is_some_and(|t| done > t) {
            drop(file);
            let _ = fs::remove_file(part);
            return Err(Outcome::Failed("size"));
        }

        if rate > 0 {
            let need = Duration::from_secs_f64(window_bytes as f64 / rate as f64);
            while window.elapsed() < need {
                if stop.load(Ordering::Relaxed) != RUN {
                    break;
                }
                thread::sleep(Duration::from_millis(20).min(need - window.elapsed()));
            }
        }
        if window.elapsed() >= Duration::from_secs(1) {
            window = Instant::now();
            window_bytes = 0;
        }

        if last_report.elapsed() >= REPORT_EVERY {
            let secs = last_report.elapsed().as_secs_f64().max(0.001);
            let speed = ((done - last_report_bytes) as f64 / secs) as u64;
            inner.update(id, |j| {
                j.done = done;
                j.speed_bps = speed;
            });
            inner.notify();
            last_report = Instant::now();
            last_report_bytes = done;
            // a changed limit counts from the next report on (not read for every chunk)
            rate = rate_now(inner, id);
            if last_save.elapsed() >= SAVE_EVERY {
                inner.persist();
                last_save = Instant::now();
                // a file of unknown size stops before the volume runs completely full
                if total.is_none() && !has_room((inner.free_space)(dir), 0) {
                    let _ = file.flush();
                    inner.update(id, |j| j.done = done);
                    return Err(Outcome::Failed("space"));
                }
            }
        }
    }
    let _ = file.flush();
    Ok(())
}

/// The file is complete: size, then checksum, then the final name (never over an existing file).
fn finish(inner: &Inner, id: u64, part: &Path, total: Option<u64>, source: &Url) -> Outcome {
    let size = fs::metadata(part).map(|m| m.len()).unwrap_or(0);
    if let Some(t) = total {
        if size != t {
            let _ = fs::remove_file(part);
            return Outcome::Failed("size");
        }
    }
    let sha256 = hash_file(part, false);
    let expected = inner.job(id).and_then(|j| j.expected_hash);
    let mut check = None;
    if let Some(exp) = &expected {
        let actual = if exp.len() == 128 {
            hash_file(part, true)
        } else {
            sha256.clone()
        };
        if actual.as_deref() != Some(exp.as_str()) {
            let _ = fs::remove_file(part);
            inner.update(id, |j| {
                j.sha256 = sha256.clone();
                j.hash_check = Some(HashCheck::Mismatch);
            });
            return Outcome::Failed("checksum");
        }
        check = Some(HashCheck::Match);
    }
    let Some(current) = inner.job(id) else {
        let _ = fs::remove_file(part);
        return Outcome::Stopped;
    };
    let final_name = if current.dir.join(&current.file_name).exists() {
        unique_name(&current.dir, &current.file_name, &|n| {
            inner.name_taken(&current.dir, n, id)
        })
    } else {
        current.file_name.clone()
    };
    let final_path = current.dir.join(&final_name);
    if fs::rename(part, &final_path).is_err() {
        return Outcome::Failed("io");
    }
    // Mark-of-the-Web like a browser download (DL3); a folder without streams (FAT32, a share)
    // keeps the file unmarked.
    let _ = file_names::mark_of_the_web(&final_path, Some(&net::host_url(source)));
    // the address with its credentials is no longer needed
    inner.forget_credentials(id);
    inner.update(id, |j| {
        j.file_name = final_name;
        j.state = State::Done;
        j.done = size;
        j.total = Some(size);
        j.speed_bps = 0;
        j.sha256 = sha256;
        j.hash_check = check;
    });
    Outcome::Done
}

/// A removed job with "delete data" takes its partial file with it.
fn cleanup_if_removed(stop: &AtomicU8, part: &Path) {
    if stop.load(Ordering::Relaxed) == REMOVE_DELETE {
        let _ = fs::remove_file(part);
    }
}

#[cfg(test)]
mod tests {
    use super::{range_start, range_total};

    #[test]
    fn content_range_start_and_total() {
        assert_eq!(range_start("bytes 100-199/200"), Some(100));
        assert_eq!(range_start(" bytes  0-9/10"), Some(0));
        assert_eq!(range_start("bytes */200"), None);
        assert_eq!(range_start("items 1-2/3"), None);
        assert_eq!(range_total("bytes 100-199/200"), Some(200));
        assert_eq!(range_total("bytes 100-199/*"), None);
    }
}
