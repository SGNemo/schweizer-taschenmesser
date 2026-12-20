use sha2::{Digest, Sha256};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use ureq::unversioned::resolver::DefaultResolver;
use ureq::unversioned::transport::{
    time::Duration as UreqDuration, Buffers, ConnectionDetails, Connector, DefaultConnector,
    NextTimeout, Transport,
};
use url::{Host, Url};

/// Bytes written so far and the expected total.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Progress {
    pub done: u64,
    pub total: u64,
}

#[derive(Debug)]
pub enum DownloadError {
    /// Only `https://` with a host name is accepted (and `http://` to loopback for tests).
    UnsupportedUrl,
    Http(String),
    Io(String),
    /// The finished file does not have the announced size or SHA-256; it was deleted.
    ChecksumMismatch {
        expected: String,
        actual: String,
    },
    SizeMismatch {
        expected: u64,
        actual: u64,
    },
    Cancelled,
}

impl std::fmt::Display for DownloadError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::UnsupportedUrl => write!(f, "unsupported url"),
            Self::Http(e) => write!(f, "http: {e}"),
            Self::Io(e) => write!(f, "io: {e}"),
            Self::ChecksumMismatch { .. } => write!(f, "checksum mismatch"),
            Self::SizeMismatch { .. } => write!(f, "size mismatch"),
            Self::Cancelled => write!(f, "cancelled"),
        }
    }
}

impl std::error::Error for DownloadError {}

fn part_path(dest: &Path) -> PathBuf {
    let mut name = dest
        .file_name()
        .map(|n| n.to_os_string())
        .unwrap_or_default();
    name.push(".part");
    dest.with_file_name(name)
}

fn hash_file(path: &Path) -> Result<String, DownloadError> {
    let mut file = File::open(path).map_err(|e| DownloadError::Io(e.to_string()))?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    loop {
        let n = file
            .read(&mut buf)
            .map_err(|e| DownloadError::Io(e.to_string()))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex(&hasher.finalize()))
}

/// Does the file at `path` still have the SHA-256 `expected` (hex, any case)? Reads the whole file;
/// used before a model is loaded (A5 of the launch review), so a file changed or damaged on disk
/// after its download check is not handed to llama.cpp.
pub fn file_matches_sha256(path: &Path, expected: &str) -> Result<bool, DownloadError> {
    Ok(hash_file(path)?.eq_ignore_ascii_case(expected.trim()))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Longest wait for the next byte (connect, answer, every read of the body): a server that stops
/// sending ends the download instead of holding the slot for ever.
pub const IDLE: Duration = Duration::from_secs(60);
/// Most redirects one download follows (Hugging Face sends one to its CDN).
const MAX_REDIRECTS: u32 = 5;

/// Parses `url` (no string prefixes: `https://localhost.evil.example` is a name like any other).
/// `https` with a host name, no user info, is the download; `http` only to this machine's loopback
/// address (tests and `llm-batch`). Returns whether it is the loopback case.
pub fn check_url(url: &str) -> Result<bool, DownloadError> {
    let parsed = Url::parse(url).map_err(|_| DownloadError::UnsupportedUrl)?;
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(DownloadError::UnsupportedUrl);
    }
    match (parsed.scheme(), parsed.host()) {
        ("https", Some(Host::Domain(name))) => {
            let name = name.trim_end_matches('.').to_ascii_lowercase();
            if name == "localhost" || name.ends_with(".localhost") || !name.contains('.') {
                Err(DownloadError::UnsupportedUrl)
            } else {
                Ok(false)
            }
        }
        ("http", Some(Host::Ipv4(ip))) if ip.is_loopback() => Ok(true),
        ("http", Some(Host::Ipv6(ip))) if ip.is_loopback() => Ok(true),
        ("http", Some(Host::Domain("localhost"))) => Ok(true),
        _ => Err(DownloadError::UnsupportedUrl),
    }
}

