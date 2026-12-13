//! The local channel between the native host and the app: a named pipe on Windows (current user
//! only, its SID in the name, remote clients rejected, the server's owner checked by the client),
//! a 0600 Unix socket in a private 0700 directory under `XDG_RUNTIME_DIR` elsewhere (development
//! and tests).
//!
//! Strictly request/response per connection, so a handle is never read and written from two
//! threads at once (synchronous Windows pipe handles would serialise and deadlock on that).

use std::io::{self, Read, Write};
use std::path::PathBuf;
use std::time::Duration;

/// Pipe name (Windows) or socket path (elsewhere).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Endpoint(pub String);

/// The pipe name for a user SID (`S-1-5-21-…`). Anything but ASCII letters, digits and `-` becomes
/// `_`, so the name never leaves `\\.\pipe\`.
pub fn pipe_name(sid: &str) -> String {
    let sid: String = sid
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect();
    format!(r"\\.\pipe\nemo-vault-{sid}")
}

/// The socket path under a runtime directory: `<runtime>/nemo-vault/bridge.sock`. Without an
/// absolute `XDG_RUNTIME_DIR` there is no per-user place for it, and the channel does not start
/// (a shared temp directory is never used).
pub fn socket_path(runtime_dir: Option<std::ffi::OsString>) -> io::Result<PathBuf> {
    runtime_dir
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .map(|dir| dir.join("nemo-vault").join("bridge.sock"))
        .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "XDG_RUNTIME_DIR is not set"))
}

impl Endpoint {
    /// One channel per user. A Dev-Preview and a release app share it on purpose: the browser knows
    /// only one registered host, and the second app to start fails to bind instead of stealing it.
    pub fn current() -> io::Result<Endpoint> {
        #[cfg(windows)]
        {
            Ok(Endpoint(pipe_name(&imp::current_user_sid()?)))
        }
        #[cfg(not(windows))]
        {
            let path = socket_path(std::env::var_os("XDG_RUNTIME_DIR"))?;
            Ok(Endpoint(path.to_string_lossy().into_owned()))
        }
    }
}

pub struct Stream {
    #[cfg(unix)]
    inner: std::os::unix::net::UnixStream,
    /// On the server side the handle belongs to `own`, which closes it (see `imp::Own`).
    #[cfg(windows)]
    inner: std::mem::ManuallyDrop<std::fs::File>,
    #[cfg(windows)]
    own: Option<imp::Own>,
    /// Ends a read that waits too long (see `set_idle_timeout`).
    #[cfg(windows)]
    watch: Option<std::sync::Arc<imp::Watch>>,
}

#[cfg(windows)]
impl Drop for Stream {
    fn drop(&mut self) {
        // The watchdog stops before the handle closes, so it never cancels anyone else's I/O.
        if let Some(watch) = self.watch.take() {
            watch.finish();
        }
        if self.own.take().is_none() {
            // A client stream: the file owns its handle.
            unsafe { std::mem::ManuallyDrop::drop(&mut self.inner) };
        }
    }
}

impl Stream {
    /// A read that waits longer than `idle` fails with `TimedOut` (or `WouldBlock` on Unix), so
    /// an idle connection gives its slot back. Call it on the thread that reads the stream: on
    /// Windows the wait is ended by cancelling that thread's synchronous read.
    pub fn set_idle_timeout(&mut self, idle: Duration) -> io::Result<()> {
        #[cfg(unix)]
        {
            self.inner.set_read_timeout(Some(idle))
        }
        #[cfg(windows)]
        {
            if self.watch.is_none() {
                self.watch = Some(imp::Watch::start(idle)?);
            }
            Ok(())
        }
    }
}

impl Read for Stream {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        #[cfg(windows)]
        if let Some(watch) = &self.watch {
            watch.begin()?;
            let result = self.inner.read(buf);
            watch.end()?;
            return result;
        }
        self.inner.read(buf)
    }
}

