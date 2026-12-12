//! Where the app's own HTTP requests may go (security review 2026-12, item "HTTP plugin reaches
//! LAN/loopback"). The page's `fetch` on the desktop and the phone goes through the shell
//! (`src/net.rs`), which builds every request with [`client`] and checks it with [`check`]:
//!
//! * **Public addresses only.** A host written as an IP is checked at once ([`check`]); a host name
//!   is checked in the resolver ([`GuardResolver`]), so the address that is checked is the one that
//!   is used (no second lookup an attacker's DNS could answer differently). Loopback, private,
//!   link-local, CGNAT, unique-local, multicast and unspecified addresses are refused
//!   ([`is_public_ip`]).
//! * **Endpoints the user allowed** ([`Grants`]): a sync server or Ollama in the home network or on
//!   this device, each one host and port, allowed in a native question the page cannot answer.
//! * **Every redirect** is checked the same way, at most [`MAX_REDIRECTS`] hops.
//! * **No proxy** from the environment: a proxy would resolve the name itself, past the resolver.

use std::collections::HashSet;
use std::future::Future;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::pin::Pin;
use std::sync::{Arc, RwLock};
use std::time::Duration;

use reqwest::dns::{Addrs, Name, Resolve, Resolving};
use reqwest::redirect::Policy;
use url::{Host, Url};

pub use reqwest;
pub use url;

/// Most redirects one request follows (what the http plugin allowed by default).
pub const MAX_REDIRECTS: usize = 10;

/// Whether the app may connect to `ip` without the user's allowance.
pub fn is_public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => public_v4(v4),
        IpAddr::V6(v6) => match v6.to_ipv4_mapped() {
            Some(v4) => public_v4(v4),
            None => public_v6(v6),
        },
    }
}

fn public_v4(ip: Ipv4Addr) -> bool {
    let [a, b, ..] = ip.octets();
    !(ip.is_unspecified()
        || ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || ip.is_broadcast()
        || ip.is_multicast()
        || a == 0
        // shared address space (carrier-grade NAT, also many home routers' WAN side)
        || (a == 100 && (64..128).contains(&b))
        // 198.18.0.0/15 benchmarking, 240.0.0.0/4 reserved
        || (a == 198 && (b == 18 || b == 19))
        || a >= 240)
}

fn public_v6(ip: Ipv6Addr) -> bool {
    let seg = ip.segments();
    let first = seg[0];
    let v4 = |hi: u16, lo: u16| Ipv4Addr::new((hi >> 8) as u8, hi as u8, (lo >> 8) as u8, lo as u8);
    // NAT64 64:ff9b::/96 and 6to4 2002::/16 carry an IPv4 address: that one decides
    if seg[..6] == [0x64, 0xff9b, 0, 0, 0, 0] {
        return public_v4(v4(seg[6], seg[7]));
    }
    if first == 0x2002 {
        return public_v4(v4(seg[1], seg[2]));
    }
    // ::/96 (IPv4-compatible, deprecated), fec0::/10 (site-local, deprecated) and the NAT64
    // local-use prefix 64:ff9b:1::/48 (RFC 8215)
    if seg[..6] == [0; 6] || (first & 0xffc0) == 0xfec0 || seg[..3] == [0x64, 0xff9b, 1] {
        return false;
    }
    !(ip.is_unspecified()
        || ip.is_loopback()
        || ip.is_multicast()
        // fc00::/7 unique local, fe80::/10 link-local
        || (first & 0xfe00) == 0xfc00
        || (first & 0xffc0) == 0xfe80)
}

/// `localhost` or a name under it.
pub fn is_localhost(name: &str) -> bool {
    let name = name.trim_end_matches('.').to_ascii_lowercase();
    name == "localhost" || name.ends_with(".localhost")
}

/// An address that reaches this device: loopback or unspecified (`0.0.0.0` connects to local
/// listeners), also written as IPv4 inside IPv6.
pub fn is_this_device(ip: IpAddr) -> bool {
    let ip = ip.to_canonical();
    ip.is_loopback() || ip.is_unspecified()
}

/// Host (lower case, IPv6 in brackets, no trailing dot) and port of `url`, the key of a grant.
pub fn endpoint(url: &Url) -> Option<(String, u16)> {
    let host = url.host_str()?.trim_end_matches('.').to_ascii_lowercase();
    let port = url.port_or_known_default()?;
    (!host.is_empty()).then_some((host, port))
}

/// Endpoints of this device or the home network the user allowed (host and port each).
#[derive(Debug, Default)]
pub struct Grants {
    set: RwLock<HashSet<(String, u16)>>,
}

