//! Android only, device exchange (package 2c): the system file picker, the share sheet and
//! „Speichern unter“; package 4: the clipboard's text on the user's tap („Zwischenablage senden“). **No command:** the web view cannot call this plugin; the shell does, from
//! Rust, with paths that only Rust knows (`src/exchange_client.rs`): the picker copies into a
//! folder of the app's cache that Rust names, the share sheet and the save dialog read one received
//! file Rust looked up by its token. Kotlin checks each path again (inside the app's own folders).
//! Desktop builds compile a stub that says `unsupported`. Nothing is logged.

use serde::{Deserialize, Serialize};
use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

#[cfg(not(target_os = "android"))]
mod desktop;
#[cfg(target_os = "android")]
mod mobile;

#[cfg(not(target_os = "android"))]
use desktop::ExchangeFiles;
#[cfg(target_os = "android")]
use mobile::ExchangeFiles;

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("unsupported")]
    Unsupported,
    #[cfg(target_os = "android")]
    #[error(transparent)]
    PluginInvoke(#[from] tauri::plugin::mobile::PluginInvokeError),
}

pub type Result<T> = std::result::Result<T, Error>;

/// What the picker copied: the cache tokens (`<dir>/<32 hex>` plus `<token>.name`), and how many
/// files it left out (over the cap, or unreadable).
#[derive(Debug, Default, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Picked {
    #[serde(default)]
    pub tokens: Vec<String>,
    #[serde(default)]
    pub too_large: u32,
    #[serde(default)]
    pub unreadable: u32,
}

/// One received file for the share sheet or the save dialog.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileRequest {
    /// The folder of received files (Kotlin checks `path` is inside it).
    pub root: String,
    pub path: String,
    pub name: String,
    pub mime: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PickRequest {
    /// The folder the copies go to (inside the app's cache).
    pub dir: String,
    /// The most bytes all copies together may take.
    pub cap: u64,
}

/// The clipboard as read on the user's tap: its text (none: empty, an image, no access) and whether
/// the app that copied it marked it sensitive (`ClipDescription.EXTRA_IS_SENSITIVE`).
#[derive(Debug, Default, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Clip {
    #[serde(default)]
    pub text: Option<String>,
    #[serde(default)]
    pub sensitive: bool,
}

#[derive(Debug, Default, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    #[serde(default)]
    pub saved: bool,
}

/// Access from `App`, `AppHandle` and `Window`.
pub trait ExchangeFilesExt<R: Runtime> {
    fn exchange_files(&self) -> &ExchangeFiles<R>;
}

impl<R: Runtime, T: Manager<R>> ExchangeFilesExt<R> for T {
    fn exchange_files(&self) -> &ExchangeFiles<R> {
        self.state::<ExchangeFiles<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("exchange-files")
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            let files = mobile::init(app, api)?;
            #[cfg(not(target_os = "android"))]
            let files = desktop::init(app, api)?;
            app.manage(files);
            Ok(())
        })
        .build()
}
