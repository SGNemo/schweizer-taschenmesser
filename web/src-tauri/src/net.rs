//! The page's `fetch` (desktop and phone), in place of tauri-plugin-http. The page speaks the
//! plugin's protocol (`core/platform/tauri/netFetch.ts`): `net_fetch` starts a request, `net_fetch_send`
//! waits for the answer's head, `net_fetch_read_body` hands the body over chunk by chunk.
//!
//! What may be reached is decided here, not in the page (`crates/net-guard`): public internet
//! addresses only, checked after the name lookup and on every redirect. This device and the home
//! network only for an endpoint (host and port) the user allowed in a native question
//! (`net_allow`), which the page can ask for but never answer. Ollama on this device
//! (`localhost:11434`) is allowed from the start. Forbidden request headers of the fetch spec
//! (Origin, Host, Cookie, …) are dropped here whatever the page sends. Nothing is logged.

use std::collections::{HashMap, HashSet};
use std::net::ToSocketAddrs as _;
use std::path::PathBuf;
use std::str::FromStr as _;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use net_guard::reqwest::{self, header, Method};
use net_guard::url::{Host, Url};
use net_guard::Grants;
use serde::{Deserialize, Serialize};
use tauri::async_runtime::JoinHandle;
use tauri::ipc::InvokeBody;
use tauri::{AppHandle, Manager as _, Runtime, State};

const USER_AGENT: &str = concat!("Nemo/", env!("CARGO_PKG_VERSION"));
/// Ollama's default address on this device: allowed without a question.
const BUILT_IN: &[(&str, u16)] = &[("localhost", 11434), ("127.0.0.1", 11434), ("[::1]", 11434)];
/// At most this many questions per run of the app: a page cannot flood the screen with them.
const MAX_QUESTIONS: u32 = 3;
const FILE: &str = "net-endpoints.json";

type Sent = Result<reqwest::Response, String>;

struct Request {
    task: Option<JoinHandle<Sent>>,
    abort: tokio::task::AbortHandle,
}

#[derive(Default)]
pub struct Net {
    grants: Arc<Grants>,
    loaded: OnceLock<()>,
    next: AtomicU32,
    /// Requests until their head arrived: the task (until `net_fetch_send` takes it) and its abort.
    requests: Mutex<HashMap<u32, Request>>,
    bodies: Mutex<HashMap<u32, Arc<tokio::sync::Mutex<reqwest::Response>>>>,
    /// A question is on screen (one at a time).
    asking: AtomicBool,
    asked: AtomicU32,
    /// Endpoints the user said no to in this run: not asked again.
    refused: Mutex<HashSet<(String, u16)>>,
}

impl Net {
    /// The grants, read from disk on first use.
    fn grants<R: Runtime>(&self, app: &AppHandle<R>) -> Arc<Grants> {
        self.loaded.get_or_init(|| {
            for (h, p) in BUILT_IN {
                self.grants.add(h, *p);
            }
            let saved = file(app)
                .and_then(|f| std::fs::read(f).ok())
                .and_then(|b| serde_json::from_slice::<Vec<(String, u16)>>(&b).ok())
                .unwrap_or_default();
            for (h, p) in saved {
                self.grants.add(&h, p);
            }
        });
        self.grants.clone()
    }

    fn id(&self) -> u32 {
        self.next.fetch_add(1, Ordering::Relaxed).wrapping_add(1)
    }

    fn track(&self, task: JoinHandle<Sent>) -> Result<u32, String> {
        let id = self.id();
        let abort = task.inner().abort_handle();
        let req = Request {
            task: Some(task),
            abort,
        };
        self.requests
            .lock()
            .map_err(|_| "internal")?
            .insert(id, req);
        Ok(id)
    }

    fn cancel(&self, rid: u32) -> Result<(), String> {
        if let Some(req) = self.requests.lock().map_err(|_| "internal")?.remove(&rid) {
            req.abort.abort();
        }
        Ok(())
    }

