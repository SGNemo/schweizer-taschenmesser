const COMMANDS: &[&str] = &[
    "take_pending",
    "take_pending_file",
    "take_answers",
    "read_file",
    "release_file",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
