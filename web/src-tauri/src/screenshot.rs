//! The screenshot tool's native snip (desktop; works on Windows, says unsupported elsewhere): a
//! thin wrapper around the `screen-snip` crate. The overlay runs on a thread of its own; the app's
//! windows are kept out of the frozen picture on the main thread (they own them). The result goes
//! straight to the clipboard and back to the page as PNG; nothing is stored, sent or logged.
//!
//! Answer layout (one binary response, no base64): 4 bytes little-endian length of a JSON header,
//! the header (`status`, `width`, `height`, `copied`, `captureMs`, `shownMs`), then the PNG bytes
//! (none unless `status` is `done`).

use serde::Deserialize;
use serde_json::Value;
use tauri::{ipc::Response, AppHandle};

#[derive(Deserialize)]
pub struct SnipTexts {
    idle: String,
    adjust: String,
    confirm: String,
    cancel: String,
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

    use screen_snip::{HiddenFromCapture, Options, Outcome, Texts};
    use serde_json::json;
    use tauri::{ipc::Response, AppHandle, Manager as _};
    use tauri_plugin_clipboard_manager::ClipboardExt as _;

    use super::{answer, SnipTexts};

    /// One snip at a time (a second click while the overlay is up is ignored).
    static BUSY: AtomicBool = AtomicBool::new(false);

    struct Busy;
    impl Drop for Busy {
        fn drop(&mut self) {
            BUSY.store(false, Ordering::SeqCst);
        }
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

    pub async fn snip(app: AppHandle, texts: SnipTexts, hide_self: bool) -> Response {
        let started = Instant::now();
        if BUSY.swap(true, Ordering::SeqCst) {
            return answer(json!({ "status": "busy" }), &[]);
        }
        let _busy = Busy;
        let hidden = if hide_self {
            let hwnds: Vec<isize> = app
                .webview_windows()
                .values()
                .filter_map(|w| w.hwnd().ok())
                .map(|h| h.0 as isize)
                .collect();
            on_main(&app, move || HiddenFromCapture::new(&hwnds)).await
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
            on_main(&app, move || h.restore()).await;
        }
        let Some(result) = result else {
            return answer(json!({ "status": "failed" }), &[]);
        };
        match result {
            Err(screen_snip::Error::Unsupported) => answer(json!({ "status": "unsupported" }), &[]),
            Err(screen_snip::Error::System(step)) => {
                answer(json!({ "status": "failed", "step": step }), &[])
            }
            Ok((Outcome::Cancelled, t)) => answer(
                json!({
                    "status": "cancelled",
                    "captureMs": t.captured.as_millis() as u64,
                    "shownMs": t.shown.as_millis() as u64,
                }),
                &[],
            ),
            Ok((
                Outcome::Taken {
                    width,
                    height,
                    rgba,
                },
                t,
            )) => {
                // The clipboard first: that is where the user looks next.
                let copied = app
                    .clipboard()
                    .write_image(&tauri::image::Image::new(&rgba, width, height))
                    .is_ok();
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
}
