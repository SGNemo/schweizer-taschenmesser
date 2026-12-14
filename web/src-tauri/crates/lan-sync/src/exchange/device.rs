//! Device exchange, the device's files (package 2b-2): one worker thread per exchange session that
//! takes the PC's file events off the reader thread (whose `on_event` must not block), writes
//! received files into this device's [`DiskFiles`], answers offers within the limits, streams this
//! device's queued files, and **pings while a transfer runs** – the hub's idle timer counts only
//! frames from this side, so a long PC → phone file would otherwise be closed half-way.
//!
//! The shell builds the [`Feed`] before it opens the session (its `on_event` hands file events
//! to it), then [`DeviceFiles::start`]s the worker with the open session. The worker ends with the
//! session (`Closed`, `stop`, or a dropped session); what was running is paused (in) or queued
//! again (out) in the store. Nothing is logged.

use super::store::{next_session, Decision, DiskFiles, SendOutcome, Session, Stopped};
use super::wire::MAX_CHUNK;
use crate::exchange_client::{Event, ExchangeSession};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

/// How often the worker pings while a transfer runs (the hub closes after 120 s of silence).
pub const PING_EVERY: Duration = Duration::from_secs(30);
/// How long the worker waits for an event when nothing streams.
const IDLE_WAIT: Duration = Duration::from_millis(200);
/// Chunks of this device's file sent before the worker looks at its events again.
const CHUNKS_PER_TURN: usize = 16;

enum Msg {
    Event(Event),
    /// Something was queued or withdrawn: look at the queue now.
    Kick,
}

/// The `on_event` side: hands file events to the worker without blocking.
#[derive(Clone)]
pub struct Feed(Sender<Msg>);

impl Feed {
    /// Takes a file event (and `Closed`) for the worker. `false`: not one of its events (items
    /// and acks stay with the caller).
    pub fn event(&self, event: &Event) -> bool {
        let mine = matches!(
            event,
            Event::Offer(_)
                | Event::BadOffer(..)
                | Event::Accept(..)
                | Event::Wait(..)
                | Event::Refuse(..)
                | Event::Chunk(..)
                | Event::End(_)
                | Event::Result(..)
                | Event::Cancel(_)
                | Event::Closed(_)
        );
        if mine {
            let _ = self.0.send(Msg::Event(event.clone()));
        }
        mine && !matches!(event, Event::Closed(_))
    }
}

/// The worker's other end, held until the session is open.
pub struct Pending(Receiver<Msg>);

/// A feed for `on_event` and its pending worker end.
pub fn feed() -> (Feed, Pending) {
    let (tx, rx) = channel();
    (Feed(tx), Pending(rx))
}

/// The running worker of one session.
pub struct DeviceFiles {
    kick: Sender<Msg>,
    stop: Arc<AtomicBool>,
    worker: Option<JoinHandle<()>>,
}

impl std::fmt::Debug for DeviceFiles {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("DeviceFiles(..)")
    }
}

impl DeviceFiles {
    /// Starts the worker for an open session with the hub `hub` (its key).
    pub fn start(
        session: Arc<ExchangeSession>,
        files: Arc<DiskFiles>,
        hub: [u8; 32],
        feed: &Feed,
        pending: Pending,
    ) -> Option<DeviceFiles> {
        Self::start_with(session, files, hub, feed, pending, PING_EVERY)
    }

    /// As [`start`](Self::start) with another ping interval (tests).
    pub fn start_with(
        session: Arc<ExchangeSession>,
        files: Arc<DiskFiles>,
        hub: [u8; 32],
        feed: &Feed,
        pending: Pending,
        ping_every: Duration,
    ) -> Option<DeviceFiles> {
        let stop = Arc::new(AtomicBool::new(false));
        let worker = {
            let stop = stop.clone();
            std::thread::Builder::new()
                .name("lan-exchange-files".into())
                .spawn(move || {
                    let mut w = Worker {
                        s: session,
                        f: files,
                        hub,
                        session: next_session(),
                        ping_every,
                        last_ping: Instant::now(),
                        incoming: None,
                        asking: Vec::new(),
                        held: Vec::new(),
                        mine: None,
                        sending: None,
                        waiting_out: Vec::new(),
                        ended: Vec::new(),
                        skip: Vec::new(),
                        buf: vec![0u8; MAX_CHUNK],
                    };
                    w.run(&pending.0, &stop);
                })
                .ok()?
        };
        Some(DeviceFiles {
            kick: feed.0.clone(),
            stop,
            worker: Some(worker),
        })
    }

    /// Something was queued or withdrawn: offer or cancel now, not at the next event.
    pub fn kick(&self) {
        let _ = self.kick.send(Msg::Kick);
    }

    /// Ends the worker (the session is closing); waits for it.
    pub fn stop(mut self) {
        self.halt();
    }

    fn halt(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        let _ = self.kick.send(Msg::Kick);
        if let Some(h) = self.worker.take() {
            let _ = h.join();
        }
    }
}

