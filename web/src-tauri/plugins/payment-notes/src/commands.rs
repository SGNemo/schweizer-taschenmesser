use tauri::{command, AppHandle, Runtime};

use crate::{models::*, PaymentNotesExt, Result};

/// Whether Android grants the access, and Nemo's apps (installed, ticked).
#[command]
pub(crate) async fn status<R: Runtime>(app: AppHandle<R>) -> Result<Status> {
    app.payment_notes().status()
}

/// The ticked apps (unknown ids are dropped on the Kotlin side); a non-empty list asks for a rebind.
#[command]
pub(crate) async fn set_apps<R: Runtime>(app: AppHandle<R>, ids: Vec<String>) -> Result<()> {
    app.payment_notes().set_apps(ids)
}

/// Opens Android's page for notification access.
#[command]
pub(crate) async fn open_access_settings<R: Runtime>(app: AppHandle<R>) -> Result<()> {
    app.payment_notes().open_access_settings()
}

/// Every waiting suggestion, once (the private queue is emptied).
#[command]
pub(crate) async fn take_pending<R: Runtime>(app: AppHandle<R>) -> Result<Vec<PaymentNote>> {
    app.payment_notes().take_pending()
}

/// Drops the waiting suggestions of one app.
#[command]
pub(crate) async fn clear_app<R: Runtime>(app: AppHandle<R>, id: String) -> Result<()> {
    app.payment_notes().clear_app(id)
}

/// Empties the list and the queue; the listener stops reading and unbinds.
#[command]
pub(crate) async fn switch_off<R: Runtime>(app: AppHandle<R>) -> Result<()> {
    app.payment_notes().switch_off()
}
