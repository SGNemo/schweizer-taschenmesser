const COMMANDS: &[&str] = &["set_today", "set_weather", "set_calendar", "set_mail"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
