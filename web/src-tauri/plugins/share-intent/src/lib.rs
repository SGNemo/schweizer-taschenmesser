//! Android "Share" target. Other apps hand text or a link to the app through `ACTION_SEND`; the
//! Kotlin side (`ShareIntentPlugin`) keeps the latest share until the web app asks for it with
//! `take_pending`, which returns it once. Everything else (what to suggest, where to save) is
//! the web app's job (`web/src/quickCapture`). Bank files (finance, package 4b) are copied by the
//! Kotlin side into the app's private `filesDir/intake/` after its checks; `take_pending_file`
//! hands over the oldest one (path, name, size – no path when it was refused), `read_file` its
//! bytes and `release_file` deletes it; both refuse any path outside that folder. Images and
//! other files for the device exchange (package 3) are held as URIs; `take_pending` only counts
//! them, and the shell (never the web view: `copy_shared` is no command here) has them copied into
//! the folder it names. On other platforms the plugin reports nothing.
//! A tapped reminder button (planner „Erinnern um“: `done`, `later15`) opens the app; the Kotlin side keeps the
//! notification id and the button until `take_answers` (the notification plugin's own event can come before the
//! page listens).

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
use desktop::ShareIntent;
#[cfg(target_os = "android")]
use mobile::ShareIntent;

/// Access to the plugin from `App`, `AppHandle` and `Window`.
pub trait ShareIntentExt<R: Runtime> {
    fn share_intent(&self) -> &ShareIntent<R>;
}

impl<R: Runtime, T: Manager<R>> ShareIntentExt<R> for T {
    fn share_intent(&self) -> &ShareIntent<R> {
        self.state::<ShareIntent<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("share-intent")
        .invoke_handler(tauri::generate_handler![
            commands::take_pending,
            commands::take_pending_file,
            commands::take_answers,
            commands::read_file,
            commands::release_file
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
