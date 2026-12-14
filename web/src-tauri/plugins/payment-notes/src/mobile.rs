use serde::de::DeserializeOwned;
use tauri::{
    plugin::{PluginApi, PluginHandle},
    AppHandle, Runtime,
};

use crate::{models::*, Result};

const ANDROID_PACKAGE: &str = "io.github.sgnemo.taschenmesser.paymentnotes";

/// Registers the Kotlin plugin class (`PaymentNotesPlugin`).
pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> Result<PaymentNotes<R>> {
    let handle = api.register_android_plugin(ANDROID_PACKAGE, "PaymentNotesPlugin")?;
    Ok(PaymentNotes(handle))
}

pub struct PaymentNotes<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> PaymentNotes<R> {
    pub fn status(&self) -> Result<Status> {
        Ok(self.0.run_mobile_plugin("status", ())?)
    }

    pub fn set_apps(&self, ids: Vec<String>) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("setApps", AppsArgs { ids })?;
        Ok(())
    }

    pub fn open_access_settings(&self) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("openAccessSettings", ())?;
        Ok(())
    }

    pub fn take_pending(&self) -> Result<Vec<PaymentNote>> {
        let pending: Pending = self.0.run_mobile_plugin("takePending", ())?;
        Ok(pending.notes)
    }

    pub fn clear_app(&self, id: String) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("clearApp", AppArgs { id })?;
        Ok(())
    }

    pub fn switch_off(&self) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("switchOff", ())?;
        Ok(())
    }
}
