//! Android home-screen widgets: „Schnellzugriff“ (four buttons: Erfassen, Planer, Wetter, Suchen) and „Heute“
//! (today's next entries with their time). A widget is native and cannot read the app's database in the web view,
//! so the web app hands over a small, already worded snapshot (`set_today`) whenever today's entries change; the
//! Kotlin side keeps it in the app's private preferences and redraws the placed widgets. Only what the widget
//! shows is handed over: titles of ToDos and appointments (the same selection as the Windows tray, never amounts,
//! the vault or note contents), or only a count when the person switched titles off.
//!
//! A tap only starts the app with one of the fixed screen names of the `share-intent` plugin (its `OPEN` extra);
//! no data travels with it. Nothing is logged, nothing goes over the network. Registered on Android only
//! (`src/lib.rs` of the app); the desktop stub only lets the crate build and test on Linux.

use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

#[cfg(not(target_os = "android"))]
mod desktop;
#[cfg(target_os = "android")]
mod mobile;

mod commands;
mod error;
mod models;

pub use error::{Error, Result};
pub use models::*;

#[cfg(not(target_os = "android"))]
use desktop::HomeWidgets;
#[cfg(target_os = "android")]
use mobile::HomeWidgets;

/// Access to the plugin from `App`, `AppHandle` and `Window`.
pub trait HomeWidgetsExt<R: Runtime> {
    fn home_widgets(&self) -> &HomeWidgets<R>;
}

impl<R: Runtime, T: Manager<R>> HomeWidgetsExt<R> for T {
    fn home_widgets(&self) -> &HomeWidgets<R> {
        self.state::<HomeWidgets<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("home-widgets")
        .invoke_handler(tauri::generate_handler![commands::set_today])
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            let plugin = mobile::init(app, api)?;
            #[cfg(not(target_os = "android"))]
            let plugin = desktop::init(app, api)?;
            app.manage(plugin);
            Ok(())
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_request_is_camel_case_like_the_web_app_sends_it() {
        let r: TodayRequest = serde_json::from_str(
            r#"{"heading":"Heute","lines":["09:00 · Arzt"],"footer":"+ 1 weitere","empty":"Nichts mehr","stamp":"Stand 08:12"}"#,
        )
        .unwrap();
        assert_eq!(r.heading, "Heute");
        assert_eq!(r.lines, ["09:00 · Arzt"]);
        assert_eq!(r.footer, "+ 1 weitere");
        assert_eq!(r.stamp, "Stand 08:12");
    }

    /// Missing fields are empty, never an error: an older page still updates the widget.
    #[test]
    fn missing_fields_are_empty() {
        let r: TodayRequest = serde_json::from_str("{}").unwrap();
        assert_eq!(r, TodayRequest::default());
    }

    /// The limits Kotlin enforces (`WidgetRules.kt`) are the ones named here.
    #[test]
    fn the_kotlin_rules_use_the_same_limits() {
        let rules = include_str!(
            "../android/src/main/java/io/github/sgnemo/taschenmesser/homewidgets/WidgetRules.kt"
        );
        assert!(rules.contains(&format!("const val MAX_LINES = {MAX_LINES}")));
        assert!(rules.contains(&format!("const val MAX_CHARS = {MAX_CHARS}")));
    }
}
