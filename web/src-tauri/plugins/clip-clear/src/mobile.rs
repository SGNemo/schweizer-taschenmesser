use serde::de::DeserializeOwned;
use serde_json::Value;
use tauri::{
    plugin::{PluginApi, PluginHandle},
    AppHandle, Runtime,
};

use crate::{models::*, Result};

const ANDROID_PACKAGE: &str = "io.github.sgnemo.taschenmesser.clipclear";

/// Registers the Kotlin plugin class (`ClipClearPlugin`).
pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> Result<ClipClear<R>> {
    let handle = api.register_android_plugin(ANDROID_PACKAGE, "ClipClearPlugin")?;
    Ok(ClipClear(handle))
}

pub struct ClipClear<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> ClipClear<R> {
    pub fn schedule(&self, request: ScheduleRequest) -> Result<ScheduleResponse> {
        self.0
            .run_mobile_plugin::<ScheduleResponse>("schedule", request)
            .map_err(Into::into)
    }

    pub fn cancel(&self) -> Result<()> {
        self.0
            .run_mobile_plugin::<Value>("cancel", ())
            .map(drop)
            .map_err(Into::into)
    }
}
