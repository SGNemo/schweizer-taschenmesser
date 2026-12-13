//! The app side: accepts connections from the native host, forwards each request to the app
//! (TypeScript decides what it means), and writes the reply back.
//!
//! Strict lockstep per connection. Bodies are never logged. Nothing is stored.

use crate::frame::{read_frame, write_frame, MAX_MESSAGE};
use crate::host::error_reply;
use crate::ipc::{connect, Endpoint, Listener, Stream};
use std::collections::HashMap;
use std::io;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::Duration;

/// How long the app may take to answer before the host gets an `internal` error.
pub const RESPONSE_TIMEOUT: Duration = Duration::from_secs(30);
/// More simultaneous hosts than this get `busy` (a browser runs one per profile and extension).
pub const MAX_CONNECTIONS: usize = 8;
/// A connection that sends nothing for this long is closed and gives its slot back. The host
/// reconnects on its next request, so a quiet browser profile notices nothing. It bounds each
/// wait for a read, not writes: a client that never reads its replies is not covered (only a
/// process of the same user can reach the channel).
pub const IDLE_TIMEOUT: Duration = Duration::from_secs(120);
/// How long one read of a connection beyond the limit may wait (the request it gets `busy` for).
const BUSY_WAIT: Duration = Duration::from_secs(2);
/// At most this many connections are being turned away at once; more are closed without a reply.
const MAX_TURNED_AWAY: usize = 4;

/// Connection limits of a server; `Limits::default()` is what the app uses.
#[derive(Clone, Copy, Debug)]
pub struct Limits {
    pub max_connections: usize,
    pub idle_timeout: Duration,
}

impl Default for Limits {
    fn default() -> Limits {
        Limits {
            max_connections: MAX_CONNECTIONS,
            idle_timeout: IDLE_TIMEOUT,
        }
    }
}

/// One request on its way to the app.
pub struct Forwarded {
    pub id: u64,
    /// The request JSON, already stamped with the browser-reported origin by the host.
    pub body: String,
}

type Forward = dyn Fn(Forwarded) -> bool + Send + Sync;

struct Shared {
    next_id: AtomicU64,
    pending: Mutex<HashMap<u64, mpsc::Sender<Vec<u8>>>>,
    stopped: AtomicBool,
    /// Set when another process took the channel while serving (X2); the loop has ended.
    taken: AtomicBool,
    connections: AtomicUsize,
    turned_away: AtomicUsize,
    limits: Limits,
    forward: Box<Forward>,
}

/// Cheap handle the app uses to answer a forwarded request from any thread.
#[derive(Clone)]
pub struct Responder(Arc<Shared>);

impl Responder {
    /// False when the request is unknown (answered already, timed out, or the host went away).
    pub fn respond(&self, id: u64, body: String) -> bool {
        let sender = self.0.pending.lock().ok().and_then(|mut p| p.remove(&id));
        sender.is_some_and(|tx| tx.send(body.into_bytes()).is_ok())
    }
}

pub struct Server {
    shared: Arc<Shared>,
    endpoint: Endpoint,
    thread: Option<JoinHandle<()>>,
}

impl Server {
    /// Binds the per-user channel and starts accepting. `forward` returns false when the app
    /// cannot take the request (the host then gets `internal`).
    pub fn start(
        endpoint: Endpoint,
        forward: impl Fn(Forwarded) -> bool + Send + Sync + 'static,
    ) -> io::Result<Server> {
        Server::start_with(endpoint, Limits::default(), forward)
    }

    /// `start` with other connection limits (tests).
    pub fn start_with(
        endpoint: Endpoint,
        limits: Limits,
        forward: impl Fn(Forwarded) -> bool + Send + Sync + 'static,
    ) -> io::Result<Server> {
        let listener = Listener::bind(&endpoint)?;
        let shared = Arc::new(Shared {
            next_id: AtomicU64::new(1),
            pending: Mutex::new(HashMap::new()),
            stopped: AtomicBool::new(false),
            taken: AtomicBool::new(false),
            connections: AtomicUsize::new(0),
            turned_away: AtomicUsize::new(0),
            limits,
            forward: Box::new(forward),
        });
        let accept_shared = Arc::clone(&shared);
        let thread = std::thread::Builder::new()
            .name("vault-bridge".into())
            .spawn(move || accept_loop(listener, accept_shared))?;
        Ok(Server {
            shared,
            endpoint,
            thread: Some(thread),
        })
    }

    /// True when the server stopped serving because another process holds the channel.
    pub fn taken(&self) -> bool {
        self.shared.taken.load(Ordering::SeqCst)
    }

    pub fn responder(&self) -> Responder {
        Responder(Arc::clone(&self.shared))
    }

