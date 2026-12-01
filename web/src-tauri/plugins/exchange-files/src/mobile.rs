use serde::de::DeserializeOwned;
use tauri::{
    plugin::{PluginApi, PluginHandle},
    AppHandle, Runtime,
};

use crate::{Clip, FileRequest, PickRequest, Picked, Result, Saved};

const ANDROID_PACKAGE: &str = "io.github.sgnemo.taschenmesser.exchangefiles";

/// Registers the Kotlin plugin class (`ExchangeFilesPlugin`).
pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> Result<ExchangeFiles<R>> {
    let handle = api.register_android_plugin(ANDROID_PACKAGE, "ExchangeFilesPlugin")?;
    Ok(ExchangeFiles(handle))
}

pub struct ExchangeFiles<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> ExchangeFiles<R> {
    /// The system picker (several files); the copies land in `request.dir`. Blocks until the user
    /// is done and the copies are written.
    pub fn pick(&self, request: PickRequest) -> Result<Picked> {
        self.0
            .run_mobile_plugin("pick", request)
            .map_err(Into::into)
    }

    /// The clipboard's text, read once on the user's tap (never in the background).
    pub fn read_clip(&self) -> Result<Clip> {
        self.0
            .run_mobile_plugin("readClip", ())
            .map_err(Into::into)
    }

    /// The share sheet for one received file.
    pub fn share(&self, request: FileRequest) -> Result<()> {
        self.0
            .run_mobile_plugin("share", request)
            .map_err(Into::into)
    }

    /// The system's „Speichern unter“ dialog; the file is copied where the user chose.
    pub fn save(&self, request: FileRequest) -> Result<Saved> {
        self.0
            .run_mobile_plugin("save", request)
            .map_err(Into::into)
    }
}
