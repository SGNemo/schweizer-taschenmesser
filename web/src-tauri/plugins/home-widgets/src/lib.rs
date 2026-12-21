//! Android home-screen widgets: „Schnellzugriff“ (four buttons: Erfassen, Planer, Wetter, Suchen), „Heute“
//! (today's next entries with their time), „Wetter“ (the main place's cached forecast), „Kalender“ (the next
//! appointments), „E-Mail“ (the unread count only) and „KI-Chat“ (a button, no data). A widget is native and
//! cannot read the app's database in the web view, so the web app hands over small, already worded snapshots
//! (`set_today`, `set_weather`, `set_calendar`, `set_mail`) whenever they change; the Kotlin side keeps them in the app's private preferences
//! and redraws the placed widgets. Only what a widget shows is handed over: titles of ToDos and appointments (the
//! same selection as the Windows tray, never amounts, the vault or note contents), or only a count when the person
//! switched titles off; for the weather the place's short name and the forecast's words, never its coordinates.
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
        .invoke_handler(tauri::generate_handler![
            commands::set_today,
            commands::set_weather,
            commands::set_calendar,
            commands::set_mail
        ])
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

    #[test]
    fn the_weather_request_is_camel_case_and_tolerant() {
        let r: WeatherRequest = serde_json::from_str(
            r#"{"place":"Berlin","temp":"7°","sky":"Bewölkt","range":"9° / 2°","hint":"ab 15 Uhr Regen","stamp":"Stand 14:30"}"#,
        )
        .unwrap();
        assert_eq!(r.place, "Berlin");
        assert_eq!(r.range, "9° / 2°");
        assert_eq!(r.empty, "");
        assert_eq!(
            serde_json::from_str::<WeatherRequest>("{}").unwrap(),
            WeatherRequest::default()
        );
    }

    /// Every screen a widget opens is one the share plugin accepts, and both name the same extra.
    #[test]
    fn the_share_plugin_accepts_every_widget_target() {
        let rules = include_str!(
            "../android/src/main/java/io/github/sgnemo/taschenmesser/homewidgets/WidgetRules.kt"
        );
        let share = include_str!(
            "../../share-intent/android/src/main/java/io/github/sgnemo/taschenmesser/shareintent/ShareIntentPlugin.kt"
        );
        let line = rules
            .lines()
            .find(|l| l.contains("val TARGETS = listOf("))
            .unwrap();
        let open = share
            .lines()
            .find(|l| l.contains("val OPEN_TARGETS = setOf("))
            .unwrap();
        for target in line.split('"').skip(1).step_by(2) {
            assert!(
                open.contains(&format!("\"{target}\"")) || target == "capture",
                "{target}"
            );
        }
        let extra = include_str!(
            "../android/src/main/java/io/github/sgnemo/taschenmesser/homewidgets/OpenApp.kt"
        );
        assert!(extra.contains("\"io.github.sgnemo.taschenmesser.shareintent.OPEN\""));
        assert!(share.contains("\"io.github.sgnemo.taschenmesser.shareintent.OPEN\""));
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
