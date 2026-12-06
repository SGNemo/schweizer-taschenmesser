//! The screenshot tool's native snip (desktop; works on Windows, says unsupported elsewhere): a
//! thin wrapper around the `screen-snip` crate. The overlay runs on a thread of its own; the app's
//! windows are kept out of the frozen picture on the main thread (they own them). The result goes
//! straight to the clipboard and back to the page as PNG; nothing is stored, sent or logged.
//!
//! A global key (off until set in the settings) starts the same snip from anywhere; its result goes
//! to the clipboard only and a quiet system notice says how it ended.
//!
//! Answer layout (one binary response, no base64): 4 bytes little-endian length of a JSON header,
//! the header (`status`, `width`, `height`, `copied`, `captureMs`, `shownMs`), then the PNG bytes
//! (none unless `status` is `done`).

use serde::Deserialize;
use serde_json::Value;
use std::sync::Mutex;
use tauri::{ipc::Response, AppHandle, Manager as _, State};
use tauri_plugin_global_shortcut::Shortcut;

#[derive(Deserialize, Clone)]
pub struct SnipTexts {
    idle: String,
    adjust: String,
    confirm: String,
    cancel: String,
}

/// Everything the global snip key needs to say, in the app's language (Rust knows no strings):
/// the overlay's texts and the system notice afterwards. Held only while a key is set.
#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SnipKeyTexts {
    overlay: SnipTexts,
    /// The notice's title (the tool's name).
    title: String,
    copied: String,
    not_copied: String,
    failed: String,
}

/// The global snip key (off until the user sets one) and the texts it uses.
#[derive(Default)]
pub struct SnipKey {
    key: Mutex<Option<Shortcut>>,
    texts: Mutex<Option<SnipKeyTexts>>,
}

/// How a snip from the global key ended, as far as the notice cares.
#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum KeyEnd {
    Copied,
    NotCopied,
    Failed,
    /// Cancelled, a snip already running, or no native snip here: nothing to tell.
    Quiet,
}

/// The notice's body for an end, or none (a cancel is the user's own act and says nothing).
fn key_notice(texts: &SnipKeyTexts, end: KeyEnd) -> Option<&str> {
    match end {
        KeyEnd::Copied => Some(&texts.copied),
        KeyEnd::NotCopied => Some(&texts.not_copied),
        KeyEnd::Failed => Some(&texts.failed),
        KeyEnd::Quiet => None,
    }
}

fn frame(header: &Value, png: &[u8]) -> Vec<u8> {
    let head = header.to_string().into_bytes();
    let mut out = Vec::with_capacity(4 + head.len() + png.len());
    out.extend_from_slice(&(head.len() as u32).to_le_bytes());
    out.extend_from_slice(&head);
    out.extend_from_slice(png);
    out
}

fn answer(header: Value, png: &[u8]) -> Response {
    Response::new(frame(&header, png))
}

#[cfg(windows)]
mod imp {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::Instant;

    use screen_snip::{HiddenFromCapture, Options, Outcome, Texts, Timings};
    use serde_json::json;
    use tauri::{ipc::Response, AppHandle, Manager as _};
    use tauri_plugin_clipboard_manager::ClipboardExt as _;

    use super::{answer, KeyEnd, SnipTexts};

    /// One snip at a time (a second click or key press while the overlay is up is ignored).
    static BUSY: AtomicBool = AtomicBool::new(false);

    struct Busy;
    impl Drop for Busy {
        fn drop(&mut self) {
            BUSY.store(false, Ordering::SeqCst);
        }
    }

    pub enum Snipped {
        Busy,
        Unsupported,
        Failed(Option<&'static str>),
        Cancelled(Timings),
        /// Already on the clipboard when `copied`.
        Taken {
            width: u32,
            height: u32,
            rgba: Vec<u8>,
            copied: bool,
            timings: Timings,
        },
    }