    /// Waits for a request's head; the entry (with its abort) stays while it is awaited.
    async fn head(&self, rid: u32) -> Sent {
        let task = self
            .requests
            .lock()
            .map_err(|_| "internal")?
            .get_mut(&rid)
            .and_then(|r| r.task.take())
            .ok_or("Request cancelled")?;
        let joined = task.await;
        self.requests.lock().map_err(|_| "internal")?.remove(&rid);
        joined.map_err(|_| "Request cancelled")?
    }
}

/// `<data folder>/net-endpoints.json` (the portable folder next to the exe where there is one).
fn file<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    #[cfg(desktop)]
    if let Some(dir) = std::env::current_exe()
        .ok()
        .and_then(|exe| crate::portable::data_dir(&exe, &app.config().identifier))
    {
        return Some(dir.join(FILE));
    }
    app.path().app_local_data_dir().ok().map(|d| d.join(FILE))
}

fn save<R: Runtime>(app: &AppHandle<R>, grants: &Grants) -> Result<(), String> {
    let path = file(app).ok_or("io")?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|_| "io")?;
    }
    let own: Vec<(String, u16)> = grants
        .list()
        .into_iter()
        .filter(|(h, p)| !BUILT_IN.iter().any(|(bh, bp)| bh == h && bp == p))
        .collect();
    let json = serde_json::to_vec(&own).map_err(|_| "internal")?;
    std::fs::write(path, json).map_err(|_| "io".to_owned())
}

/// "Alle Daten löschen": every allowance the user gave is forgotten.
pub fn wipe<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    if let Some(net) = app.try_state::<Net>() {
        net.grants(app).reset(BUILT_IN);
    }
    match file(app) {
        Some(path) => crate::device_wipe::remove_file(&path),
        None => Ok(()),
    }
}

