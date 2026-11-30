// No command: the web view cannot reach this plugin; the shell calls it from Rust with paths only
// Rust knows (`src/exchange_client.rs`).
const COMMANDS: &[&str] = &[];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