    /// Runs `f` on the main thread and waits for its result.
    async fn on_main<T: Send + 'static>(
        app: &AppHandle,
        f: impl FnOnce() -> T + Send + 'static,
    ) -> Option<T> {
        let (tx, rx) = tokio::sync::oneshot::channel();
        app.run_on_main_thread(move || {
            let _ = tx.send(f());
        })
        .ok()?;
        rx.await.ok()
    }

    /// Freezes, lets the user pick, and puts the result on the clipboard.
    pub async fn take(app: &AppHandle, texts: SnipTexts, hide_self: bool) -> Snipped {
        let started = Instant::now();
        if BUSY.swap(true, Ordering::SeqCst) {
            return Snipped::Busy;
        }
        let _busy = Busy;
        let hidden = if hide_self {
            let hwnds: Vec<isize> = app
                .webview_windows()
                .values()
                .filter_map(|w| w.hwnd().ok())
                .map(|h| h.0 as isize)
                .collect();
            on_main(app, move || HiddenFromCapture::new(&hwnds)).await
        } else {
            None
        };
        let options = Options {
            texts: Texts {
                idle: texts.idle,
                adjust: texts.adjust,
                confirm: texts.confirm,
                cancel: texts.cancel,
            },
            flush_first: hidden.as_ref().is_some_and(|h| !h.is_empty()),
            started: Some(started),
        };
        let (tx, rx) = tokio::sync::oneshot::channel();
        let spawned = std::thread::Builder::new()
            .name("screen-snip".into())
            .spawn(move || {
                let _ = tx.send(screen_snip::run(options));
            });
        let result = match spawned {
            Ok(_) => rx.await.ok(),
            Err(_) => None,
        };
        if let Some(h) = hidden {
            on_main(app, move || h.restore()).await;
        }
        match result {
            None => Snipped::Failed(None),
            Some(Err(screen_snip::Error::Unsupported)) => Snipped::Unsupported,
            Some(Err(screen_snip::Error::System(step))) => Snipped::Failed(Some(step)),
            Some(Ok((Outcome::Cancelled, t))) => Snipped::Cancelled(t),
            Some(Ok((
                Outcome::Taken {
                    width,
                    height,
                    rgba,
                },
                t,
            ))) => {
                // The clipboard first: that is where the user looks next.
                let copied = app
                    .clipboard()
                    .write_image(&tauri::image::Image::new(&rgba, width, height))
                    .is_ok();
                Snipped::Taken {
                    width,
                    height,
                    rgba,
                    copied,
                    timings: t,
                }
            }
        }
    }

    /// The page's snip: the answer frame with the PNG.
    pub async fn snip(app: AppHandle, texts: SnipTexts, hide_self: bool) -> Response {
        match take(&app, texts, hide_self).await {
            Snipped::Busy => answer(json!({ "status": "busy" }), &[]),
            Snipped::Unsupported => answer(json!({ "status": "unsupported" }), &[]),
            Snipped::Failed(None) => answer(json!({ "status": "failed" }), &[]),
            Snipped::Failed(Some(step)) => answer(json!({ "status": "failed", "step": step }), &[]),
            Snipped::Cancelled(t) => answer(
                json!({
                    "status": "cancelled",
                    "captureMs": t.captured.as_millis() as u64,
                    "shownMs": t.shown.as_millis() as u64,
                }),
                &[],
            ),
            Snipped::Taken {
                width,
                height,
                rgba,
                copied,
                timings: t,
            } => {
                let Ok(png) = screen_snip::pixels::encode_png(width, height, &rgba) else {
                    return answer(json!({ "status": "failed", "step": "png" }), &[]);
                };
                answer(
                    json!({
                        "status": "done",
                        "width": width,
                        "height": height,
                        "copied": copied,
                        "captureMs": t.captured.as_millis() as u64,
                        "shownMs": t.shown.as_millis() as u64,
                    }),
                    &png,
                )
            }
        }
    }

