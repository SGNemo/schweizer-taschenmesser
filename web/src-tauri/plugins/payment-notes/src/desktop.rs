//! Only the Android app reads payment notifications: elsewhere there is nothing to read.

use serde::de::DeserializeOwned;
use tauri::{plugin::PluginApi, AppHandle, Runtime};

use crate::{models::*, Result};

pub fn init<R: Runtime, C: DeserializeOwned>(
    app: &AppHandle<R>,
    _api: PluginApi<R, C>,
) -> Result<PaymentNotes<R>> {
    Ok(PaymentNotes(app.clone()))
}

pub struct PaymentNotes<R: Runtime>(#[allow(dead_code)] AppHandle<R>);

impl<R: Runtime> PaymentNotes<R> {
    pub fn status(&self) -> Result<Status> {
        Ok(Status::default())
    }

    pub fn set_apps(&self, _ids: Vec<String>) -> Result<()> {
        Err(crate::Error::Unsupported)
    }

    pub fn open_access_settings(&self) -> Result<()> {
        Err(crate::Error::Unsupported)
    }

    pub fn take_pending(&self) -> Result<Vec<PaymentNote>> {
        Ok(Vec::new())
    }

    pub fn clear_app(&self, _id: String) -> Result<()> {
        Ok(())
    }

    pub fn switch_off(&self) -> Result<()> {
        Ok(())
    }
}
