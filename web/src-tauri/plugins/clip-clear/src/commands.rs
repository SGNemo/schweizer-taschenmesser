use tauri::{command, AppHandle, Runtime};

use crate::{models::*, ClipClearExt, Result};

/// Sets (or moves) the alarm that clears the copied secret `delayMs` from now.
#[command]
pub(crate) async fn schedule<R: Runtime>(
    app: AppHandle<R>,
    request: ScheduleRequest,
) -> Result<ScheduleResponse> {
    app.clip_clear().schedule(request)
}

/// Drops the alarm: the web app cleared the clipboard itself, or saw that it holds something else.
#[command]
pub(crate) async fn cancel<R: Runtime>(app: AppHandle<R>) -> Result<()> {
    app.clip_clear().cancel()
}