    /// Stops accepting and answers nothing further. Idle connections end with their host.
    pub fn stop(&mut self) {
        self.shared.stopped.store(true, Ordering::SeqCst);
        // Wake the blocked accept with a throw-away connection – not when the loop has ended
        // already (the name may belong to someone else then).
        if !self.shared.taken.load(Ordering::SeqCst)
            && self.thread.as_ref().is_some_and(|t| !t.is_finished())
        {
            let _ = connect(&self.endpoint);
        }
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
        if let Ok(mut pending) = self.shared.pending.lock() {
            pending.clear(); // waiting connections get their timeout error at once
        }
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.stop();
    }
}

fn accept_loop(listener: Listener, shared: Arc<Shared>) {
    while !shared.stopped.load(Ordering::SeqCst) {
        let stream = match listener.accept() {
            Ok(stream) => stream,
            // Someone else holds the channel now (X2): stop instead of serving beside it.
            Err(e) if e.kind() == io::ErrorKind::AddrInUse => {
                shared.taken.store(true, Ordering::SeqCst);
                break;
            }
            Err(_) => {
                if shared.stopped.load(Ordering::SeqCst) {
                    break;
                }
                std::thread::sleep(Duration::from_millis(100));
                continue;
            }
        };
        if shared.stopped.load(Ordering::SeqCst) {
            break;
        }
        if shared.connections.fetch_add(1, Ordering::SeqCst) >= shared.limits.max_connections {
            shared.connections.fetch_sub(1, Ordering::SeqCst);
            turn_away(stream, &shared);
            continue;
        }
        let conn = Arc::clone(&shared);
        let spawned = std::thread::Builder::new()
            .name("vault-bridge-conn".into())
            .spawn(move || {
                let _ = serve(stream, &conn);
                conn.connections.fetch_sub(1, Ordering::SeqCst);
            });
        if spawned.is_err() {
            shared.connections.fetch_sub(1, Ordering::SeqCst);
        }
    }
}

/// All slots are taken: the host gets `busy` for its request instead of a silently closed
/// connection, then the connection closes. On its own thread with a short read timeout, so the
/// accept loop never waits for it; beyond `MAX_TURNED_AWAY` at once a connection is just closed.
fn turn_away(stream: Stream, shared: &Arc<Shared>) {
    if shared.turned_away.fetch_add(1, Ordering::SeqCst) >= MAX_TURNED_AWAY {
        shared.turned_away.fetch_sub(1, Ordering::SeqCst);
        return; // dropped: closes the connection
    }
    let conn = Arc::clone(shared);
    let spawned = std::thread::Builder::new()
        .name("vault-bridge-busy".into())
        .spawn(move || {
            let _ = answer_busy(stream, BUSY_WAIT);
            conn.turned_away.fetch_sub(1, Ordering::SeqCst);
        });
    if spawned.is_err() {
        shared.turned_away.fetch_sub(1, Ordering::SeqCst);
    }
}

fn answer_busy(mut stream: Stream, wait: Duration) -> io::Result<()> {
    stream.set_idle_timeout(wait)?;
    if let Some(frame) = read_frame(&mut stream, MAX_MESSAGE)? {
        let request = std::str::from_utf8(&frame)
            .map(request_id)
            .unwrap_or_default();
        write_frame(&mut stream, &error_reply(&request, "busy"), MAX_MESSAGE)?;
    }
    Ok(())
}

fn request_id(body: &str) -> String {
    serde_json::from_str::<serde_json::Value>(body)
        .ok()
        .and_then(|v| v.get("id").and_then(|i| i.as_str().map(str::to_owned)))
        .unwrap_or_default()
}

fn serve(mut stream: Stream, shared: &Shared) -> io::Result<()> {
    // Only the wait for the next request counts as idle; waiting for the app's reply does not.
    stream.set_idle_timeout(shared.limits.idle_timeout)?;
    while let Some(frame) = read_frame(&mut stream, MAX_MESSAGE)? {
        if shared.stopped.load(Ordering::SeqCst) {
            break;
        }
        let Ok(body) = String::from_utf8(frame) else {
            write_frame(&mut stream, &error_reply("", "bad-request"), MAX_MESSAGE)?;
            continue;
        };
        let id = shared.next_id.fetch_add(1, Ordering::SeqCst);
        let (tx, rx) = mpsc::channel();
        if let Ok(mut pending) = shared.pending.lock() {
            pending.insert(id, tx);
        }
        let request = request_id(&body);
        let reply = if (shared.forward)(Forwarded { id, body }) {
            rx.recv_timeout(RESPONSE_TIMEOUT).ok()
        } else {
            None
        };
        if reply.is_none() {
            if let Ok(mut pending) = shared.pending.lock() {
                pending.remove(&id);
            }
        }
        write_frame(
            &mut stream,
            &reply.unwrap_or_else(|| error_reply(&request, "internal")),
            MAX_MESSAGE,
        )?;
    }
    Ok(())
}
