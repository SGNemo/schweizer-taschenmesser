use serde::de::DeserializeOwned;
use tauri::{
    plugin::{PluginApi, PluginHandle},
    AppHandle, Runtime,
};

use crate::{models::*, Result};

const ANDROID_PACKAGE: &str = "io.github.sgnemo.taschenmesser.shareintent";

/// Registers the Kotlin plugin class (`ShareIntentPlugin`).
pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> Result<ShareIntent<R>> {
    let handle = api.register_android_plugin(ANDROID_PACKAGE, "ShareIntentPlugin")?;
    Ok(ShareIntent(handle))
}

pub struct ShareIntent<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> ShareIntent<R> {
    pub fn take_pending(&self) -> Result<Option<SharedContent>> {
        let shared: SharedContent = self.0.run_mobile_plugin("takePending", ())?;
        Ok((!shared.is_empty()).then_some(shared))
    }

    pub fn take_answers(&self) -> Result<Answers> {
        Ok(self.0.run_mobile_plugin("takeAnswers", ())?)
    }

    pub fn take_pending_file(&self) -> Result<PendingFile> {
        Ok(self.0.run_mobile_plugin("takePendingFile", ())?)
    }

    pub fn read_file(&self, path: String) -> Result<FileData> {
        Ok(self.0.run_mobile_plugin("readFile", PathArgs { path })?)
    }

    /// Copies the held exchange files into `request.dir` (Rust only: no permission grants the web
    /// view this command). Blocks until the copies are written.
    pub fn copy_shared(&self, request: CopyRequest) -> Result<Copied> {
        Ok(self.0.run_mobile_plugin("copyShared", request)?)
    }

    pub fn release_file(&self, path: String) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("releaseFile", PathArgs { path })?;
        Ok(())
    }
}