/// Options the page sends in the `client-config` IPC header (the plugin's format; `proxy` and
/// `danger` are not read).
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ClientConfig {
    method: String,
    url: Url,
    headers: Vec<(String, String)>,
    connect_timeout: Option<u64>,
    max_redirections: Option<usize>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchResponse {
    status: u16,
    status_text: String,
    headers: Vec<(String, String)>,
    url: String,
    rid: u32,
}

/// Forbidden request headers of the fetch spec: a page never sets them.
fn forbidden(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    matches!(
        n.as_str(),
        "accept-charset"
            | "accept-encoding"
            | "access-control-request-headers"
            | "access-control-request-method"
            | "connection"
            | "content-length"
            | "cookie"
            | "cookie2"
            | "date"
            | "dnt"
            | "expect"
            | "host"
            | "keep-alive"
            | "origin"
            | "referer"
            | "set-cookie"
            | "te"
            | "trailer"
            | "transfer-encoding"
            | "upgrade"
            | "via"
    ) || n.starts_with("proxy-")
        || n.starts_with("sec-")
}

// Header values are byte strings: one char per byte, as `Headers` in the page has them.
fn to_byte_string(value: &header::HeaderValue) -> String {
    value.as_bytes().iter().map(|&b| b as char).collect()
}

fn header_value(value: &str) -> Result<header::HeaderValue, String> {
    let bytes = value
        .chars()
        .map(|c| u8::try_from(c).ok())
        .collect::<Option<Vec<u8>>>();
    match bytes {
        Some(b) => header::HeaderValue::from_bytes(&b),
        None => header::HeaderValue::from_str(value),
    }
    .map_err(|_| "header".to_owned())
}

fn headers_of(raw: Vec<(String, String)>) -> Result<header::HeaderMap, String> {
    let mut headers = header::HeaderMap::new();
    for (name, value) in raw {
        if forbidden(&name) {
            continue;
        }
        let name = header::HeaderName::from_str(&name).map_err(|_| "header")?;
        headers.append(name, header_value(&value)?);
    }
    Ok(headers)
}

/// Short codes the page can act on; nothing of the address or the server's text.
fn code(error: &reqwest::Error) -> String {
    match net_guard::refused(error) {
        Some(r) => r.to_string(),
        None if error.is_timeout() => "timeout".into(),
        None => "network".into(),
    }
}

/// Starts a request; the answer comes with `net_fetch_send`. Refused at once: `scheme`, `blocked`.
#[tauri::command]
pub async fn net_fetch(
    app: AppHandle,
    state: State<'_, Net>,
    request: tauri::ipc::Request<'_>,
) -> Result<u32, String> {
    let raw = request
        .headers()
        .get("client-config")
        .ok_or("config")?
        .as_bytes()
        .to_vec();
    let decoded: Vec<u8> = percent_encoding::percent_decode(&raw).collect();
    let config: ClientConfig = serde_json::from_slice(&decoded).map_err(|_| "config")?;
    // Android and the postMessage fallback deliver the body as a JSON array of numbers
    let body = match request.body() {
        InvokeBody::Raw(data) => data.clone(),
        InvokeBody::Json(data) => Vec::<u8>::deserialize(data).map_err(|_| "body")?,
    };
    let grants = state.grants(&app);
    net_guard::check(&config.url, &grants).map_err(|e| e.to_string())?;
    let method = Method::from_bytes(config.method.as_bytes()).map_err(|_| "method")?;
    // forbidden methods of the fetch spec
    if matches!(method.as_str(), "CONNECT" | "TRACE" | "TRACK") {
        return Err("method".into());
    }
    let mut headers = headers_of(config.headers)?;
    if body.is_empty() && matches!(method, Method::POST | Method::PUT) {
        headers.insert(
            header::CONTENT_LENGTH,
            header::HeaderValue::from_static("0"),
        );
    }
    if headers.contains_key(header::RANGE) {
        // fetch spec: a range request asks for the bytes as they are stored
        headers.insert(
            header::ACCEPT_ENCODING,
            header::HeaderValue::from_static("identity"),
        );
    }
    if !headers.contains_key(header::USER_AGENT) {
        headers.insert(
            header::USER_AGENT,
            header::HeaderValue::from_static(USER_AGENT),
        );
    }
    let client = net_guard::client(
        grants,
        config.max_redirections,
        config.connect_timeout.map(Duration::from_millis),
    )
    .map_err(|_| "internal")?;
    let mut builder = client.request(method, config.url).headers(headers);
    if !body.is_empty() {
        builder = builder.body(body);
    }
    let task =
        tauri::async_runtime::spawn(async move { builder.send().await.map_err(|e| code(&e)) });
    state.track(task)
}

/// Stops a request that has not answered yet, also while `net_fetch_send` waits for it (that call
/// then fails with `Request cancelled`).
#[tauri::command]
pub fn net_fetch_cancel(state: State<'_, Net>, rid: u32) -> Result<(), String> {
    state.cancel(rid)
}

/// Waits for the answer's head; the body stays here under the returned `rid`.
#[tauri::command]
pub async fn net_fetch_send(state: State<'_, Net>, rid: u32) -> Result<FetchResponse, String> {
    let res = state.head(rid).await?;
    let status = res.status();
    let url = res.url().to_string();
    let headers = res
        .headers()
        .iter()
        .map(|(k, v)| (k.as_str().to_owned(), to_byte_string(v)))
        .collect();
    let body = state.id();
    state
        .bodies
        .lock()
        .map_err(|_| "internal")?
        .insert(body, Arc::new(tokio::sync::Mutex::new(res)));
    Ok(FetchResponse {
        status: status.as_u16(),
        status_text: status.canonical_reason().unwrap_or_default().to_owned(),
        headers,
        url,
        rid: body,
    })
}

/// The next chunk of a body, with one byte appended: 0 = more follows, a lone 1 = the end.
#[tauri::command]
pub async fn net_fetch_read_body(
    state: State<'_, Net>,
    rid: u32,
) -> Result<tauri::ipc::Response, String> {
    let res = state
        .bodies
        .lock()
        .map_err(|_| "internal")?
        .get(&rid)
        .cloned()
        .ok_or("body")?;
    let chunk = res.lock().await.chunk().await;
    match chunk {
        Ok(Some(bytes)) => {
            let mut out = bytes.to_vec();
            out.push(0);
            Ok(tauri::ipc::Response::new(out))
        }
        Ok(None) => {
            state.bodies.lock().map_err(|_| "internal")?.remove(&rid);
            Ok(tauri::ipc::Response::new(vec![1]))
        }
        Err(e) => {
            state.bodies.lock().map_err(|_| "internal")?.remove(&rid);
            Err(code(&e))
        }
    }
}

/// Drops a body the page does not read to the end.
#[tauri::command]
pub fn net_fetch_cancel_body(state: State<'_, Net>, rid: u32) -> Result<(), String> {
    state.bodies.lock().map_err(|_| "internal")?.remove(&rid);
    Ok(())
}

/// Where a refused endpoint is: this device, or the home network.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Place {
    ThisDevice,
    HomeNetwork,
}