/// Creates the socket's directory with mode 0700, or makes an existing one 0700 (which only its
/// owner can). A symlink or anything but a directory is refused.
#[cfg(unix)]
fn private_dir(socket: &std::path::Path) -> io::Result<PathBuf> {
    use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
    let dir = socket
        .parent()
        .filter(|d| !d.as_os_str().is_empty())
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "socket without a directory"))?
        .to_path_buf();
    let not_private = || {
        io::Error::new(
            io::ErrorKind::PermissionDenied,
            "the socket directory is not private",
        )
    };
    match std::fs::symlink_metadata(&dir) {
        // Not recursive: the runtime directory above it must exist already.
        Err(e) if e.kind() == io::ErrorKind::NotFound => {
            std::fs::DirBuilder::new().mode(0o700).create(&dir)?
        }
        Err(e) => return Err(e),
        Ok(meta) if !meta.is_dir() => return Err(not_private()),
        Ok(_) => {}
    }
    std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700))?;
    let meta = std::fs::symlink_metadata(&dir)?;
    if !meta.is_dir() || meta.permissions().mode() & 0o777 != 0o700 {
        return Err(not_private());
    }
    Ok(dir)
}

impl Write for Stream {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.inner.write(buf)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.inner.flush()
    }
}

#[cfg(unix)]
mod imp {
    use super::*;
    use std::os::unix::fs::PermissionsExt;
    use std::os::unix::net::{UnixListener, UnixStream};

    pub struct Listener {
        inner: UnixListener,
        path: String,
    }

    pub fn connect(ep: &Endpoint) -> io::Result<Stream> {
        Ok(Stream {
            inner: UnixStream::connect(&ep.0)?,
        })
    }

    impl Listener {
        /// Binds inside a private 0700 directory (created or tightened here) that must belong to
        /// the same user as the socket it creates.
        pub fn bind(ep: &Endpoint) -> io::Result<Listener> {
            // Inside the private directory nobody else can hold the name, so any refusal while
            // setting up the private socket is a setup problem, not "taken": InvalidInput, so
            // Settings shows "failed" and not "belegt".
            Self::bind_private(ep).map_err(|e| {
                if e.kind() == io::ErrorKind::PermissionDenied {
                    io::Error::new(io::ErrorKind::InvalidInput, e)
                } else {
                    e
                }
            })
        }

        fn bind_private(ep: &Endpoint) -> io::Result<Listener> {
            use std::os::unix::fs::MetadataExt;
            let dir = private_dir(std::path::Path::new(&ep.0))?;
            if std::fs::symlink_metadata(&ep.0).is_ok() {
                // Only a refused connection marks a leftover file from a crashed run; any other
                // answer may be a live server, which is never removed.
                match UnixStream::connect(&ep.0) {
                    Err(e) if e.kind() == io::ErrorKind::ConnectionRefused => {
                        let _ = std::fs::remove_file(&ep.0);
                    }
                    _ => {
                        return Err(io::Error::new(
                            io::ErrorKind::AddrInUse,
                            "another instance owns the channel",
                        ))
                    }
                }
            }
            let inner = UnixListener::bind(&ep.0)?;
            let listener = Listener {
                inner,
                path: ep.0.clone(),
            };
            std::fs::set_permissions(&ep.0, std::fs::Permissions::from_mode(0o600))?;
            // The socket is ours by construction; the directory has to be too. Only matters for
            // root, who can chmod a foreign directory (on an error the listener drops and removes
            // the socket again).
            if std::fs::symlink_metadata(&dir)?.uid() != std::fs::symlink_metadata(&ep.0)?.uid() {
                return Err(io::Error::new(
                    io::ErrorKind::PermissionDenied,
                    "the socket directory belongs to someone else",
                ));
            }
            Ok(listener)
        }

        pub fn accept(&self) -> io::Result<Stream> {
            Ok(Stream {
                inner: self.inner.accept()?.0,
            })
        }
    }

