//! Source-level rules of this crate: the snip returns pixels to its caller and nothing else. No
//! logging, no network, no file access. A later change that breaks one fails here.

use std::fs;
use std::path::PathBuf;

fn sources() -> Vec<(String, String)> {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src");
    fs::read_dir(dir)
        .unwrap()
        .map(|e| e.unwrap().path())
        .filter(|p| p.extension().is_some_and(|x| x == "rs"))
        .map(|p| {
            let text = fs::read_to_string(&p).unwrap().replace("\r\n", "\n");
            (p.file_name().unwrap().to_string_lossy().into_owned(), text)
        })
        .collect()
}

fn assert_absent(needles: &[&str]) {
    let files = sources();
    assert!(files.len() >= 5, "expected the crate's source files");
    for (name, text) in files {
        for line in text.lines().filter(|l| !l.trim_start().starts_with("//")) {
            for n in needles {
                assert!(!line.contains(n), "{name}: `{n}` in `{}`", line.trim());
            }
        }
    }
}

#[test]
fn nothing_is_logged() {
    assert_absent(&[
        "println!",
        "eprintln!",
        "print!(",
        "dbg!",
        "log::",
        "tracing",
        "OutputDebugString",
    ]);
}

#[test]
fn no_network() {
    assert_absent(&[
        "std::net",
        "TcpStream",
        "UdpSocket",
        "reqwest",
        "hyper",
        "ureq",
    ]);
}

#[test]
fn no_file_writes() {
    assert_absent(&["std::fs", "File::create", "OpenOptions", "fs::write"]);
}