/// Where `url` points, if it is an endpoint the user could allow (blocking: a name is looked up).
fn place(url: &Url) -> Option<Place> {
    let of = |ip: std::net::IpAddr| {
        if net_guard::is_public_ip(ip) {
            None
        } else if net_guard::is_this_device(ip) {
            Some(Place::ThisDevice)
        } else {
            Some(Place::HomeNetwork)
        }
    };
    if !matches!(url.scheme(), "http" | "https") {
        return None;
    }
    match url.host()? {
        Host::Ipv4(ip) => of(ip.into()),
        Host::Ipv6(ip) => of(ip.into()),
        Host::Domain(name) => {
            if net_guard::is_localhost(name) {
                return Some(Place::ThisDevice);
            }
            let name = name.trim_end_matches('.').to_ascii_lowercase();
            let port = url.port_or_known_default()?;
            let found: Vec<_> = (name.as_str(), port).to_socket_addrs().ok()?.collect();
            // a name of the home network answers with its addresses only; of these, the resolver
            // keeps the home-network ones (this device only under `localhost`)
            let private: Vec<_> = found.iter().filter_map(|a| of(a.ip())).collect();
            if private.is_empty() || private.len() != found.len() {
                return None;
            }
            private
                .contains(&Place::HomeNetwork)
                .then_some(Place::HomeNetwork)
        }
    }
}

/// The Local API's default port (`DEFAULT_PORT` in `web/src/core/localapi/config.ts`).
const LOCAL_API_PORT: u16 = 47631;
/// The Spotify sign-in redirect (`SPOTIFY_REDIRECT_PORT` in `web/src/connectors/spotify/index.ts`).
const SPOTIFY_REDIRECT_PORT: u16 = 38417;

/// Ports of Nemo's own listeners on this device: the Local API (its default and the running one)
/// and the Spotify sign-in redirect. The page has no business with them. (The LAN hub listens on
/// a home-network address; pairing by QR and PC confirmation guards it.)
fn own_ports(app: &AppHandle) -> Vec<u16> {
    let mut ports = vec![LOCAL_API_PORT, SPOTIFY_REDIRECT_PORT];
    #[cfg(desktop)]
    if let Some(p) = app.state::<crate::local_api::LocalApi>().running_port() {
        ports.push(p);
    }
    #[cfg(not(desktop))]
    let _ = app;
    ports
}

