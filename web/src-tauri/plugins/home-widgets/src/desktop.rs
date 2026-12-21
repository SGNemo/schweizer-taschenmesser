//! Desktop has no home-screen widgets; the tray's „Heute“ block is its counterpart (`src/capture.rs`).

use serde::de::DeserializeOwned;
use tauri::{plugin::PluginApi, AppHandle, Runtime};

use crate::{models::*, Result};

pub fn init<R: Runtime, C: DeserializeOwned>(
    app: &AppHandle<R>,
    _api: PluginApi<R, C>,
) -> Result<HomeWidgets<R>> {
    Ok(HomeWidgets(app.clone()))
}

pub struct HomeWidgets<R: Runtime>(#[allow(dead_code)] AppHandle<R>);

impl<R: Runtime> HomeWidgets<R> {
    pub fn set_today(&self, _request: TodayRequest) -> Result<()> {
        Ok(())
    }

    pub fn set_list(&self, _command: &str, _request: TodayRequest) -> Result<()> {
        Ok(())
    }

    pub fn set_weather(&self, _request: WeatherRequest) -> Result<()> {
        Ok(())
    }
}
