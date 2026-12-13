//! Android backstop for the clipboard timer of copied secrets (vault passwords, codes). The web app clears a
//! copied secret after the set time (`core/platform/web.ts` `sensitiveClipboard`), but Android freezes the
//! app's timers in the background – exactly while the password is pasted into another app. This plugin sets
//! a system alarm for the same moment; its receiver clears the clipboard even when the app is frozen.
//!
//! In the background the app cannot read the clipboard, so the alarm clears blind – but only on time (at
//! most two minutes late; later it leaves the clipboard alone: the user may have copied something of their
//! own since). In front it first checks the clip's timestamp, never its content. Nothing is stored, nothing
//! is logged, the alarm carries only two times. Registered on Android only (`src/lib.rs` of the app); the
//! desktop stub only lets the crate build and test on Linux.

use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

#[cfg(not(target_os = "android"))]
mod desktop;
#[cfg(target_os = "android")]
mod mobile;

mod commands;
mod error;
mod models;

pub use error::{Error, Result};
pub use models::*;

#[cfg(not(target_os = "android"))]
use desktop::ClipClear;
#[cfg(target_os = "android")]
use mobile::ClipClear;

/// Access to the plugin from `App`, `AppHandle` and `Window`.
pub trait ClipClearExt<R: Runtime> {
    fn clip_clear(&self) -> &ClipClear<R>;
}

impl<R: Runtime, T: Manager<R>> ClipClearExt<R> for T {
    fn clip_clear(&self) -> &ClipClear<R> {
        self.state::<ClipClear<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("clip-clear")
        .invoke_handler(tauri::generate_handler![
            commands::schedule,
            commands::cancel
        ])
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            let plugin = mobile::init(app, api)?;
            #[cfg(not(target_os = "android"))]
            let plugin = desktop::init(app, api)?;
            app.manage(plugin);
            Ok(())
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_request_is_camel_case_like_the_web_app_sends_it() {
        let r: ScheduleRequest = serde_json::from_str(r#"{"delayMs":30000}"#).unwrap();
        assert_eq!(r.delay_ms, 30_000);
    }

    /// The Kotlin side resolves `{ set }` and the web app reads `set` (`core/platform/tauri/index.ts`):
    /// the command must pass it through, not drop it.
    #[test]
    fn the_response_passes_set_through() {
        let r: ScheduleResponse = serde_json::from_str(r#"{"set":true}"#).unwrap();
        assert!(r.set);
        assert_eq!(serde_json::to_string(&r).unwrap(), r#"{"set":true}"#);
    }
}