/// The question's texts: title, text, allow, cancel.
fn question(
    german: bool,
    place: Place,
    host: &str,
    port: u16,
) -> (&'static str, String, &'static str, &'static str) {
    match (german, place) {
        (true, p) => (
            if p == Place::ThisDevice {
                "Verbindung zu diesem Gerät erlauben?"
            } else {
                "Verbindung ins lokale Netzwerk erlauben?"
            },
            format!(
                "Nemo möchte {host}:{port} erreichen ({}).\n\nErlaube das nur, wenn du diese Adresse selbst in Nemo eingetragen hast, zum Beispiel als Sync-Server oder für Ollama. Die Erlaubnis gilt nur für diese Adresse mit diesem Port.",
                if p == Place::ThisDevice {
                    "ein Dienst auf diesem Gerät"
                } else {
                    "ein Gerät in deinem lokalen Netzwerk"
                }
            ),
            "Erlauben",
            "Nicht erlauben",
        ),
        (false, p) => (
            if p == Place::ThisDevice {
                "Allow a connection to this device?"
            } else {
                "Allow a connection to your local network?"
            },
            format!(
                "Nemo wants to reach {host}:{port} ({}).\n\nOnly allow this if you entered this address in Nemo yourself, for example as your sync server or for Ollama. The permission covers only this address with this port.",
                if p == Place::ThisDevice {
                    "a service on this device"
                } else {
                    "a device on your local network"
                }
            ),
            "Allow",
            "Don’t allow",
        ),
    }
}

const NOT_OFFERED: &str = "not-offered";

/// The page's request to `url` was refused (`blocked`): asks the user natively whether Nemo may
/// reach this host and port. The page cannot answer it. The outcome:
/// - `allowed`: the user allowed it now (the page sends the request again);
/// - `refused`: the user said no, now or earlier in this run (asked again at the next start);
/// - `busy`: another question is open (the page may try again later);
/// - `not-offered`: no question for this address: already allowed (a retry would be refused again,
///   e.g. by a redirect hop, and send the body twice), an internet address, Nemo's own listener, or
///   past the questions of this run.
#[tauri::command(async)]
pub fn net_allow(
    app: AppHandle,
    state: State<'_, Net>,
    url: String,
    lang: Option<String>,
) -> Result<&'static str, String> {
    let url = Url::parse(&url).map_err(|_| "url")?;
    let (host, port) = net_guard::endpoint(&url).ok_or("url")?;
    let grants = state.grants(&app);
    if grants.contains(&host, port) {
        return Ok(NOT_OFFERED);
    }
    let Some(place) = place(&url) else {
        return Ok(NOT_OFFERED);
    };
    // Nemo's own listeners on this device are never offered (Local API, sign-in redirect)
    if place == Place::ThisDevice && own_ports(&app).contains(&port) {
        return Ok(NOT_OFFERED);
    }
    let key = (host.clone(), port);
    if state.refused.lock().map_err(|_| "internal")?.contains(&key) {
        return Ok("refused");
    }
    if state.asking.swap(true, Ordering::SeqCst) {
        return Ok("busy");
    }
    struct Release<'a>(&'a AtomicBool);
    impl Drop for Release<'_> {
        fn drop(&mut self) {
            self.0.store(false, Ordering::SeqCst);
        }
    }
    let _release = Release(&state.asking);
    if state.asked.fetch_add(1, Ordering::SeqCst) >= MAX_QUESTIONS {
        return Ok(NOT_OFFERED);
    }
    let german = lang.is_some_and(|l| {
        let l = l.to_ascii_lowercase();
        l == "de" || l.starts_with("de-")
    });
    let (title, text, allow, cancel) = question(german, place, &host, port);
    if !ask(&app, title, text, allow, cancel) {
        state.refused.lock().map_err(|_| "internal")?.insert(key);
        return Ok("refused");
    }
    grants.add(&host, port);
    save(&app, &grants)?;
    Ok("allowed")
}

#[cfg(desktop)]
fn ask(app: &AppHandle, title: &str, text: String, allow: &str, cancel: &str) -> bool {
    crate::native_ask::ask(app, title, text, false, allow, cancel)
}

