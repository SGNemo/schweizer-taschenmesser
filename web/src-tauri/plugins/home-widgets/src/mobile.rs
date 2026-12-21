use serde::de::DeserializeOwned;
use serde_json::Value;
use tauri::{
    plugin::{PluginApi, PluginHandle},
    AppHandle, Runtime,
};

use crate::{models::*, Result};

const ANDROID_PACKAGE: &str = "io.github.sgnemo.taschenmesser.homewidgets";

/// Registers the Kotlin plugin class (`HomeWidgetsPlugin`).
pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> Result<HomeWidgets<R>> {
    let handle = api.register_android_plugin(ANDROID_PACKAGE, "HomeWidgetsPlugin")?;
    Ok(HomeWidgets(handle))
}

pub struct HomeWidgets<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> HomeWidgets<R> {
    pub fn set_today(&self, request: TodayRequest) -> Result<()> {
        self.0
            .run_mobile_plugin::<Value>("setToday", request)
            .map(drop)
            .map_err(Into::into)
    }

    /// A list widget's snapshot (`setCalendar`, `setMail`): the same shape as „Heute“.
    pub fn set_list(&self, command: &str, request: TodayRequest) -> Result<()> {
        self.0
            .run_mobile_plugin::<Value>(command, request)
            .map(drop)
            .map_err(Into::into)
    }

    pub fn set_weather(&self, request: WeatherRequest) -> Result<()> {
        self.0
            .run_mobile_plugin::<Value>("setWeather", request)
            .map(drop)
            .map_err(Into::into)
    }
}
