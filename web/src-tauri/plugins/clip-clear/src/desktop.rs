//! Desktop timers keep running while the window is hidden; the web app's own timer clears the clipboard.

use serde::de::DeserializeOwned;
use tauri::{plugin::PluginApi, AppHandle, Runtime};

use crate::{models::*, Result};

pub fn init<R: Runtime, C: DeserializeOwned>(
    app: &AppHandle<R>,
    _api: PluginApi<R, C>,
) -> Result<ClipClear<R>> {
    Ok(ClipClear(app.clone()))
}

pub struct ClipClear<R: Runtime>(#[allow(dead_code)] AppHandle<R>);

impl<R: Runtime> ClipClear<R> {
    pub fn schedule(&self, _request: ScheduleRequest) -> Result<ScheduleResponse> {
        Ok(ScheduleResponse { set: false })
    }

    pub fn cancel(&self) -> Result<()> {
        Ok(())
    }
}
