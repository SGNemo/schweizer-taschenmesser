const COMMANDS: &[&str] = &[
    "status",
    "set_apps",
    "open_access_settings",
    "take_pending",
    "clear_app",
    "switch_off",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