    /// The global key's snip: clipboard only (no PNG, the page is not involved), Nemo's own
    /// windows always out of the picture, as the system tool does.
    pub async fn snip_for_key(app: &AppHandle, texts: SnipTexts) -> KeyEnd {
        match take(app, texts, true).await {
            Snipped::Taken { copied: true, .. } => KeyEnd::Copied,
            Snipped::Taken { copied: false, .. } => KeyEnd::NotCopied,
            Snipped::Failed(_) => KeyEnd::Failed,
            Snipped::Busy | Snipped::Unsupported | Snipped::Cancelled(_) => KeyEnd::Quiet,
        }
    }
}

/// Freezes the screens and lets the user pick a region or a window (see the module doc).
/// `hide_self`: keep Nemo's own windows out of the picture.
#[tauri::command]
pub async fn screen_snip(app: AppHandle, texts: SnipTexts, hide_self: bool) -> Response {
    #[cfg(windows)]
    {
        imp::snip(app, texts, hide_self).await
    }
    #[cfg(not(windows))]
    {
        let _ = (
            app,
            texts.idle,
            texts.adjust,
            texts.confirm,
            texts.cancel,
            hide_self,
        );
        answer(serde_json::json!({ "status": "unsupported" }), &[])
    }
}

/// The global key was pressed: snip in the background, then a quiet system notice (Nemo need not
/// be in front, and may sit in the tray). The notice says only how it ended, never what is on it.
fn snip_from_key(app: &AppHandle) {
    let texts = app
        .try_state::<SnipKey>()
        .and_then(|s| s.texts.lock().ok().and_then(|t| t.clone()));
    let Some(texts) = texts else {
        return;
    };
    #[cfg(windows)]
    {
        use tauri_plugin_notification::NotificationExt as _;
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            let end = imp::snip_for_key(&app, texts.overlay.clone()).await;
            if let Some(body) = key_notice(&texts, end) {
                let _ = app
                    .notification()
                    .builder()
                    .title(&texts.title)
                    .body(body)
                    .show();
            }
        });
    }
    #[cfg(not(windows))]
    let _ = (
        &texts.title,
        &texts.overlay,
        key_notice(&texts, KeyEnd::Quiet),
    );
}

/// Sets the global snip key (`None` removes it), with the texts it will use. Same contract and
/// error codes as `capture_set_hotkey`. Windows only: elsewhere a key is refused (`failed`).
#[tauri::command]
pub fn desktop_set_snip_hotkey(
    app: AppHandle,
    state: State<'_, SnipKey>,
    accelerator: Option<String>,
    texts: Option<SnipKeyTexts>,
) -> Result<(), String> {
    let wanted = accelerator
        .as_deref()
        .map(str::trim)
        .filter(|a| !a.is_empty());
    if wanted.is_some() && (!cfg!(windows) || texts.is_none()) {
        return Err("failed".into());
    }
    crate::capture::set_hotkey(&app, &state.key, wanted, snip_from_key).map_err(str::to_owned)?;
    if let Ok(mut held) = state.texts.lock() {
        *held = if wanted.is_some() { texts } else { None };
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn frame_puts_the_header_length_first() {
        let bytes = frame(&json!({ "status": "done" }), &[1, 2, 3]);
        let len = u32::from_le_bytes(bytes[..4].try_into().unwrap()) as usize;
        let head: Value = serde_json::from_slice(&bytes[4..4 + len]).unwrap();
        assert_eq!(head["status"], "done");
        assert_eq!(&bytes[4 + len..], &[1, 2, 3]);
    }

    fn texts() -> SnipKeyTexts {
        serde_json::from_value(json!({
            "overlay": { "idle": "i", "adjust": "a", "confirm": "c", "cancel": "x" },
            "title": "T",
            "copied": "copied",
            "notCopied": "not copied",
            "failed": "failed",
        }))
        .unwrap()
    }

    #[test]
    fn the_key_notice_says_only_how_it_ended() {
        let t = texts();
        assert_eq!(key_notice(&t, KeyEnd::Copied), Some("copied"));
        assert_eq!(key_notice(&t, KeyEnd::NotCopied), Some("not copied"));
        assert_eq!(key_notice(&t, KeyEnd::Failed), Some("failed"));
        // a cancel is the user's own act: no notice
        assert_eq!(key_notice(&t, KeyEnd::Quiet), None);
    }
}