/// The agent of one download: redirects only to `https` (except the loopback case) and the idle
/// cap on every wait for input.
fn agent(local: bool) -> ureq::Agent {
    let config = ureq::Agent::config_builder()
        .timeout_global(None)
        .timeout_connect(Some(Duration::from_secs(30)))
        .timeout_recv_response(Some(IDLE))
        .https_only(!local)
        .max_redirects(MAX_REDIRECTS)
        .build();
    let connector = DefaultConnector::default().chain(IdleConnector);
    ureq::Agent::with_parts(config, connector, DefaultResolver::default())
}

/// Puts [`IdleCap`] over the transports the default connector makes (same as the downloader's
/// `net.rs`: ureq only has whole-body timeouts).
#[derive(Debug)]
struct IdleConnector;

impl Connector<Box<dyn Transport>> for IdleConnector {
    type Out = IdleCap;

    fn connect(
        &self,
        _details: &ConnectionDetails,
        chained: Option<Box<dyn Transport>>,
    ) -> Result<Option<IdleCap>, ureq::Error> {
        Ok(chained.map(IdleCap))
    }
}

/// A transport whose every wait ends after [`IDLE`] at the latest.
#[derive(Debug)]
struct IdleCap(Box<dyn Transport>);

fn capped(timeout: NextTimeout) -> NextTimeout {
    let idle = UreqDuration::from(IDLE);
    NextTimeout {
        after: if timeout.after < idle {
            timeout.after
        } else {
            idle
        },
        // Keeps `reason` and the per-read/per-write limits (ureq >= 3.6), which the inner transport applies.
        ..timeout
    }
}

impl Transport for IdleCap {
    fn buffers(&mut self) -> &mut dyn Buffers {
        self.0.buffers()
    }

    fn transmit_output(&mut self, amount: usize, timeout: NextTimeout) -> Result<(), ureq::Error> {
        self.0.transmit_output(amount, capped(timeout))
    }

    fn await_input(&mut self, timeout: NextTimeout) -> Result<bool, ureq::Error> {
        self.0.await_input(capped(timeout))
    }

    fn is_open(&mut self) -> bool {
        self.0.is_open()
    }

    fn is_tls(&self) -> bool {
        self.0.is_tls()
    }
}

