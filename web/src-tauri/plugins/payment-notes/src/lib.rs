//! Payment notifications as suggestions (finance, package 5; Android only). The Kotlin side holds a
//! `NotificationListenerService` whose first statement compares the posting package with the apps
//! the user ticked (an empty list – the default – means it returns at once). For a ticked app a
//! per-app parser turns title and text into amount, merchant and day; the raw text never leaves that
//! function, is never stored, logged or handed over. The three values wait in a small private queue
//! (at most 50, 14 days) until the web app drains it with `take_pending`. The listener never
//! dismisses, snoozes or answers a notification and the plugin has no network code. Rules:
//! `docs/rules/payment-notifications.md`. On other platforms the plugin reports nothing.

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
use desktop::PaymentNotes;
#[cfg(target_os = "android")]
use mobile::PaymentNotes;

/// Access to the plugin from `App`, `AppHandle` and `Window`.
pub trait PaymentNotesExt<R: Runtime> {
    fn payment_notes(&self) -> &PaymentNotes<R>;
}

impl<R: Runtime, T: Manager<R>> PaymentNotesExt<R> for T {
    fn payment_notes(&self) -> &PaymentNotes<R> {
        self.state::<PaymentNotes<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("payment-notes")
        .invoke_handler(tauri::generate_handler![
            commands::status,
            commands::set_apps,
            commands::open_access_settings,
            commands::take_pending,
            commands::clear_app,
            commands::switch_off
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
