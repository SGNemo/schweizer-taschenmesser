//! Windows only, device exchange (package 2c): files dropped on the exchange page reach Rust as
//! paths without the page ever seeing one. The main window keeps `dragDropEnabled: false` (the
//! in-page drags of todos, planner and notes need HTML5 drops), so Tauri's native drop event is not
//! there; instead the page hands the dropped `File` objects to WebView2 with
//! `chrome.webview.postMessageWithAdditionalObjects("nemo-exchange-drop:<device>", files)` and
//! WebView2 gives Rust each file's path (`ICoreWebView2File`). The page gets no path back, only
//! `exchange://dropped` with the tokens.
//!
//! Only the main window's webview is hooked (never a browser tab), only messages from the app's own
//! origin count, only the exact message shape, at most 20 files. Queuing and every check (granted
//! device, no mouse/keyboard remote session) are the same as for the file dialog
//! (`exchange::dropped`). Tauri's own IPC handler sees the same message too, cannot read it as a
//! command and only writes a `console.error` into the page (accepted). Nothing is logged.

use tauri::{AppHandle, Manager as _};
use webview2_com::{
    take_pwstr,
    Microsoft::Web::WebView2::Win32::{
        ICoreWebView2File, ICoreWebView2WebMessageReceivedEventArgs2,
    },
    WebMessageReceivedEventHandler,
};
use windows_next::core::{Interface, PWSTR};

const PREFIX: &str = "nemo-exchange-drop:";

/// The device a drop message names: exactly `nemo-exchange-drop:` and 64 lowercase hex digits.
pub fn device_of(message: &str) -> Option<&str> {
    let peer = message.strip_prefix(PREFIX)?;
    (peer.len() == 64
        && peer
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)))
    .then_some(peer)
}

/// Whether a message came from the app's own page (not a site in some frame).
fn own_origin(source: &str) -> bool {
    source.starts_with("http://tauri.localhost/")
        || source.starts_with("https://tauri.localhost/")
        || source.starts_with("tauri://localhost/")
        || (cfg!(debug_assertions) && source.starts_with("http://localhost:"))
}

/// Hooks the main window once it exists.
pub fn hook(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let app = app.clone();
    let _ = window.with_webview(move |platform| unsafe {
        let Ok(core) = platform.controller().CoreWebView2() else {
            return;
        };
        let handler = WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else {
                return Ok(());
            };
            let mut source = PWSTR::null();
            args.Source(&mut source)?;
            let source = take_pwstr(source);
            let mut text = PWSTR::null();
            // not a string message: not ours
            if args.TryGetWebMessageAsString(&mut text).is_err() {
                return Ok(());
            }
            let text = take_pwstr(text);
            let Some(peer) = device_of(&text) else {
                return Ok(());
            };
            if !own_origin(&source) {
                return Ok(());
            }
            let Ok(args2) = args.cast::<ICoreWebView2WebMessageReceivedEventArgs2>() else {
                return Ok(());
            };
            let Ok(objects) = args2.AdditionalObjects() else {
                return Ok(());
            };
            let mut count = 0u32;
            objects.Count(&mut count)?;
            let mut paths = Vec::new();
            for i in 0..count.min(20) {
                let Ok(object) = objects.GetValueAtIndex(i) else {
                    continue;
                };
                let Ok(file) = object.cast::<ICoreWebView2File>() else {
                    continue;
                };
                let mut path = PWSTR::null();
                if file.Path(&mut path).is_ok() {
                    paths.push(std::path::PathBuf::from(take_pwstr(path)));
                }
            }
            if !paths.is_empty() {
                crate::exchange::dropped(&app, peer, paths);
            }
            Ok(())
        }));
        let mut token = 0i64;
        let _ = core.add_WebMessageReceived(&handler, &mut token);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_exact_drop_message_names_a_device() {
        let peer = "ab".repeat(32);
        assert_eq!(device_of(&format!("{PREFIX}{peer}")), Some(peer.as_str()));
        assert_eq!(device_of(&format!("{PREFIX}{}", "AB".repeat(32))), None);
        assert_eq!(device_of(&format!("{PREFIX}{peer}x")), None);
        assert_eq!(device_of(&peer), None);
        assert_eq!(device_of("{\"cmd\":\"x\"}"), None);
    }

    #[test]
    fn only_the_apps_own_page_may_drop() {
        assert!(own_origin("http://tauri.localhost/exchange"));
        assert!(!own_origin("https://example.com/"));
        assert!(!own_origin("http://tauri.localhost.example.com/"));
    }
}
