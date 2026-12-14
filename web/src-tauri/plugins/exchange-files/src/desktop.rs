//! The desktop has Rust's own dialogs (`src/exchange.rs`); this stub says `unsupported`.

use serde::de::DeserializeOwned;
use tauri::{plugin::PluginApi, AppHandle, Runtime};

use crate::{Clip, Error, FileRequest, PickRequest, Picked, Result, Saved};

pub fn init<R: Runtime, C: DeserializeOwned>(
    app: &AppHandle<R>,
    _api: PluginApi<R, C>,
) -> Result<ExchangeFiles<R>> {
    Ok(ExchangeFiles(app.clone()))
}

pub struct ExchangeFiles<R: Runtime>(#[allow(dead_code)] AppHandle<R>);

impl<R: Runtime> ExchangeFiles<R> {
    pub fn pick(&self, _request: PickRequest) -> Result<Picked> {
        Err(Error::Unsupported)
    }

    pub fn read_clip(&self) -> Result<Clip> {
        Err(Error::Unsupported)
    }

    pub fn share(&self, _request: FileRequest) -> Result<()> {
        Err(Error::Unsupported)
    }

    pub fn save(&self, _request: FileRequest) -> Result<Saved> {
        Err(Error::Unsupported)
    }
}