    impl Drop for Listener {
        fn drop(&mut self) {
            let _ = std::fs::remove_file(&self.path);
        }
    }
}

#[cfg(windows)]
mod imp {
    use super::*;
    use std::collections::HashMap;
    use std::fs::{File, OpenOptions};
    use std::os::windows::fs::OpenOptionsExt;
    use std::os::windows::io::{AsRawHandle, FromRawHandle};
    use std::sync::{Arc, Condvar, Mutex};
    use std::time::Instant;
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Foundation::{
        CloseHandle, LocalFree, ERROR_NO_DATA, ERROR_PIPE_CONNECTED, HANDLE, HLOCAL,
        INVALID_HANDLE_VALUE,
    };
    use windows::Win32::Security::Authorization::{
        ConvertSidToStringSidW, ConvertStringSecurityDescriptorToSecurityDescriptorW,
        SDDL_REVISION_1,
    };
    use windows::Win32::Security::{
        GetTokenInformation, TokenUser, PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES, TOKEN_QUERY,
        TOKEN_USER,
    };
    use windows::Win32::Storage::FileSystem::{
        FILE_FLAGS_AND_ATTRIBUTES, FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_ACCESS_DUPLEX,
    };
    use windows::Win32::System::Pipes::{
        ConnectNamedPipe, CreateNamedPipeW, DisconnectNamedPipe, GetNamedPipeServerProcessId,
        PIPE_READMODE_BYTE, PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES,
        PIPE_WAIT,
    };
    use windows::Win32::System::Threading::{
        GetCurrentProcess, GetCurrentThreadId, OpenProcess, OpenProcessToken, OpenThread,
        PROCESS_QUERY_LIMITED_INFORMATION, THREAD_TERMINATE,
    };
    use windows::Win32::System::IO::CancelSynchronousIo;

    const BUFFER: u32 = 64 * 1024;
    /// ERROR_PIPE_BUSY: every instance is in use right now (the next one is being created).
    const PIPE_BUSY: i32 = 231;
    /// ERROR_ACCESS_DENIED: what `FILE_FLAG_FIRST_PIPE_INSTANCE` gives when the name exists already.
    const ACCESS_DENIED: i32 = 5;
    /// `SECURITY_SQOS_PRESENT` and `SECURITY_IDENTIFICATION` (winbase.h). Defined locally so the
    /// flag does not depend on which `windows` crate feature exports them.
    const SECURITY_SQOS_PRESENT: u32 = 0x0010_0000;
    const SECURITY_IDENTIFICATION: u32 = 0x0001_0000;

    /// Per pipe name: how many instances this process holds right now (free, connected or in a
    /// stream) and how many listeners serve it. While instances exist the name is the app's own,
    /// so the next instance does not need `FILE_FLAG_FIRST_PIPE_INSTANCE` (which would fail on the
    /// app's own instances, e.g. a browser connection still open across a bridge restart). At zero
    /// it must be a first instance again, so a process that took the name in between is detected.
    /// Check, create and count happen under this lock, and so do close and uncount: a count above
    /// zero always means one of the app's handles is open.
    #[derive(Default)]
    struct Holding {
        instances: usize,
        listeners: usize,
    }

    static HELD: Mutex<Option<HashMap<Vec<u16>, Holding>>> = Mutex::new(None);

