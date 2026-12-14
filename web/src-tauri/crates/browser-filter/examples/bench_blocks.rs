//! Linux-side cost of one filter decision (`cargo run --release -p taschenmesser-browser-filter --example bench_blocks`).
//! Not the WebView2 round trip: that needs a Windows PC (docs/perf/BROWSER-2026-12.md).
use browser_filter::{Blocker, Rule};
use std::time::Instant;
use url::Url;

fn main() {
    let mut b = Blocker::new(true);
    for i in 0..50 {
        b.user.push(Rule::Domain(format!("user{i}.test")));
    }
    let page = Url::parse("https://news.example/article").unwrap();
    let urls: Vec<Url> = [
        "https://news.example/static/app.js",
        "https://cdn.news.example/img/1.webp",
        "https://fonts.gstatic.com/s/x.woff2",
        "https://cdn.jsdelivr.net/npm/x.js",
        "https://ad.doubleclick.net/pixel",
        "https://unknown.thirdparty.test/a/b?c=d",
    ]
    .iter()
    .map(|u| Url::parse(u).unwrap())
    .collect();
    let n = 2_000_000usize;
    let t = Instant::now();
    let mut hits = 0usize;
    for i in 0..n {
        hits += b.blocks(&urls[i % urls.len()], Some(&page)) as usize;
    }
    let ns = t.elapsed().as_nanos() as f64 / n as f64;
    println!("blocks(): {ns:.0} ns/decision ({hits} blocked of {n})");
}