impl Grants {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn add(&self, host: &str, port: u16) {
        self.write().insert((host.to_ascii_lowercase(), port));
    }

    pub fn contains(&self, host: &str, port: u16) -> bool {
        self.read().contains(&(host.to_ascii_lowercase(), port))
    }

    /// Whether `host` is allowed on some port (the resolver does not see the port).
    fn has_host(&self, host: &str) -> bool {
        let host = host.trim_end_matches('.').to_ascii_lowercase();
        self.read().iter().any(|(h, _)| *h == host)
    }

    /// Every grant, sorted (to save them).
    pub fn list(&self) -> Vec<(String, u16)> {
        let mut out: Vec<_> = self.read().iter().cloned().collect();
        out.sort();
        out
    }

    /// Forgets every grant except `keep` ("Alle Daten löschen").
    pub fn reset(&self, keep: &[(&str, u16)]) {
        let mut set = self.write();
        set.clear();
        for (h, p) in keep {
            set.insert((h.to_ascii_lowercase(), *p));
        }
    }

    fn read(&self) -> std::sync::RwLockReadGuard<'_, HashSet<(String, u16)>> {
        self.set.read().unwrap_or_else(|e| e.into_inner())
    }

    fn write(&self) -> std::sync::RwLockWriteGuard<'_, HashSet<(String, u16)>> {
        self.set.write().unwrap_or_else(|e| e.into_inner())
    }
}

/// Why a request is refused.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Refused {
    /// Not `http`/`https`, or no host.
    Scheme,
    /// An address of this device or the home network the user has not allowed.
    Blocked,
}

impl std::fmt::Display for Refused {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Refused::Scheme => "scheme",
            Refused::Blocked => "blocked",
        })
    }
}

impl std::error::Error for Refused {}

/// The checks that need no lookup, for the request and for every redirect hop: the scheme, a host
/// written as an IP, `localhost`, and an allowed host name on a port that was not allowed.
pub fn check(url: &Url, grants: &Grants) -> Result<(), Refused> {
    if !matches!(url.scheme(), "http" | "https") {
        return Err(Refused::Scheme);
    }
    let (host, port) = endpoint(url).ok_or(Refused::Scheme)?;
    if grants.contains(&host, port) {
        return Ok(());
    }
    let public = match url.host() {
        Some(Host::Ipv4(ip)) => is_public_ip(IpAddr::V4(ip)),
        Some(Host::Ipv6(ip)) => is_public_ip(IpAddr::V6(ip)),
        Some(Host::Domain(_)) => {
            // the resolver lets an allowed name reach the home network on any port: the port is
            // checked here
            !(is_localhost(&host) || grants.has_host(&host))
        }
        None => return Err(Refused::Scheme),
    };
    if public {
        Ok(())
    } else {
        Err(Refused::Blocked)
    }
}

/// The system resolver, keeping only public addresses unless the name was allowed. A name that
/// leaves nothing fails with [`Refused::Blocked`].
#[derive(Debug, Clone)]
pub struct GuardResolver {
    grants: Arc<Grants>,
}

impl GuardResolver {
    pub fn new(grants: Arc<Grants>) -> Self {
        Self { grants }
    }

    /// An allowed name may answer with home-network addresses, a `localhost` name only with this
    /// device's own: a name allowed for the home network cannot later be pointed at a listener of
    /// this device (DNS rebinding), nor a `*.localhost` name a DNS server answers at a LAN device.
    fn keep(&self, name: &str, addrs: Vec<SocketAddr>) -> Result<Vec<SocketAddr>, Refused> {
        let allowed = self.grants.has_host(name);
        let local_name = is_localhost(name);
        let kept: Vec<_> = addrs
            .into_iter()
            .filter(|a| is_public_ip(a.ip()) || (allowed && local_name == is_this_device(a.ip())))
            .collect();
        if kept.is_empty() {
            Err(Refused::Blocked)
        } else {
            Ok(kept)
        }
    }
}

impl Resolve for GuardResolver {
    fn resolve(&self, name: Name) -> Resolving {
        let this = self.clone();
        let fut: Pin<Box<dyn Future<Output = _> + Send>> = Box::pin(async move {
            let host = name.as_str().to_owned();
            let found: Vec<SocketAddr> = tokio::net::lookup_host((host.as_str(), 0))
                .await
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error + Send + Sync>)?
                .collect();
            let kept = this
                .keep(&host, found)
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error + Send + Sync>)?;
            Ok(Box::new(kept.into_iter()) as Addrs)
        });
        fut
    }
}