    fn held() -> std::sync::MutexGuard<'static, Option<HashMap<Vec<u16>, Holding>>> {
        HELD.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn holding<'a>(
        map: &'a mut Option<HashMap<Vec<u16>, Holding>>,
        name: &[u16],
    ) -> &'a mut Holding {
        map.get_or_insert_with(HashMap::new)
            .entry(name.to_vec())
            .or_default()
    }

    fn forget_if_empty(map: &mut Option<HashMap<Vec<u16>, Holding>>, name: &[u16]) {
        if let Some(m) = map.as_mut() {
            if m.get(name)
                .is_some_and(|h| h.instances == 0 && h.listeners == 0)
            {
                m.remove(name);
            }
        }
    }

    /// One pipe instance of this process: owns the kernel handle and closes it exactly once,
    /// together with uncounting it.
    pub struct Own {
        name: Vec<u16>,
        handle: HANDLE,
    }

    // SAFETY: an owned kernel handle may be used and closed from any thread; it is closed once.
    unsafe impl Send for Own {}

    impl Drop for Own {
        fn drop(&mut self) {
            let mut map = held();
            unsafe {
                let _ = CloseHandle(self.handle);
            }
            let h = holding(&mut map, &self.name);
            h.instances = h.instances.saturating_sub(1);
            forget_if_empty(&mut map, &self.name);
        }
    }

    /// A pipe instance not yet handed to a client.
    struct Instance(Own);

    impl Instance {
        fn into_stream(self) -> Stream {
            let file = unsafe { File::from_raw_handle(self.0.handle.0) };
            Stream {
                inner: std::mem::ManuallyDrop::new(file),
                own: Some(self.0),
                watch: None,
            }
        }
    }

    /// Owns the pipe name for as long as it serves (X2). `bind` creates an instance before the
    /// server starts – as the first instance of the name unless the app holds it already – and
    /// every `accept` keeps a free instance: it creates the next one before handing the connected
    /// one out, and a client that gives up before the connection is complete does not cost the
    /// free instance (it is disconnected and reused).
    pub struct Listener {
        name: Vec<u16>,
        sddl: Vec<u16>,
        spare: Mutex<Option<Instance>>,
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn to_io(e: windows::core::Error) -> io::Error {
        io::Error::from_raw_os_error(e.code().0 & 0xFFFF)
    }

    /// Closes a kernel handle when it goes out of scope.
    struct Handle(HANDLE);

    impl Drop for Handle {
        fn drop(&mut self) {
            unsafe {
                let _ = CloseHandle(self.0);
            }
        }
    }

    /// `S-1-5-21-…` of the user a token belongs to.
    fn token_user_sid(token: &Handle) -> io::Result<String> {
        unsafe {
            let mut len = 0u32;
            let _ = GetTokenInformation(token.0, TokenUser, None, 0, &mut len);
            // u64 elements keep the buffer 8-byte aligned for the TOKEN_USER view below.
            let mut buf = vec![0u64; (len as usize).div_ceil(8).max(1)];
            GetTokenInformation(
                token.0,
                TokenUser,
                Some(buf.as_mut_ptr().cast()),
                len,
                &mut len,
            )
            .map_err(to_io)?;
            let user = &*(buf.as_ptr().cast::<TOKEN_USER>());
            let mut text = PWSTR::null();
            ConvertSidToStringSidW(user.User.Sid, &mut text).map_err(to_io)?;
            let sid = text
                .to_string()
                .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "sid"));
            let _ = LocalFree(Some(HLOCAL(text.0.cast())));
            sid
        }
    }

    /// `S-1-5-21-…` of the user a process runs as.
    fn process_user_sid(process: HANDLE) -> io::Result<String> {
        let mut token = HANDLE::default();
        unsafe { OpenProcessToken(process, TOKEN_QUERY, &mut token) }.map_err(to_io)?;
        token_user_sid(&Handle(token))
    }

    /// `S-1-5-21-…` of the user this process runs as.
    pub fn current_user_sid() -> io::Result<String> {
        process_user_sid(unsafe { GetCurrentProcess() })
    }

    /// The pipe name is predictable, so a process of another user could have created it first.
    /// The client asks who serves the instance it opened and accepts only its own user. The
    /// check names the process that created the instance; it fails closed when that process's
    /// token cannot be read (e.g. an elevated app seen from a normal host).
    fn served_by_current_user(pipe: &File) -> io::Result<()> {
        let foreign = || {
            io::Error::new(
                io::ErrorKind::PermissionDenied,
                "the channel is served by another user",
            )
        };
        let mut pid = 0u32;
        unsafe { GetNamedPipeServerProcessId(HANDLE(pipe.as_raw_handle()), &mut pid) }
            .map_err(to_io)?;
        if pid == 0 {
            return Err(foreign());
        }
        let process = Handle(
            unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) }
                .map_err(|_| foreign())?,
        );
        let server = process_user_sid(process.0).map_err(|_| foreign())?;
        if server != current_user_sid()? {
            return Err(foreign());
        }
        Ok(())
    }

    /// Ends a synchronous read on the stream's thread that waits longer than the idle timeout:
    /// a watchdog thread cancels it (`CancelSynchronousIo`), and the read reports `TimedOut`.
    /// `begin`/`end` bracket every read; cancelling happens only between them, under the lock,
    /// and is repeated until the read returns (a cancel just before `ReadFile` finds nothing).
    pub struct Watch {
        state: Mutex<WatchState>,
        wake: Condvar,
    }

    #[derive(Default)]
    struct WatchState {
        reading_since: Option<Instant>,
        expired: bool,
        done: bool,
    }

    /// The reading thread's handle, owned by its watchdog.
    struct ThreadHandle(Handle);

    // SAFETY: a thread handle may be used and closed from any thread; it is closed once.
    unsafe impl Send for ThreadHandle {}

    impl Watch {
        pub fn start(idle: Duration) -> io::Result<Arc<Watch>> {
            let thread = unsafe { OpenThread(THREAD_TERMINATE, false, GetCurrentThreadId()) }
                .map_err(to_io)?;
            let thread = ThreadHandle(Handle(thread));
            let watch = Arc::new(Watch {
                state: Mutex::new(WatchState::default()),
                wake: Condvar::new(),
            });
            let dog = Arc::clone(&watch);
            std::thread::Builder::new()
                .name("vault-bridge-idle".into())
                .spawn(move || dog.run(idle, thread))?;
            Ok(watch)
        }

        fn lock(&self) -> std::sync::MutexGuard<'_, WatchState> {
            self.state.lock().unwrap_or_else(|e| e.into_inner())
        }

        /// Sleeps until a read starts, then until it is due; after expiry it repeats the cancel
        /// every 50 ms until the read has returned.
        fn run(&self, idle: Duration, thread: ThreadHandle) {
            let mut state = self.lock();
            while !state.done {
                let wait = match state.reading_since {
                    None => None,
                    Some(since) => {
                        let left = idle.saturating_sub(since.elapsed());
                        if left.is_zero() {
                            state.expired = true;
                            unsafe {
                                let _ = CancelSynchronousIo((thread.0).0);
                            }
                            Some(Duration::from_millis(50))
                        } else {
                            Some(left)
                        }
                    }
                };
                state = match wait {
                    None => self.wake.wait(state).unwrap_or_else(|e| e.into_inner()),
                    Some(wait) => {
                        self.wake
                            .wait_timeout(state, wait)
                            .unwrap_or_else(|e| e.into_inner())
                            .0
                    }
                };
            }
            drop(state);
            drop(thread);
        }

        fn timed_out() -> io::Error {
            io::Error::new(io::ErrorKind::TimedOut, "the connection was idle too long")
        }

        pub fn begin(&self) -> io::Result<()> {
            let mut state = self.lock();
            if state.expired {
                return Err(Self::timed_out());
            }
            state.reading_since = Some(Instant::now());
            self.wake.notify_all();
            Ok(())
        }

        /// Data a read returned in the instant the watchdog expired it is dropped on purpose: the
        /// request was never handled, and the host reconnects and sends it once more.
        pub fn end(&self) -> io::Result<()> {
            let mut state = self.lock();
            state.reading_since = None;
            if state.expired {
                return Err(Self::timed_out());
            }
            Ok(())
        }

        /// Stops the watchdog; after this it cancels nothing more.
        pub fn finish(&self) {
            self.lock().done = true;
            self.wake.notify_all();
        }
    }

    pub fn connect(ep: &Endpoint) -> io::Result<Stream> {
        // The server briefly has no free instance between two clients; retry for a moment, but
        // fail fast when the app is not running at all (NotFound).
        let mut last = io::Error::from(io::ErrorKind::NotFound);
        for _ in 0..6 {
            // Without an explicit quality of service the pipe server may impersonate this client
            // at impersonation level. The name is predictable and machine-global, so a process of
            // another user that squatted it must get the client's identity at most.
            match OpenOptions::new()
                .read(true)
                .write(true)
                .security_qos_flags(SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION)
                .open(&ep.0)
            {
                Ok(inner) => {
                    served_by_current_user(&inner)?;
                    return Ok(Stream {
                        inner: std::mem::ManuallyDrop::new(inner),
                        own: None,
                        watch: None,
                    });
                }
                Err(e) if e.raw_os_error() == Some(PIPE_BUSY) => {
                    last = e;
                    std::thread::sleep(Duration::from_millis(50));
                }
                Err(e) => return Err(e),
            }
        }
        Err(last)
    }

    impl Listener {
        /// Fails with `AddrInUse` when another process holds the name, or another listener of
        /// this process serves it.
        pub fn bind(ep: &Endpoint) -> io::Result<Listener> {
            // Only this user, nobody else (the default pipe DACL would let everyone read).
            // `Endpoint::current` puts the same SID into the name.
            let sddl = wide(&format!("D:P(A;;GA;;;{})", current_user_sid()?));
            let name = wide(&ep.0);
            {
                let mut map = held();
                let h = holding(&mut map, &name);
                if h.listeners > 0 {
                    forget_if_empty(&mut map, &name);
                    return Err(io::Error::new(
                        io::ErrorKind::AddrInUse,
                        "the channel is served already",
                    ));
                }
                h.listeners += 1;
            }
            let listener = Listener {
                name,
                sddl,
                spare: Mutex::new(None),
            };
            // On error the listener drops and uncounts itself. A browser host that has not yet
            // let go of the app's previous server can keep the name alive for a moment after a
            // quick off-and-on: one short retry before the name counts as taken.
            let first = match listener.create_next() {
                Err(e) if e.kind() == io::ErrorKind::AddrInUse => {
                    std::thread::sleep(Duration::from_millis(200));
                    listener.create_next()?
                }
                other => other?,
            };
            *listener.spare.lock().unwrap_or_else(|e| e.into_inner()) = Some(first);
            Ok(listener)
        }

        /// Waits for a client on the free instance, then creates the next one before returning.
        pub fn accept(&self) -> io::Result<Stream> {
            loop {
                let spare = self.spare.lock().unwrap_or_else(|e| e.into_inner()).take();
                let instance = match spare {
                    Some(instance) => instance,
                    // Only after an earlier creation failed.
                    None => self.create_next()?,
                };
                let handle = instance.0.handle;
                match unsafe { ConnectNamedPipe(handle, None) } {
                    Ok(()) => {}
                    // A client that connected between create and connect is fine.
                    Err(e) if e.code() == ERROR_PIPE_CONNECTED.to_hresult() => {}
                    Err(e) => {
                        // Keep the instance (and with it the name) when it can be reset for the
                        // next client; otherwise it is closed and the next one created.
                        if unsafe { DisconnectNamedPipe(handle) }.is_ok() {
                            *self.spare.lock().unwrap_or_else(|e| e.into_inner()) = Some(instance);
                        } else {
                            let next = self.create_next();
                            drop(instance);
                            *self.spare.lock().unwrap_or_else(|e| e.into_inner()) = next.ok();
                        }
                        if e.code() == ERROR_NO_DATA.to_hresult() {
                            continue; // the client gave up before the connection was complete
                        }
                        return Err(to_io(e));
                    }
                }
                // The connected instance still holds the name while the next one is created; if
                // that fails, the next `accept` tries again (as a first instance once none is left).
                if let Ok(next) = self.create_next() {
                    *self.spare.lock().unwrap_or_else(|e| e.into_inner()) = Some(next);
                }
                return Ok(instance.into_stream());
            }
        }

        /// A first instance when the app holds none of the name, otherwise one more of its own;
        /// decided and counted under the lock, so no own handle can close in between.
        fn create_next(&self) -> io::Result<Instance> {
            let mut map = held();
            let first = holding(&mut map, &self.name).instances == 0;
            let handle = self.create(first);
            match handle {
                Ok(handle) => {
                    holding(&mut map, &self.name).instances += 1;
                    Ok(Instance(Own {
                        name: self.name.clone(),
                        handle,
                    }))
                }
                Err(e) => {
                    forget_if_empty(&mut map, &self.name);
                    Err(e)
                }
            }
        }

        fn create(&self, first: bool) -> io::Result<HANDLE> {
            unsafe {
                let mut descriptor = PSECURITY_DESCRIPTOR::default();
                ConvertStringSecurityDescriptorToSecurityDescriptorW(
                    PCWSTR(self.sddl.as_ptr()),
                    SDDL_REVISION_1,
                    &mut descriptor,
                    None,
                )
                .map_err(to_io)?;
                let attributes = SECURITY_ATTRIBUTES {
                    nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
                    lpSecurityDescriptor: descriptor.0,
                    bInheritHandle: false.into(),
                };
                let mut open_mode = PIPE_ACCESS_DUPLEX;
                if first {
                    open_mode |= FILE_FLAGS_AND_ATTRIBUTES(FILE_FLAG_FIRST_PIPE_INSTANCE.0);
                }
                let handle = CreateNamedPipeW(
                    PCWSTR(self.name.as_ptr()),
                    open_mode,
                    PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS,
                    PIPE_UNLIMITED_INSTANCES,
                    BUFFER,
                    BUFFER,
                    0,
                    Some(&attributes),
                );
                let _ = LocalFree(Some(HLOCAL(descriptor.0)));
                if handle == INVALID_HANDLE_VALUE {
                    let e = io::Error::last_os_error();
                    if first && e.raw_os_error() == Some(ACCESS_DENIED) {
                        return Err(io::Error::new(
                            io::ErrorKind::AddrInUse,
                            "another process owns the channel",
                        ));
                    }
                    return Err(e);
                }
                Ok(handle)
            }
        }
    }

    impl Drop for Listener {
        fn drop(&mut self) {
            // The free instance closes first (it holds the lock briefly itself).
            drop(self.spare.lock().unwrap_or_else(|e| e.into_inner()).take());
            let mut map = held();
            let h = holding(&mut map, &self.name);
            h.listeners = h.listeners.saturating_sub(1);
            forget_if_empty(&mut map, &self.name);
        }
    }
}

pub use imp::{connect, Listener};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_pipe_name_carries_the_sid() {
        assert_eq!(
            pipe_name("S-1-5-21-1004336348-1177238915-682003330-1001"),
            r"\\.\pipe\nemo-vault-S-1-5-21-1004336348-1177238915-682003330-1001"
        );
    }

    #[test]
    fn the_pipe_name_never_leaves_the_pipe_namespace() {
        assert_eq!(pipe_name(r"..\x/y z"), r"\\.\pipe\nemo-vault-___x_y_z");
    }

    #[cfg(unix)]
    #[test]
    fn the_socket_lives_in_its_own_directory_under_the_runtime_dir() {
        let path = socket_path(Some("/run/user/1000".into())).unwrap();
        assert_eq!(path, PathBuf::from("/run/user/1000/nemo-vault/bridge.sock"));
    }

    #[test]
    fn without_a_runtime_dir_there_is_no_socket() {
        assert_eq!(
            socket_path(None).unwrap_err().kind(),
            io::ErrorKind::NotFound
        );
        assert!(socket_path(Some("".into())).is_err());
        assert!(socket_path(Some("relative/dir".into())).is_err());
    }
}