/// The phone: the dialog plugin with [allow, cancel]; only the exact allow button counts (Back
/// and closing are a no, as in `native_ask`).
#[cfg(mobile)]
fn ask(app: &AppHandle, title: &str, text: String, allow: &str, cancel: &str) -> bool {
    use tauri_plugin_dialog::{
        DialogExt as _, MessageDialogButtons, MessageDialogKind, MessageDialogResult,
    };
    let answer = app
        .dialog()
        .message(text)
        .title(title)
        .kind(MessageDialogKind::Info)
        .buttons(MessageDialogButtons::OkCancelCustom(
            allow.into(),
            cancel.into(),
        ))
        .blocking_show_with_result();
    matches!(answer, MessageDialogResult::Custom(a) if a == allow)
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_request_can_be_cancelled_while_its_head_is_awaited() {
        let net = std::sync::Arc::new(super::Net::default());
        let rid = net
            .track(tauri::async_runtime::spawn(std::future::pending()))
            .unwrap();
        let waiting = net.clone();
        let head = tauri::async_runtime::spawn(async move { waiting.head(rid).await.err() });
        std::thread::sleep(std::time::Duration::from_millis(50));
        net.cancel(rid).unwrap();
        let err = tauri::async_runtime::block_on(head).unwrap();
        assert_eq!(err.as_deref(), Some("Request cancelled"));
        assert!(net.requests.lock().unwrap().is_empty());
    }

    use super::*;

    #[test]
    fn forbidden_headers_never_leave() {
        let headers = headers_of(vec![
            ("Origin".into(), "".into()),
            ("Host".into(), "fritz.box".into()),
            ("Cookie".into(), "a=b".into()),
            ("Sec-Fetch-Site".into(), "none".into()),
            ("Proxy-Authorization".into(), "x".into()),
            ("Authorization".into(), "Bearer t".into()),
            ("Range".into(), "bytes=0-9".into()),
        ])
        .unwrap();
        let names: Vec<_> = headers.keys().map(|k| k.as_str().to_owned()).collect();
        assert_eq!(names, ["authorization", "range"]);
    }

    #[test]
    fn header_values_keep_their_bytes() {
        let v = header_value("caf\u{e9}").unwrap();
        assert_eq!(v.as_bytes(), b"caf\xe9");
        assert_eq!(to_byte_string(&v), "caf\u{e9}");
    }

    #[test]
    fn the_question_names_the_place_host_and_port() {
        let (title, text, allow, cancel) = question(true, Place::HomeNetwork, "192.168.1.10", 8787);
        assert_eq!(title, "Verbindung ins lokale Netzwerk erlauben?");
        assert!(text.contains("192.168.1.10:8787") && text.contains("in deinem lokalen Netzwerk"));
        assert_eq!((allow, cancel), ("Erlauben", "Nicht erlauben"));
        let (title, text, ..) = question(false, Place::ThisDevice, "localhost", 1234);
        assert_eq!(title, "Allow a connection to this device?");
        assert!(text.contains("localhost:1234"));
    }

    #[test]
    fn only_home_network_and_this_device_can_be_allowed() {
        let p = |s: &str| place(&Url::parse(s).unwrap());
        assert_eq!(p("http://192.168.1.10:8787/"), Some(Place::HomeNetwork));
        assert_eq!(p("http://[fd00::1]:80/"), Some(Place::HomeNetwork));
        assert_eq!(p("http://127.0.0.1:1234/"), Some(Place::ThisDevice));
        assert_eq!(p("http://localhost:1234/"), Some(Place::ThisDevice));
        assert_eq!(p("http://x.localhost/"), Some(Place::ThisDevice));
        assert_eq!(p("http://0.0.0.0:47631/"), Some(Place::ThisDevice));
        assert_eq!(p("http://[::ffff:127.0.0.1]:1/"), Some(Place::ThisDevice));
        assert_eq!(p("https://1.1.1.1/"), None);
        assert_eq!(p("ftp://192.168.1.10/"), None);
    }
}