/// A client for one request: the guarded resolver, every redirect hop checked, no proxy.
/// `max_redirects` is capped at [`MAX_REDIRECTS`].
pub fn client(
    grants: Arc<Grants>,
    max_redirects: Option<usize>,
    connect_timeout: Option<Duration>,
) -> reqwest::Result<reqwest::Client> {
    let max = max_redirects.unwrap_or(MAX_REDIRECTS).min(MAX_REDIRECTS);
    let hops = grants.clone();
    let policy = Policy::custom(move |attempt| {
        // 0 = follow nothing: the 3xx comes back with its `Location` (`redirect: 'manual'`)
        if max == 0 {
            attempt.stop()
        // `previous` starts with the first request
        } else if attempt.previous().len() > max {
            attempt.error("too many redirects")
        } else if let Err(refused) = check(attempt.url(), &hops) {
            attempt.error(refused)
        } else {
            attempt.follow()
        }
    });
    let mut builder = reqwest::Client::builder()
        .dns_resolver(Arc::new(GuardResolver::new(grants)))
        .redirect(policy)
        .no_proxy();
    if let Some(t) = connect_timeout {
        builder = builder.connect_timeout(t);
    }
    builder.build()
}

/// The [`Refused`] behind a failed request, if that was the cause (the resolver or a redirect).
pub fn refused(error: &(dyn std::error::Error + 'static)) -> Option<Refused> {
    let mut source = Some(error);
    while let Some(err) = source {
        if let Some(r) = err.downcast_ref::<Refused>() {
            return Some(r.clone());
        }
        source = err.source();
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;
    use std::str::FromStr;

    fn u(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn only_public_addresses() {
        for bad in [
            "127.0.0.1",
            "10.1.2.3",
            "172.16.0.1",
            "192.168.178.1",
            "169.254.169.254",
            "100.64.0.1",
            "0.0.0.0",
            "255.255.255.255",
            "224.0.0.1",
            "::1",
            "::",
            "fe80::1",
            "fd00::1",
            "::ffff:192.168.0.1",
            "64:ff9b::c0a8:1",
            "2002:c0a8:0101::1",
            "::192.168.0.1",
            "fec0::1",
            "64:ff9b:1::c0a8:1",
        ] {
            assert!(!is_public_ip(bad.parse().unwrap()), "{bad}");
        }
        for ok in ["1.1.1.1", "93.184.216.34", "2606:4700::1111"] {
            assert!(is_public_ip(ok.parse().unwrap()), "{ok}");
        }
    }

    #[test]
    fn home_network_and_this_device_need_an_allowance() {
        let g = Grants::new();
        for bad in [
            "http://192.168.178.1/",
            "http://10.0.0.2:8787/v1",
            "http://[::1]:11434/api",
            "http://127.0.0.1:47631/",
            // the URL parser normalises these to 127.0.0.1
            "http://2130706433/",
            "http://0x7f.1/",
            "http://localhost:5173/",
            "http://a.localhost./",
            "http://169.254.169.254/latest/meta-data",
        ] {
            assert_eq!(check(&u(bad), &g), Err(Refused::Blocked), "{bad}");
        }
        for scheme in ["ftp://example.org/", "file:///etc/passwd", "data:,x"] {
            assert_eq!(check(&u(scheme), &g), Err(Refused::Scheme), "{scheme}");
        }
        assert_eq!(check(&u("https://example.org/x"), &g), Ok(()));
        assert_eq!(check(&u("https://1.1.1.1/dns-query"), &g), Ok(()));
        // a name is decided by the resolver
        assert_eq!(check(&u("http://nas.local:8787/"), &g), Ok(()));
    }

    #[test]
    fn an_allowance_is_one_host_and_port() {
        let g = Grants::new();
        g.add("192.168.1.10", 8787);
        g.add("NAS.local", 8787);
        g.add("[::1]", 11434);
        assert_eq!(check(&u("http://192.168.1.10:8787/v1/sync"), &g), Ok(()));
        assert_eq!(check(&u("https://192.168.1.10:8787/"), &g), Ok(()));
        assert_eq!(check(&u("http://[::1]:11434/api/tags"), &g), Ok(()));
        assert_eq!(check(&u("http://nas.local:8787/"), &g), Ok(()));
        for other in [
            "http://192.168.1.10:22/",
            "http://192.168.1.10/",
            "http://192.168.1.11:8787/",
            "http://nas.local:22/",
            "http://[::1]:47631/",
        ] {
            assert_eq!(check(&u(other), &g), Err(Refused::Blocked), "{other}");
        }
        assert_eq!(
            g.list(),
            vec![
                ("192.168.1.10".to_owned(), 8787),
                ("[::1]".to_owned(), 11434),
                ("nas.local".to_owned(), 8787)
            ]
        );
        g.reset(&[("localhost", 11434)]);
        assert!(!g.contains("192.168.1.10", 8787) && g.contains("localhost", 11434));
    }

    #[test]
    fn the_resolver_drops_private_answers_unless_allowed() {
        let local: SocketAddr = "127.0.0.1:0".parse().unwrap();
        let lan: SocketAddr = "192.168.0.5:0".parse().unwrap();
        let public: SocketAddr = "93.184.216.34:0".parse().unwrap();
        let g = Arc::new(Grants::new());
        let r = GuardResolver::new(g.clone());
        assert_eq!(
            r.keep("rebind.example", vec![local, lan]),
            Err(Refused::Blocked)
        );
        assert_eq!(r.keep("mixed.example", vec![lan, public]), Ok(vec![public]));
        g.add("nas.local", 8787);
        assert_eq!(r.keep("nas.local.", vec![lan]), Ok(vec![lan]));
        // allowed for the home network, then pointed at this device: refused
        let unspecified: SocketAddr = "0.0.0.0:0".parse().unwrap();
        let mapped: SocketAddr = "[::ffff:127.0.0.1]:0".parse().unwrap();
        for own in [local, unspecified, mapped] {
            assert_eq!(
                r.keep("nas.local", vec![own]),
                Err(Refused::Blocked),
                "{own}"
            );
        }
        g.add("localhost", 1234);
        assert_eq!(r.keep("localhost", vec![local]), Ok(vec![local]));
        // a `localhost` name a DNS server answers with a LAN device: refused
        g.add("x.localhost", 80);
        assert_eq!(r.keep("x.localhost", vec![lan]), Err(Refused::Blocked));
        assert_eq!(r.keep("x.localhost", vec![lan, local]), Ok(vec![local]));
    }

    #[test]
    fn zero_redirects_hand_the_redirect_back() {
        let port = serve(|_| {
            "HTTP/1.1 302 Found\r\nLocation: https://example.org/next\r\nContent-Length: 0\r\n\r\n"
                .into()
        });
        let g = Arc::new(Grants::new());
        g.add("127.0.0.1", port);
        let res = runtime()
            .block_on(
                client(g, Some(0), None)
                    .unwrap()
                    .get(format!("http://127.0.0.1:{port}/"))
                    .send(),
            )
            .unwrap();
        assert_eq!(res.status(), 302);
        assert_eq!(res.headers()["location"], "https://example.org/next");
    }

    fn runtime() -> tokio::runtime::Runtime {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
    }

    /// Answers every connection with `reply` (status line and headers); returns the port.
    fn serve(reply: impl Fn(u16) -> String + Send + 'static) -> u16 {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { break };
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                loop {
                    let mut line = String::new();
                    if reader.read_line(&mut line).unwrap_or(0) == 0 || line == "\r\n" {
                        break;
                    }
                }
                let _ = stream.write_all(reply(port).as_bytes());
            }
        });
        port
    }

    #[test]
    fn a_name_that_resolves_to_this_device_is_refused_in_the_resolver() {
        let port = serve(|_| "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".into());
        let g = Arc::new(Grants::new());
        let client = client(g.clone(), None, None).unwrap();
        // `check` is skipped on purpose: the resolver alone must refuse
        let err = runtime()
            .block_on(client.get(format!("http://localhost:{port}/")).send())
            .unwrap_err();
        assert_eq!(refused(&err), Some(Refused::Blocked));
        // allowed: reaches the server
        g.add("localhost", port);
        let res = runtime()
            .block_on(client.get(format!("http://localhost:{port}/")).send())
            .unwrap();
        assert_eq!(res.status(), 200);
    }

    #[test]
    fn a_redirect_into_the_home_network_is_refused() {
        let target = serve(|_| "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n".into());
        let start = serve(move |_| {
            format!(
                "HTTP/1.1 302 Found\r\nLocation: http://127.0.0.1:{target}/\r\nContent-Length: 0\r\n\r\n"
            )
        });
        let g = Arc::new(Grants::new());
        g.add("127.0.0.1", start);
        let client = client(g, None, None).unwrap();
        let err = runtime()
            .block_on(client.get(format!("http://127.0.0.1:{start}/")).send())
            .unwrap_err();
        assert_eq!(refused(&err), Some(Refused::Blocked));
    }

    #[test]
    fn names_parse_for_the_resolver() {
        // reqwest hands the resolver a `Name`; its text is the host as written
        assert_eq!(Name::from_str("nas.local").unwrap().as_str(), "nas.local");
    }
}
