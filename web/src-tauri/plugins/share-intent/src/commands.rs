use tauri::{command, AppHandle, Runtime};

use crate::{models::*, Result, ShareIntentExt};

/// The text or link shared with the app since the last call, or `None`. Returns each share once.
#[command]
pub(crate) async fn take_pending<R: Runtime>(app: AppHandle<R>) -> Result<Option<SharedContent>> {
    app.share_intent().take_pending()
}

/// The reminder buttons („Erledigt“, „+15 Min“) tapped since the last call, oldest first. Returns each tap once.
#[command]
pub(crate) async fn take_answers<R: Runtime>(app: AppHandle<R>) -> Result<Answers> {
    app.share_intent().take_answers()
}

/// The oldest bank file shared with the app (or `waiting` while its copy still runs).
#[command]
pub(crate) async fn take_pending_file<R: Runtime>(app: AppHandle<R>) -> Result<PendingFile> {
    app.share_intent().take_pending_file()
}

/// The bytes of a held copy, base64 (Android checks the path is inside its intake folder).
#[command]
pub(crate) async fn read_file<R: Runtime>(app: AppHandle<R>, path: String) -> Result<FileData> {
    app.share_intent().read_file(path)
}

/// Deletes a held copy (only inside the intake folder).
#[command]
pub(crate) async fn release_file<R: Runtime>(app: AppHandle<R>, path: String) -> Result<()> {
    app.share_intent().release_file(path)
}