/// Downloads `url` to `dest` (through `dest.part`, resumed with a `Range` request when a partial
/// file exists), checks the size and the SHA-256 and only then renames it. A file that does not
/// match is deleted, so a model that is on disk has always been verified.
///
/// `on_progress` is called at most every 256 KiB. The call returns `Cancelled` when `cancel` is set
/// (the partial file stays so the user can resume).
pub fn download_verified(
    url: &str,
    dest: &Path,
    expected_sha256: &str,
    expected_size: u64,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(Progress),
) -> Result<(), DownloadError> {
    let local = check_url(url)?;
    if let Some(dir) = dest.parent() {
        fs::create_dir_all(dir).map_err(|e| DownloadError::Io(e.to_string()))?;
    }
    let part = part_path(dest);
    let mut have = fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
    if have > expected_size {
        let _ = fs::remove_file(&part);
        have = 0;
    }

    if have < expected_size {
        let agent = agent(local);
        let mut request = agent.get(url);
        if have > 0 {
            request = request.header("Range", format!("bytes={have}-"));
        }
        let response = request
            .call()
            .map_err(|e| DownloadError::Http(e.to_string()))?;
        // 200 = the server ignored the Range header: start over.
        let append = have > 0 && response.status().as_u16() == 206;
        let mut file = OpenOptions::new()
            .create(true)
            .write(true)
            .append(append)
            .truncate(!append)
            .open(&part)
            .map_err(|e| DownloadError::Io(e.to_string()))?;
        let mut done = if append { have } else { 0 };
        let mut body = response.into_body().into_reader();
        let mut buf = vec![0u8; 256 * 1024];
        on_progress(Progress {
            done,
            total: expected_size,
        });
        loop {
            if cancel.load(Ordering::Relaxed) {
                return Err(DownloadError::Cancelled);
            }
            let n = body
                .read(&mut buf)
                .map_err(|e| DownloadError::Io(e.to_string()))?;
            if n == 0 {
                break;
            }
            // never more than announced: a server that sends on and on cannot fill the disk
            if done + n as u64 > expected_size {
                drop(file);
                let _ = fs::remove_file(&part);
                return Err(DownloadError::SizeMismatch {
                    expected: expected_size,
                    actual: done + n as u64,
                });
            }
            file.write_all(&buf[..n])
                .map_err(|e| DownloadError::Io(e.to_string()))?;
            done += n as u64;
            on_progress(Progress {
                done,
                total: expected_size,
            });
        }
        file.flush().map_err(|e| DownloadError::Io(e.to_string()))?;
    }

    let size = fs::metadata(&part)
        .map(|m| m.len())
        .map_err(|e| DownloadError::Io(e.to_string()))?;
    if size != expected_size {
        let _ = fs::remove_file(&part);
        return Err(DownloadError::SizeMismatch {
            expected: expected_size,
            actual: size,
        });
    }
    let actual = hash_file(&part)?;
    if !actual.eq_ignore_ascii_case(expected_sha256) {
        let _ = fs::remove_file(&part);
        return Err(DownloadError::ChecksumMismatch {
            expected: expected_sha256.to_lowercase(),
            actual,
        });
    }
    fs::rename(&part, dest).map_err(|e| DownloadError::Io(e.to_string()))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader};
    use std::net::TcpListener;
    use std::thread;

    /// A one-shot local HTTP server that honours `Range` and serves `body`.
    fn serve(body: Vec<u8>) -> (String, thread::JoinHandle<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!(
            "http://127.0.0.1:{}/model.gguf",
            listener.local_addr().unwrap().port()
        );
        let handle = thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut start = 0usize;
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                if line == "\r\n" || line.is_empty() {
                    break;
                }
                if let Some(v) = line.to_ascii_lowercase().strip_prefix("range: bytes=") {
                    start = v.trim().trim_end_matches('-').parse().unwrap();
                }
            }
            let (status, payload) = if start > 0 {
                ("206 Partial Content", &body[start..])
            } else {
                ("200 OK", &body[..])
            };
            let head = format!(
                "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                payload.len()
            );
            stream.write_all(head.as_bytes()).unwrap();
            stream.write_all(payload).unwrap();
        });
        (url, handle)
    }

    fn sha(bytes: &[u8]) -> String {
        hex(&Sha256::digest(bytes))
    }

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("nemo-llm-test-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn a_file_is_checked_against_its_checksum() {
        let dir = temp("matches");
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("m.gguf");
        fs::write(&file, b"model bytes").unwrap();
        let good = sha(b"model bytes");
        assert!(file_matches_sha256(&file, &good).unwrap());
        assert!(file_matches_sha256(&file, &format!(" {}\n", good.to_uppercase())).unwrap());
        fs::write(&file, b"model bytez").unwrap();
        assert!(!file_matches_sha256(&file, &good).unwrap());
        assert!(!file_matches_sha256(&file, "not a hash").unwrap());
        assert!(file_matches_sha256(&dir.join("missing.gguf"), &good).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn keeps_a_file_that_matches() {
        let body: Vec<u8> = (0..300_000u32).map(|i| (i % 251) as u8).collect();
        let (url, server) = serve(body.clone());
        let dest = temp("ok").join("m.gguf");
        let mut last = Progress { done: 0, total: 0 };
        download_verified(
            &url,
            &dest,
            &sha(&body),
            body.len() as u64,
            &AtomicBool::new(false),
            |p| last = p,
        )
        .unwrap();
        server.join().unwrap();
        assert_eq!(fs::read(&dest).unwrap(), body);
        assert_eq!(
            last,
            Progress {
                done: body.len() as u64,
                total: body.len() as u64
            }
        );
        assert!(!part_path(&dest).exists());
    }

    #[test]
    fn deletes_a_file_with_the_wrong_checksum() {
        let body = vec![7u8; 10_000];
        let (url, server) = serve(body.clone());
        let dest = temp("bad").join("m.gguf");
        let err = download_verified(
            &url,
            &dest,
            &sha(b"something else"),
            10_000,
            &AtomicBool::new(false),
            |_| {},
        )
        .unwrap_err();
        server.join().unwrap();
        assert!(matches!(err, DownloadError::ChecksumMismatch { .. }));
        assert!(!dest.exists() && !part_path(&dest).exists());
    }

    #[test]
    fn deletes_a_file_with_the_wrong_size() {
        let body = vec![1u8; 4_000];
        let (url, server) = serve(body.clone());
        let dest = temp("size").join("m.gguf");
        let err = download_verified(
            &url,
            &dest,
            &sha(&body),
            5_000,
            &AtomicBool::new(false),
            |_| {},
        )
        .unwrap_err();
        server.join().unwrap();
        assert!(matches!(
            err,
            DownloadError::SizeMismatch {
                expected: 5_000,
                actual: 4_000
            }
        ));
        assert!(!dest.exists() && !part_path(&dest).exists());
    }

    #[test]
    fn stops_writing_past_the_announced_size() {
        let body = vec![9u8; 10_000];
        let (url, server) = serve(body.clone());
        let dest = temp("over").join("m.gguf");
        let err = download_verified(
            &url,
            &dest,
            &sha(&body[..4_000]),
            4_000,
            &AtomicBool::new(false),
            |_| {},
        )
        .unwrap_err();
        server.join().unwrap();
        assert!(matches!(
            err,
            DownloadError::SizeMismatch {
                expected: 4_000,
                ..
            }
        ));
        assert!(!dest.exists() && !part_path(&dest).exists());
    }

    #[test]
    fn hosts_are_parsed_not_prefix_matched() {
        for ok in [
            "https://huggingface.co/a/b/resolve/x/m.gguf",
            "https://cdn-lfs.hf.co/x",
        ] {
            assert!(!check_url(ok).unwrap(), "{ok}");
        }
        for local in [
            "http://127.0.0.1:8080/m.gguf",
            "http://localhost:1/m",
            "http://[::1]:2/m",
        ] {
            assert!(check_url(local).unwrap(), "{local}");
        }
        for bad in [
            "http://localhost.evil.example/m.gguf",
            "http://127.0.0.1.evil.example/m.gguf",
            "http://example.org/m.gguf",
            "http://192.168.1.2/m.gguf",
            "https://user:pw@huggingface.co/m.gguf",
            "https://127.0.0.1/m.gguf",
            "https://localhost/m.gguf",
            "https://intranet/m.gguf",
            "ftp://huggingface.co/m.gguf",
            "file:///etc/passwd",
            "not a url",
        ] {
            assert!(
                matches!(check_url(bad), Err(DownloadError::UnsupportedUrl)),
                "{bad}"
            );
        }
    }

    #[test]
    fn resumes_a_partial_file() {
        let body: Vec<u8> = (0..120_000u32).map(|i| (i % 199) as u8).collect();
        let dest = temp("resume").join("m.gguf");
        fs::create_dir_all(dest.parent().unwrap()).unwrap();
        fs::write(part_path(&dest), &body[..50_000]).unwrap();
        let (url, server) = serve(body.clone());
        download_verified(
            &url,
            &dest,
            &sha(&body),
            body.len() as u64,
            &AtomicBool::new(false),
            |_| {},
        )
        .unwrap();
        server.join().unwrap();
        assert_eq!(fs::read(&dest).unwrap(), body);
    }

    #[test]
    fn refuses_plain_http_to_the_internet_and_stops_on_cancel() {
        let dest = temp("url").join("m.gguf");
        let no = AtomicBool::new(false);
        assert!(matches!(
            download_verified("http://example.org/m.gguf", &dest, "00", 1, &no, |_| {}),
            Err(DownloadError::UnsupportedUrl)
        ));
        let body = vec![3u8; 1_000_000];
        let (url, server) = serve(body.clone());
        let yes = AtomicBool::new(true);
        let err = download_verified(&url, &dest, &sha(&body), 1_000_000, &yes, |_| {}).unwrap_err();
        assert!(matches!(err, DownloadError::Cancelled));
        assert!(!dest.exists());
        drop(server); // the server thread ends when its connection closes
    }
}