impl Drop for DeviceFiles {
    fn drop(&mut self) {
        self.halt();
    }
}

struct Worker {
    s: Arc<ExchangeSession>,
    f: Arc<DiskFiles>,
    hub: [u8; 32],
    session: Session,
    ping_every: Duration,
    last_ping: Instant,
    /// The PC's file this device accepted.
    incoming: Option<[u8; 16]>,
    /// PC offers that wait for this device's user.
    asking: Vec<[u8; 16]>,
    /// Accepts held until the incoming file ended (one PC file at a time).
    held: Vec<([u8; 16], u64)>,
    /// This device's offer the PC has not answered.
    mine: Option<[u8; 16]>,
    /// This device's file that streams: id and the next offset.
    sending: Option<([u8; 16], u64)>,
    /// This device's files that wait for the PC's user.
    waiting_out: Vec<[u8; 16]>,
    /// This device's files whose `end` is out: the PC's `result` follows (another offer of this
    /// device may be unanswered meanwhile – the crossing the client's guard allows).
    ended: Vec<[u8; 16]>,
    /// This device's files this session is done with.
    skip: Vec<[u8; 16]>,
    buf: Vec<u8>,
}

impl Worker {
    fn run(&mut self, rx: &Receiver<Msg>, stop: &AtomicBool) {
        loop {
            if stop.load(Ordering::SeqCst) || self.s.is_over() {
                break;
            }
            let wait = if self.sending.is_some() {
                Duration::ZERO
            } else {
                IDLE_WAIT
            };
            match rx.recv_timeout(wait) {
                Ok(msg) => {
                    if !self.on(msg) {
                        break;
                    }
                    // what else is there already, without waiting
                    let mut more = true;
                    for _ in 0..64 {
                        match rx.try_recv() {
                            Ok(msg) => {
                                if !self.on(msg) {
                                    more = false;
                                    break;
                                }
                            }
                            Err(_) => break,
                        }
                    }
                    if !more {
                        break;
                    }
                }
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => break,
            }
            if !self.turn() {
                break;
            }
        }
        self.leave();
    }

    /// One event; `false` when the session is over.
    fn on(&mut self, msg: Msg) -> bool {
        let Msg::Event(event) = msg else {
            return true;
        };
        let (f, hub, sess) = (self.f.clone(), self.hub, self.session);
        match event {
            Event::Offer(offer) => match f.offered(&hub, sess, &offer) {
                Decision::Accept { from } => self.accept(*offer.id(), from),
                Decision::Wait(reason) => {
                    if self.s.wait(offer.id(), reason).is_ok() {
                        self.asking.push(*offer.id());
                    }
                }
                Decision::Refuse(code) => {
                    let _ = self.s.refuse(offer.id(), code);
                }
            },
            Event::BadOffer(id, code) => {
                let _ = self.s.refuse(&id, code);
            }
            Event::Chunk(id, offset, bytes) => {
                if self.incoming == Some(id) {
                    if let Err(code) = f.write(&hub, sess, &id, offset, &bytes.0) {
                        let _ = self.s.result(&id, code);
                        self.incoming = None;
                        self.release();
                    }
                }
            }
            Event::End(id) => {
                if self.incoming == Some(id) {
                    let code = f.finish(&hub, sess, &id);
                    let _ = self.s.result(&id, code);
                    self.incoming = None;
                    self.release();
                }
            }
            Event::Cancel(id) => {
                if self.incoming == Some(id) {
                    f.stopped(&hub, sess, &id, Stopped::Cancelled);
                    self.incoming = None;
                    self.release();
                } else if let Some(i) = self.asking.iter().position(|a| *a == id) {
                    self.asking.remove(i);
                    f.stopped(&hub, sess, &id, Stopped::Withdrawn);
                } else if let Some(i) = self.held.iter().position(|(a, _)| *a == id) {
                    self.held.remove(i);
                    f.stopped(&hub, sess, &id, Stopped::Cancelled);
                } else if self.own(&id) {
                    self.forget_own(&id);
                    f.sent(&hub, sess, &id, SendOutcome::Cancelled);
                }
            }
            Event::Accept(id, from) => {
                if self.own(&id) {
                    self.forget_own(&id);
                    self.sending = Some((id, from));
                }
            }
            Event::Wait(id, reason) => {
                if self.mine == Some(id) {
                    self.mine = None;
                    self.waiting_out.push(id);
                    f.sent(&hub, sess, &id, SendOutcome::Waiting(reason));
                }
            }
            Event::Refuse(id, code) => {
                if self.own(&id) {
                    self.forget_own(&id);
                    self.skip.push(id);
                    f.sent(&hub, sess, &id, SendOutcome::Refused(code));
                }
            }
            Event::Result(id, code) => {
                // also early, while this file still streams (the PC's disk filled up)
                if self.own(&id) && !self.waiting_out.contains(&id) {
                    self.forget_own(&id);
                    self.skip.push(id);
                    f.sent(&hub, sess, &id, SendOutcome::Done(code));
                }
            }
            Event::Closed(_) => return false,
            Event::Item(_) | Event::Unusable(_) | Event::Ack(..) => {}
        }
        true
    }

