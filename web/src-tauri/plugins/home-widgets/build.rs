const COMMANDS: &[&str] = &["set_today", "set_weather"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
