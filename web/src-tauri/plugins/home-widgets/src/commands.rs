use tauri::{command, AppHandle, Runtime};

use crate::{models::*, HomeWidgetsExt, Result};

/// Replaces the snapshot of the widget „Heute“ and redraws every placed one.
#[command]
pub(crate) async fn set_today<R: Runtime>(app: AppHandle<R>, request: TodayRequest) -> Result<()> {
    app.home_widgets().set_today(request)
}

/// Replaces the snapshot of the widget „Wetter“ and redraws every placed one.
#[command]
pub(crate) async fn set_weather<R: Runtime>(
    app: AppHandle<R>,
    request: WeatherRequest,
) -> Result<()> {
    app.home_widgets().set_weather(request)
}