    fn own(&self, id: &[u8; 16]) -> bool {
        self.mine == Some(*id)
            || self.waiting_out.contains(id)
            || self.ended.contains(id)
            || self.sending.is_some_and(|(s, _)| s == *id)
    }

    fn forget_own(&mut self, id: &[u8; 16]) {
        if self.mine == Some(*id) {
            self.mine = None;
        }
        self.waiting_out.retain(|w| w != id);
        self.ended.retain(|w| w != id);
        if self.sending.is_some_and(|(s, _)| s == *id) {
            self.sending = None;
        }
    }

    /// Takes a PC file now, or after the one that comes in.
    fn accept(&mut self, id: [u8; 16], from: u64) {
        if self.incoming.is_none() && self.s.accept(&id, from).is_ok() {
            self.incoming = Some(id);
        } else {
            self.held.push((id, from));
        }
    }

    fn release(&mut self) {
        if self.incoming.is_none() && !self.held.is_empty() {
            let (id, from) = self.held.remove(0);
            self.accept(id, from);
        }
    }

    /// Between events: stream, ask the store, offer, ping. `false` when the session is over.
    fn turn(&mut self) -> bool {
        let (f, hub, sess) = (self.f.clone(), self.hub, self.session);
        // the user's later answers to PC offers
        let asking = std::mem::take(&mut self.asking);
        for id in asking {
            match f.decided(&hub, sess, &id) {
                Some(Decision::Accept { from }) => self.accept(id, from),
                Some(Decision::Refuse(code)) => {
                    let _ = self.s.refuse(&id, code);
                }
                Some(Decision::Wait(_)) | None => self.asking.push(id),
            }
        }
        // a file this device took out of its queue is cancelled at the PC
        let gone: Vec<[u8; 16]> = self
            .mine
            .iter()
            .chain(self.waiting_out.iter())
            .chain(self.sending.iter().map(|(id, _)| id))
            .chain(self.ended.iter())
            .filter(|id| !f.queued(&hub, id))
            .copied()
            .collect();
        for id in gone {
            self.forget_own(&id);
            self.skip.push(id);
            let _ = self.s.cancel(&id);
            f.sent(&hub, sess, &id, SendOutcome::Cancelled);
        }
        // stream this device's file
        for _ in 0..CHUNKS_PER_TURN {
            let Some((id, next)) = self.sending else {
                break;
            };
            match f.read(&hub, sess, &id, next, &mut self.buf) {
                Ok(0) => {
                    self.sending = None;
                    if self.s.end(&id).is_err() {
                        return false;
                    }
                    self.ended.push(id);
                }
                Ok(n) => {
                    if self.s.chunk(&id, next, &self.buf[..n]).is_err() {
                        if self.s.is_over() {
                            return false;
                        }
                        // the PC answered early (its `result` is on its way): wait for it
                        self.sending = None;
                        self.ended.push(id);
                        break;
                    }
                    self.sending = Some((id, next + n as u64));
                }
                Err(()) => {
                    self.sending = None;
                    self.skip.push(id);
                    let _ = self.s.cancel(&id);
                    f.sent(&hub, sess, &id, SendOutcome::Interrupted);
                }
            }
        }
        // the next of this device's files, one offer at a time
        if self.mine.is_none() && self.sending.is_none() && self.ended.is_empty() {
            let mut skip = self.skip.clone();
            skip.extend(self.waiting_out.iter().copied());
            if let Some(offer) = f.next_offer(&hub, sess, &skip) {
                if self.s.offer(&offer).is_ok() {
                    self.mine = Some(*offer.id());
                } else {
                    self.skip.push(*offer.id());
                }
            }
        }
        // keep the session while anything runs
        let busy = self.incoming.is_some()
            || self.sending.is_some()
            || self.mine.is_some()
            || !self.ended.is_empty()
            || !self.held.is_empty();
        if busy && self.last_ping.elapsed() >= self.ping_every {
            self.last_ping = Instant::now();
            if self.s.ping().is_err() {
                return false;
            }
        }
        true
    }

    /// The session is over: what came in is paused, what went out is queued again.
    fn leave(&mut self) {
        let (f, hub, sess) = (self.f.clone(), self.hub, self.session);
        if let Some(id) = self.incoming.take() {
            f.stopped(&hub, sess, &id, Stopped::Lost);
        }
        for (id, _) in self.held.drain(..) {
            f.stopped(&hub, sess, &id, Stopped::Lost);
        }
        for id in self.asking.drain(..) {
            f.stopped(&hub, sess, &id, Stopped::Withdrawn);
        }
        let own: Vec<[u8; 16]> = self
            .mine
            .take()
            .into_iter()
            .chain(self.sending.take().map(|(id, _)| id))
            .chain(self.waiting_out.drain(..))
            .chain(self.ended.drain(..))
            .collect();
        for id in own {
            f.sent(&hub, sess, &id, SendOutcome::Interrupted);
        }
    }
}
