//! Guards the per-window command permissions: every command registered in `generate_handler!`
//! must be listed in `build.rs` (otherwise no capability can grant it and it silently stops
//! working), every other command must be granted to the main window (default.json or the
//! desktop-only desktop.json), and the capture window may only get its own commands.

use std::fs;

fn read(path: &str) -> String {
    fs::read_to_string(format!("{}/{path}", env!("CARGO_MANIFEST_DIR"))).unwrap()
}

fn handler_commands() -> Vec<String> {
    let lib = read("src/lib.rs");
    let start = lib
        .find("generate_handler![")
        .expect("generate_handler block");
    let block = &lib[start..lib[start..].find(']').map(|i| start + i).unwrap()];
    block
        .split(',')
        .filter_map(|item| item.trim().rsplit("::").next().map(str::trim))
        .filter(|name| !name.is_empty() && !name.contains('['))
        .map(str::to_owned)
        .collect()
}

#[test]
fn every_handler_command_is_in_the_app_manifest() {
    let build = read("build.rs");
    let commands = handler_commands();
    assert!(commands.len() >= 17, "parsed {commands:?}");
    for name in commands {
        assert!(
            build.contains(&format!("\"{name}\"")),
            "{name} missing in build.rs"
        );
    }
}

/// Every permission string granted to the `main` window, from all capability files that name it
/// (`default.json` for everything shared, `desktop.json` for the desktop-only commands).
fn main_window_permissions() -> Vec<String> {
    let mut granted = Vec::new();
    for file in ["capabilities/default.json", "capabilities/desktop.json"] {
        let value: serde_json::Value = serde_json::from_str(&read(file)).unwrap();
        // `webviews`, not `windows`: the browser tabs are child webviews INSIDE the main window and
        // must not inherit what the main webview may do.
        assert!(value.get("windows").is_none(), "{file}: use webviews");
        let webviews = value["webviews"].as_array().unwrap();
        assert!(
            webviews.iter().any(|w| w == "main"),
            "{file} does not apply to the main webview"
        );
        granted.extend(
            value["permissions"]
                .as_array()
                .unwrap()
                .iter()
                .filter_map(|p| p.as_str().map(str::to_owned)),
        );
    }
    granted
}

#[test]
fn main_window_is_granted_every_command_except_capture_only_ones() {
    let granted = main_window_permissions();
    for name in handler_commands() {
        if name == "capture_hide" || name == "capture_read_clipboard" {
            continue;
        }
        // the countdown window's own two: the main window has no business with them
        if name == "remote_power_status" || name == "remote_power_cancel" {
            let permission = format!("allow-{}", name.replace('_', "-"));
            assert!(
                !granted.contains(&permission),
                "{permission} for the main window"
            );
            continue;
        }
        let permission = format!("allow-{}", name.replace('_', "-"));
        assert!(
            granted.contains(&permission),
            "{permission} is granted to the main window by neither default.json nor desktop.json"
        );
    }
}

#[test]
fn capture_window_gets_only_its_own_commands() {
    let capture = read("capabilities/capture.json");
    let value: serde_json::Value = serde_json::from_str(&capture).unwrap();
    let permissions: Vec<&str> = value["permissions"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p.as_str().unwrap())
        .collect();
    assert_eq!(
        permissions,
        ["allow-capture-hide", "allow-capture-read-clipboard"]
    );
    assert_eq!(value["windows"], serde_json::json!(["capture"]));
}

/// The built-in browser loads foreign pages in child webviews (`browser-tab-<n>`) of the main window.
/// They must reach nothing of Nemo: no capability may name them, match everything, or open IPC to a
/// remote origin.
#[test]
fn browser_tabs_get_no_capability() {
    for entry in fs::read_dir(format!("{}/capabilities", env!("CARGO_MANIFEST_DIR"))).unwrap() {
        let path = entry.unwrap().path();
        if path.extension().is_none_or(|e| e != "json") {
            continue;
        }
        let name = path.file_name().unwrap().to_string_lossy().into_owned();
        let value: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
        assert!(
            value.get("remote").is_none(),
            "{name}: remote IPC is forbidden"
        );
        for key in ["windows", "webviews"] {
            for label in value[key].as_array().into_iter().flatten() {
                let label = label.as_str().unwrap();
                assert!(
                    !label.contains('*') && !label.starts_with("browser"),
                    "{name}: {key} entry {label:?} could match a browser tab"
                );
            }
        }
    }
}

/// Only the main webview may drive tabs: every browser command checks its caller.
#[test]
fn browser_commands_check_the_caller() {
    let src = read("src/browser.rs");
    let commands =
        src.matches("#[tauri::command]").count() + src.matches("#[tauri::command(async)]").count();
    assert_eq!(commands, src.matches("ensure_main(&webview)?;").count());
}

/// The URLs a capability file's scoped `opener:allow-open-url` grants add to the default ones.
fn opener_scope(file: &str) -> Vec<String> {
    let value: serde_json::Value = serde_json::from_str(&read(file)).unwrap();
    value["permissions"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|p| p["identifier"] == "opener:allow-open-url")
        .flat_map(|p| p["allow"].as_array().unwrap().iter())
        .map(|a| a["url"].as_str().unwrap().to_string())
        .collect()
}

/// Besides the default ones (http, https, mailto, tel) the opener may open, per platform, exactly what
/// `isOpenableUrl` (web/src/core/platform/openUrl.ts) lets through: on the desktop the Spotify app (music) and
/// Windows' network page (home-network sync, the one `ms-settings:` page, not the scheme); on the phone `geo:`
/// (maps: "open in the map app"). The shared default.json adds none.
#[test]
fn opener_scope_matches_the_platform() {
    assert!(opener_scope("capabilities/default.json").is_empty());
    assert_eq!(
        opener_scope("capabilities/desktop.json"),
        ["spotify:*", "ms-settings:network-status"]
    );
    assert_eq!(opener_scope("capabilities/mobile.json"), ["geo:*"]);
}

/// Creating (or closing) a webview from a synchronous command deadlocks WebView2 on Windows: the
/// main thread hangs, IPC and app assets stop answering and every other Nemo page stays at "…".
/// Every command that creates or closes webviews must run off the main thread (`async`).
#[test]
fn webview_lifecycle_commands_never_run_on_the_main_thread() {
    let src = read("src/browser.rs");
    for name in [
        "browser_open",
        "browser_close",
        "browser_show",
        "browser_clear_data",
    ] {
        let at = src
            .find(&format!("pub fn {name}("))
            .unwrap_or_else(|| panic!("{name} not found"));
        let attr = src[..at]
            .rfind("#[tauri::command")
            .expect("command attribute");
        assert!(
            src[attr..at].starts_with("#[tauri::command(async)]"),
            "{name} must be #[tauri::command(async)] (WebView2 deadlock on Windows)"
        );
    }
    // No other command may build a webview.
    for (i, _) in src.match_indices(".add_child(") {
        let cmd = src[..i].rfind("pub fn ").unwrap();
        assert!(
            src[cmd..].starts_with("pub fn browser_open("),
            "add_child outside browser_open"
        );
    }
}

/// Source of `src/<file>` with LF line ends (Windows checkouts have CRLF; the patterns below span
/// two lines).
fn source(file: &str) -> String {
    read(&format!("src/{file}")).replace("\r\n", "\n")
}

fn assert_async(src: &str, names: &[&str]) {
    for name in names {
        assert!(
            src.contains(&format!("#[tauri::command(async)]\npub fn {name}(")),
            "{name} must be #[tauri::command(async)]"
        );
    }
}

/// Commands the inventory (`docs/perf/MAIN-THREAD-COMMANDS-2026-11.md`) rates "can block the main
/// thread" stay off it.
#[test]
fn blocking_commands_never_run_on_the_main_thread() {
    let lan = source("lan_sync.rs");
    assert_eq!(lan.matches("#[tauri::command]").count(), 0, "lan_sync.rs");
    assert_eq!(
        lan.matches("#[tauri::command(async)]\npub fn lan_").count(),
        11
    );
    assert_async(
        &source("disk.rs"),
        &[
            "disk_children",
            "disk_query",
            "disk_known_places",
            "disk_reveal",
            "disk_can_delete",
            "disk_delete_plan",
            "disk_delete",
        ],
    );
    assert_async(
        &source("capture.rs"),
        &[
            "capture_read_clipboard",
            "desktop_set_autostart",
            "desktop_autostart_enabled",
            "desktop_take_panic_log",
            "desktop_open_data_dir",
        ],
    );
    assert_async(&source("system.rs"), &["system_open_task_manager"]);
    // native dialogs: the network allowance question and the .torrent file picker
    assert_async(&source("net.rs"), &["net_allow"]);
    assert_async(&source("torrent.rs"), &["torrent_pick_file"]);
    // Every command that reaches the download manager (file access, one at a time under the gate).
    let downloads = source("downloads.rs");
    assert_eq!(
        downloads
            .matches("#[tauri::command(async)]\npub fn downloads_")
            .count(),
        // + downloads_pick_dir (the native folder dialog, DL6), + downloads_read (L1b, a file read)
        12
    );
    assert_eq!(downloads.matches("#[tauri::command]").count(), 1);
    assert!(downloads.contains("#[tauri::command]\npub fn downloads_default_dir("));
    // Both builds of the three registration commands (Windows and elsewhere), plus start, stop and state.
    let bridge = source("vault_bridge.rs");
    assert_eq!(
        bridge
            .matches("#[tauri::command(async)]\npub fn vault_bridge_")
            .count(),
        9
    );
    assert_eq!(bridge.matches("#[tauri::command]").count(), 1);
    assert!(bridge.contains("#[tauri::command]\npub fn vault_bridge_respond("));
}

/// The tab calls that stay on the main thread on purpose: the WebView2 call behind them runs there
/// either way, and the main thread keeps two quick "back" clicks in order.
#[test]
fn tab_navigation_stays_in_call_order() {
    let src = source("browser.rs");
    for name in [
        "browser_navigate",
        "browser_back",
        "browser_forward",
        "browser_reload",
        "browser_set_zoom",
    ] {
        assert!(
            src.contains(&format!("#[tauri::command]\npub fn {name}(")),
            "{name} is expected to be a plain #[tauri::command]"
        );
    }
}

/// `disk_delete` left the main thread by its attribute alone. Its checks keep their order: plan
/// known → not expired → second confirmation → not already running → fresh guard (block list) →
/// only then the worker that deletes.
#[test]
fn disk_delete_checks_keep_their_order() {
    let src = source("disk.rs");
    let start = src.find("pub fn disk_delete(").expect("disk_delete");
    let body = &src[start..start + src[start..].find("\n}\n").expect("end of disk_delete")];
    let steps = [
        "inner.plans.get(&plan_id).cloned().ok_or(\"unknown-plan\")?",
        "return Err(\"plan-expired\".into());",
        "if stored.plan.needs_double_confirmation(mode) && !confirmed_twice {",
        "return Err(\"confirmation-missing\".into());",
        ".swap(true, std::sync::atomic::Ordering::SeqCst)",
        "return Err(\"already-running\".into());",
        "let guard = guard_for(&app);",
        ".spawn(move || {",
        "let report = execute(",
        "&stored.plan,",
        "&guard,",
    ];
    let mut at = 0;
    for step in steps {
        let found = body[at..]
            .find(step)
            .unwrap_or_else(|| panic!("disk_delete: {step:?} missing or out of order"));
        at += found + step.len();
    }
    // Nothing deletes outside that worker, and the guard is built once.
    assert_eq!(body.matches("execute(").count(), 1);
    assert_eq!(body.matches("guard_for(").count(), 1);
}

/// The eight remote-control commands and nothing else, all off the main thread: four of them wait
/// for a native dialog, which must never block the event loop (or be shown from it).
#[test]
fn remote_commands_never_run_on_the_main_thread() {
    let src = source("remote.rs");
    assert_eq!(src.matches("#[tauri::command]").count(), 0);
    assert_eq!(src.matches("#[tauri::command(async)]\npub fn ").count(), 8);
    assert_async(
        &src,
        &[
            "remote_status",
            "remote_set_enabled",
            "remote_set_device",
            "remote_end",
            "remote_set_notice",
            "remote_programs",
            "remote_program_add",
            "remote_program_remove",
        ],
    );
    assert!(!source("remote_programs.rs").contains("tauri::command"));
}

/// The command part of `src/remote.rs` (between the marker and the unit tests).
fn remote_commands_source() -> String {
    let src = source("remote.rs");
    let start = src.find("// ---- commands ----").expect("commands marker");
    let end = src.find("#[cfg(test)]").expect("unit tests");
    src[start..end].to_owned()
}

/// Rule "no Tauri command simulates input" (`docs/rules/remote-control.md`): input reaches the PC
/// only through the hub's input session. No command takes an action, hands one to the sink or the
/// worker, and nothing in the shell calls an input-simulation API – that lives in
/// `crates/remote-input`, which has its own source test.
#[test]
fn no_tauri_command_simulates_input() {
    let commands = remote_commands_source();
    for forbidden in [
        "Action",
        "Sink",
        "Worker",
        "Pointer",
        "Mouse",
        "Command::",
        "Media::",
        ".apply(",
        ".send(",
        "remote_input",
    ] {
        assert!(
            !commands.contains(forbidden),
            "a remote command mentions {forbidden}"
        );
    }
    // the sink is the only place that hands anything to the worker (only media) or to the
    // pointer thread (only what `pointer_of` maps: move, button, scroll)
    let src = source("remote.rs");
    let code = &src[..src.find("#[cfg(test)]").unwrap()];
    assert_eq!(
        code.matches("self.media.send(command_of(media))").count(),
        1
    );
    assert_eq!(code.matches("self.pointer.send(pointer)").count(), 1);
    assert_eq!(code.matches("self.media.send(").count(), 1);
    assert_eq!(code.matches("self.pointer.send(").count(), 1);
    assert_eq!(
        code.matches("Pointer::start()").count(),
        1,
        "started by the sink only"
    );
    assert_eq!(
        code.matches("Worker::start()").count(),
        1,
        "started by the sink only"
    );
    assert_eq!(code.matches("impl InputSink for").count(), 1);
    let map = &code[code.find("fn pointer_of(").unwrap()..];
    let map = &map[..map.find("\n}\n").unwrap()];
    assert!(map.contains("Action::Key(_) | Action::Media(_) | Action::Text(_) => return None"));
    // … or to the keyboard thread (only what `keys_of` maps: a key of the fixed list, or text
    // that is moved into the one action that types it)
    assert_eq!(code.matches("self.keys.send(keys)").count(), 1);
    assert_eq!(code.matches("self.keys.send(").count(), 1);
    assert_eq!(
        code.matches("Keyboard::start()").count(),
        1,
        "started by the sink only"
    );
    let keys = &code[code.find("fn keys_of(").unwrap()..];
    let keys = &keys[..keys.find("\n}\n").unwrap()];
    assert!(keys.contains("Action::Key(key) => Ok(KeyAction::Key(key_of(key)))"));
    assert!(keys.contains("Action::Text(text) => Ok(KeyAction::Text(text.into_boxed_str()))"));
    assert!(
        !keys.contains(".clone()") && !keys.contains("to_owned") && !keys.contains("to_string")
    );
    // the key table is written out, one to one: no number, no cast, no catch-all
    let table = &code[code.find("fn key_of(").unwrap()..];
    let table = &table[..table.find("\n}\n").unwrap()];
    assert_eq!(table.matches(" => K::").count(), 18);
    assert!(!table.contains("_ =>") && !table.contains(" as ") && !table.contains("transmute"));
    // no command, state or event carries text or a key back out of the sink
    for forbidden in ["KeyAction", "Keyboard", "keys_of", "key_of"] {
        assert!(
            !remote_commands_source().contains(forbidden),
            "a remote command mentions {forbidden}"
        );
    }

    // nowhere in the shell: simulated input, or a command of another module reaching the sink
    for entry in fs::read_dir(format!("{}/src", env!("CARGO_MANIFEST_DIR"))).unwrap() {
        let path = entry.unwrap().path();
        if path.extension().is_none_or(|e| e != "rs") {
            continue;
        }
        let name = path.file_name().unwrap().to_string_lossy().into_owned();
        let text = fs::read_to_string(&path).unwrap();
        for api in [
            "SendInput",
            "keybd_event",
            "mouse_event",
            "SetCursorPos",
            "enigo",
            "KEYEVENTF",
            "MOUSEEVENTF",
        ] {
            assert!(!text.contains(api), "{name} mentions {api}");
        }
        if name == "remote_power.rs" {
            // the countdown reaches the power calls of remote_input, and nothing else of it
            let other = text
                .replace("remote_input::power(", "")
                .replace("remote_input::hibernate_available(", "")
                .replace("remote_input::PowerAction", "");
            assert!(
                !other.contains("remote_input") && !text.contains("InputSink for"),
                "{name} reaches the input sink"
            );
        } else if name != "remote.rs" {
            assert!(
                !text.contains("remote_input") && !text.contains("InputSink for"),
                "{name} reaches the input sink"
            );
        }
    }
}

/// The notice of a mouse/keyboard session comes from Rust alone: one place shows it (the tray
/// thread), no command and no event to the page is involved, and no sound is set (a Windows
/// toast without one is silent).
#[test]
fn the_full_session_notice_is_shown_from_rust_only() {
    let commands = remote_commands_source();
    for forbidden in ["remote_notice", "Notices", "full_opened"] {
        assert!(
            !commands.contains(forbidden),
            "a remote command mentions {forbidden}"
        );
    }
    let remote = source("remote.rs");
    let code = &remote[..remote.find("#[cfg(test)]").unwrap()];
    assert_eq!(code.matches("remote_notice::show(").count(), 1);
    let notice = source("remote_notice.rs");
    let code = &notice[..notice.find("#[cfg(test)]").unwrap()];
    for forbidden in ["emit(", "tauri::command", "std::fs", "File::", ".sound("] {
        assert!(!code.contains(forbidden), "remote_notice.rs: {forbidden}");
    }
}

/// Every widening is asked at the PC, in a fixed order: ticket, native dialog, setter with that
/// ticket. A setter without a ticket is only ever a narrowing (the crate refuses anything else).
#[test]
fn remote_widening_takes_a_ticket_before_the_native_dialog() {
    let commands = remote_commands_source();
    for name in ["remote_set_enabled", "remote_set_device"] {
        let at = commands.find(&format!("pub fn {name}(")).unwrap();
        let body = &commands[at..];
        let body = &body[..body.find("\n}\n").unwrap()];
        let ticket = body.find("parts.remote.ticket()").expect("ticket");
        let dialog = body.find("confirmed(&app").expect("native dialog");
        let setter = body.rfind("Some(ticket)").expect("setter with the ticket");
        let busy = body.find("full_session_open()").expect("session check");
        assert!(
            ticket < busy && busy < dialog && dialog < setter,
            "{name}: wrong order"
        );
        assert_eq!(body.matches("parts.remote.ticket()").count(), 1, "{name}");
        // the only setter call before the dialog passes no ticket (a narrowing)
        assert!(!body[..dialog].contains("Some("), "{name}");
    }
    // Adding a program is a widening in the same order: ticket, session check, Rust's own file
    // dialog, the native question, the same hub, the ticket checked, and only then the list.
    let at = commands.find("pub fn remote_program_add(").unwrap();
    let body = &commands[at..];
    let body = &body[..body.find("\n}\n").unwrap()];
    let order = [
        "parts.remote.ticket()",
        "full_session_open()",
        "Asking::take(",
        "picked_program(&app",
        "allowed_path(&path)",
        "asked(&app, texts::remote_program_dialog(lang)",
        "state.same_remote(&parts)",
        ".confirm(ticket)",
        ".add(remote_programs::Entry",
    ];
    let mut last = 0;
    for step in order {
        let found = body[last..]
            .find(step)
            .unwrap_or_else(|| panic!("remote_program_add: {step:?} missing or out of order"));
        last += found + step.len();
    }
    assert_eq!(body.matches(".add(").count(), 1);
    // it takes no path: only the app and the state
    assert!(body.starts_with(
        "pub fn remote_program_add(app: AppHandle, state: State<'_, RemoteHost>) -> Result<(), String> {"
    ));
    // the file dialog is Rust's, for executables and shortcuts only
    let pick = &commands[commands.find("fn picked_program(").unwrap()..];
    let pick = &pick[..pick.find("\n}\n").unwrap()];
    assert!(pick.contains(".add_filter(filter, &[\"exe\", \"lnk\"])"));
    assert!(pick.contains(".blocking_pick_file()"));
    // removing narrows: no ticket, no dialog
    let at = commands.find("pub fn remote_program_remove(").unwrap();
    let body = &commands[at..];
    let body = &body[..body.find("\n}\n").unwrap()];
    assert!(!body.contains("ticket") && !body.contains("asked(") && !body.contains(".add("));
    // `remote_end` and `remote_status` widen nothing
    for name in ["remote_status", "remote_end"] {
        let at = commands.find(&format!("pub fn {name}(")).unwrap();
        let body = &commands[at..];
        let body = &body[..body.find("\n}\n").unwrap()];
        assert!(
            !body.contains("ticket")
                && !body.contains("set_enabled")
                && !body.contains("set_grant"),
            "{name}"
        );
    }
    // Switching the notice off loosens an option: counted before the question, asked natively,
    // checked again after the answer, and only then written. Switching it on asks nothing.
    let at = commands.find("pub fn remote_set_notice(").unwrap();
    let body = &commands[at..];
    let body = &body[..body.find("\n}\n").unwrap()];
    let count = body
        .find("parts.full_count()")
        .expect("count before the question");
    let busy = body.find("full_session_open()").expect("session check");
    let dialog = body.find("asked(&app").expect("native dialog");
    let again = body
        .find("untouched_since(before)")
        .expect("check after the answer");
    let same = body
        .find("same_hub(&parts, &quiet)")
        .expect("the same hub after the answer");
    let off = body.find("quiet.set(true)").expect("the write");
    assert!(
        count < busy && busy < dialog && dialog < same && same < again && again < off,
        "remote_set_notice: wrong order"
    );
    assert_eq!(body.matches("quiet.set(true)").count(), 1);
    // "on again in this run" is given up only once off is on disk, and remembered before on is
    // even tried
    assert_eq!(body.matches("n.notice = false").count(), 1);
    assert!(body.find("n.notice = false").unwrap() > off);
    assert!(body.find("n.notice = true").unwrap() < body.find("quiet.set(false)").unwrap());
    assert!(body.find("quiet.set(false)").unwrap() < dialog);
    assert!(!body.contains("set_enabled") && !body.contains("set_grant"));
    // the answer comes from a blocking native dialog, never from the page
    let src = source("remote.rs");
    // F1: every question goes through `native_ask::ask` (cancel default on Windows, Escape a no)
    assert!(!src.contains(".blocking_show()") && !src.contains(".blocking_show_with_result()"));
    assert!(src.contains("crate::native_ask::ask(app, title, text, serious, allow, cancel)"));
    for file in ["exchange.rs", "lan_sync.rs"] {
        let other = source(file);
        assert!(
            !other.contains(".blocking_show"),
            "{file} asks around native_ask"
        );
        assert!(other.contains("crate::native_ask::ask("), "{file}");
    }
    let ask = read("src/native_ask.rs");
    assert!(ask.contains("rfd::MessageButtons::OkCancelCustom(cancel.into(), allow.into())"));
    assert!(ask.contains(
        "tauri_plugin_dialog::MessageDialogButtons::OkCancelCustom(allow.into(), cancel.into())"
    ));
    assert!(!commands.contains("confirmed: bool") && !commands.contains("confirm: bool"));
}

/// Only the tray thread says who controls: nothing else in the shell calls `set_remote_tray`.
#[test]
fn only_the_tray_thread_writes_who_controls() {
    let mut calls = 0;
    for entry in fs::read_dir(format!("{}/src", env!("CARGO_MANIFEST_DIR"))).unwrap() {
        let path = entry.unwrap().path();
        if path.extension().is_none_or(|e| e != "rs") {
            continue;
        }
        let text = fs::read_to_string(&path).unwrap();
        calls += text.matches("set_remote_tray(&").count();
    }
    assert_eq!(calls, 1, "one call, inside the tray thread's writer");
    assert!(!remote_commands_source().contains("set_remote_tray"));
}

/// The hub wires remote control on every desktop, and its controls go away with the hub.
#[test]
fn the_hub_wires_remote_control_and_drops_it_on_stop() {
    let lan = source("lan_sync.rs");
    assert_eq!(lan.matches(".with_input(").count(), 1);
    assert_eq!(lan.matches("crate::remote::attach(").count(), 1);
    // on stop, and when a start fails after the controls were attached
    assert_eq!(lan.matches("crate::remote::detach(").count(), 2);
    // the PC's controls are reachable before the supervisor thread exists, i.e. before anything
    // can listen
    let start = &lan[lan.find("pub fn lan_hub_start(").unwrap()..];
    let start = &start[..start.find("\n}\n").unwrap()];
    assert!(
        start.find("crate::remote::attach(").unwrap() < start.find(".spawn(").unwrap(),
        "attach comes before the supervisor thread"
    );
    assert!(start.find("crate::remote::attach(").unwrap() < start.find("core.round()").unwrap());
    let stop = &lan[lan.find("pub fn lan_hub_stop(").unwrap()..];
    let stop = &stop[..stop.find("\n}\n").unwrap()];
    // sessions are closed before the controls and the tray indicator go
    assert!(stop.find("close_all()").unwrap() < stop.find("crate::remote::detach(").unwrap());
}

/// The commands of the phone's handler (`#[cfg(mobile)]` block in `src/lib.rs`).
fn mobile_handler_commands() -> Vec<String> {
    // LF line ends: a Windows checkout has CRLF, and the pattern below spans two lines
    let lib = source("lib.rs");
    let at = lib
        .find("#[cfg(mobile)]\n    let builder = builder.invoke_handler(")
        .expect("mobile handler");
    let start = at + lib[at..].find("generate_handler![").unwrap();
    let block = &lib[start..lib[start..].find(']').map(|i| start + i).unwrap()];
    block
        .split(',')
        .filter_map(|item| item.trim().rsplit("::").next().map(str::trim))
        .filter(|name| !name.is_empty() && !name.contains('['))
        .map(str::to_owned)
        .collect()
}

fn permissions_of(file: &str) -> Vec<String> {
    let value: serde_json::Value = serde_json::from_str(&read(file)).unwrap();
    value["permissions"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|p| p.as_str().map(str::to_owned))
        .collect()
}

/// Remote control, phone side: the three commands exist on the phone only. They are in the mobile
/// handler and in `mobile.json`, in the app manifest, and nowhere a desktop window could get them.
#[test]
fn remote_client_commands_exist_on_the_phone_only() {
    let wanted = [
        "remote_client_open",
        "remote_client_send",
        "remote_client_text",
        "remote_client_pointer",
        "remote_client_power",
        "remote_client_program",
        "remote_client_close",
    ];
    let mobile = mobile_handler_commands();
    let desktop = handler_commands();
    let build = read("build.rs");
    let granted = permissions_of("capabilities/mobile.json");
    for name in wanted {
        assert!(
            mobile.iter().any(|c| c == name),
            "{name}: not in the mobile handler"
        );
        assert!(
            !desktop.iter().any(|c| c == name),
            "{name}: in the desktop handler"
        );
        assert!(
            build.contains(&format!("\"{name}\"")),
            "{name}: not in build.rs"
        );
        let permission = format!("allow-{}", name.replace('_', "-"));
        assert!(
            granted.contains(&permission),
            "{permission}: not in mobile.json"
        );
        for other in [
            "capabilities/default.json",
            "capabilities/desktop.json",
            "capabilities/capture.json",
        ] {
            assert!(
                !permissions_of(other).contains(&permission),
                "{permission} is granted in {other}"
            );
        }
    }
    // every command of the mobile handler is in the app manifest and granted to the phone's page
    let mut phone = permissions_of("capabilities/default.json");
    phone.extend(granted);
    for name in &mobile {
        assert!(
            build.contains(&format!("\"{name}\"")),
            "{name} missing in build.rs"
        );
        let permission = format!("allow-{}", name.replace('_', "-"));
        assert!(
            phone.contains(&permission),
            "{permission}: the phone's page cannot call it"
        );
    }
    // mobile.json applies to the phone only
    let value: serde_json::Value = serde_json::from_str(&read("capabilities/mobile.json")).unwrap();
    assert_eq!(value["platforms"], serde_json::json!(["android", "iOS"]));
    assert_eq!(value["webviews"], serde_json::json!(["main"]));
}

/// The phone's remote client never unpairs, never touches the sync link, keeps keys in Rust and
/// takes only names from its fixed list.
#[test]
fn the_remote_client_only_passes_on_fixed_actions_and_keeps_out_of_sync() {
    let src = source("remote_client.rs");
    // the code without its comments (the header explains what the file must not do)
    let code: String = src[..src.find("#[cfg(test)]").unwrap()]
        .lines()
        .filter(|line| !line.trim_start().starts_with("//"))
        .collect::<Vec<_>>()
        .join("\n");
    let code = code.as_str();
    for forbidden in [
        "forget(",
        "unpair",
        ".link",
        "Link",
        "println!",
        "eprintln!",
        "log::",
        "dbg!",
        "format!",
        "tracing",
    ] {
        assert!(
            !code.contains(forbidden),
            "remote_client.rs mentions {forbidden}"
        );
    }
    // A key is a name of the fixed list – eighteen, mapped in one table, never built from a
    // number – and reaches a record in one place.
    let keys = &code[code.find("fn key_from(").unwrap()..];
    let keys = &keys[..keys.find("\n}\n").unwrap()];
    assert_eq!(keys.matches("\"key-").count(), 18);
    assert_eq!(keys.matches(" => Key::").count(), 18);
    assert!(!keys.contains(" as ") && !keys.contains("parse") && !keys.contains("from_"));
    assert_eq!(code.matches("Record::Key(").count(), 1);
    assert_eq!(code.matches("Key::").count(), 18);
    // Text goes out in one place, checked first, and is never kept, echoed or handed back: no
    // DTO, state or error carries it.
    let typed = &code[code.find("pub async fn remote_client_text").unwrap()..];
    let typed = &typed[..typed.find("\n}\n").unwrap()];
    assert_eq!(code.matches("send_text(").count(), 1);
    let check = typed.find("text_frames(&text)?").expect("checked first");
    assert!(check < typed.find("send_text(").unwrap());
    assert!(typed.find("Level::Full").unwrap() < typed.find("send_text(").unwrap());
    assert!(typed.find("locked.load").unwrap() < typed.find("send_text(").unwrap());
    // … at the PC's pace, and the worker's error type is a fixed word: nothing it answers can
    // carry the text
    let pace = typed.find(".pace").expect("paced");
    assert!(pace < typed.find("send_text(").unwrap());
    assert!(typed.contains("std::thread::sleep(wait);"));
    // after the wait and before the frame: a session closed here meanwhile (the page left,
    // another PC) types no more, and an error after a part was typed never reads as "nothing"
    let closed = typed
        .find("state.live.load(Ordering::SeqCst) != session")
        .expect("a closed session stops the text");
    assert!(typed.find("sleep(wait)").unwrap() < closed);
    assert!(closed < typed.find("send_text(").unwrap());
    assert_eq!(typed.matches("failed_as(written, ").count(), 2);
    assert!(!typed.contains("map_err(error_name)"));
    assert!(typed.contains("spawn_blocking(move || -> Result<(), &'static str> {"));
    assert!(!typed.contains("to_owned()") && !typed.contains("to_string()"));
    assert!(typed.contains("typed.map_err(str::to_owned)"));
    // the text is used where it is checked and written, and nowhere else in the command
    assert!(!typed.contains("clone()"));
    assert_eq!(
        typed.matches("text").count()
            - typed.matches("send_text").count()
            - typed.matches("text_frames").count()
            - typed.matches("remote_client_text").count(),
        2,
        "the parameter and its one use"
    );
    for kept in [
        "text: Mutex",
        "text: String,\n}",
        "last_text",
        "history",
        "Vec<String>>",
    ] {
        assert!(!code.contains(kept), "remote_client.rs keeps text: {kept}");
    }
    for dto in ["StateDto", "EventDto", "OpenedDto"] {
        let at = code
            .find(&format!("pub struct {dto}"))
            .or_else(|| code.find(&format!("pub enum {dto}")));
        let body = &code[at.unwrap()..];
        let body = &body[..body.find("\n}\n").unwrap()];
        assert!(!body.contains("text"), "{dto} carries text");
    }
    // the mouse level goes through the gate, and the phone's unlock never touches the vault's
    // biometric key: it is the plugin's keyless presence prompt, which no command of the page
    // maps to
    let open = &code[code.find("pub async fn remote_client_open").unwrap()..];
    let open = &open[..open.find("\n}\n").unwrap()];
    assert!(open.contains("pass_gate(&app, lang.as_deref()).await?"));
    // the prompt's texts are fixed in Rust: the page hands over a language, never a text
    for text in ["title: String", "subtitle: String", "PromptDto"] {
        assert!(
            !code.contains(text),
            "remote_client.rs takes prompt texts: {text}"
        );
    }
    // … and what the PC answers is checked in the connect every open goes through
    assert!(open.contains("open_now(&app, level, no_lock, on_event)"));
    assert!(!open.contains("InputSession::open"));
    let connect = &code[code.find("fn open_now").unwrap()..];
    let connect = &connect[..connect.find("\n}\n").unwrap()];
    assert!(connect.contains("InputSession::open"));
    assert!(connect.contains("if !keep("));
    for vault in ["biometric_seal", "biometric_unseal", "biometric_delete"] {
        assert!(!code.contains(vault), "remote_client.rs mentions {vault}");
    }
    let plugin = format!("{}/plugins/secure-store", env!("CARGO_MANIFEST_DIR"));
    for file in [
        "build.rs",
        "src/commands.rs",
        "src/lib.rs",
        "permissions/default.toml",
    ] {
        let text = fs::read_to_string(format!("{plugin}/{file}")).unwrap();
        assert!(
            !text.contains("confirm_user") && !text.contains("confirm-user"),
            "{file}: the presence prompt must not become a command of the page"
        );
    }
    // the key and the hub entry are read, never returned: no DTO carries them
    assert_eq!(code.matches("stored_key(").count(), 1);
    // through the Wi-Fi gate (H2), which reads the hub entry
    assert_eq!(code.matches("dial_target(").count(), 1);
    for dto in ["StateDto", "EventDto", "OpenedDto"] {
        let at = code
            .find(&format!("pub struct {dto}"))
            .or_else(|| code.find(&format!("pub enum {dto}")));
        let body = &code[at.unwrap()..];
        let body = &body[..body.find("\n}\n").unwrap()];
        // field names only: the test names which kind of field a DTO must never have
        for field in ["key", "hub", "addr", "name"] {
            assert!(
                !body.to_lowercase().contains(field),
                "{dto} carries {field}"
            );
        }
    }
}

/// The countdown window before a power action reads the countdown and stops it – nothing else.
#[test]
fn power_window_gets_only_status_and_cancel() {
    let value: serde_json::Value = serde_json::from_str(&read("capabilities/power.json")).unwrap();
    let permissions: Vec<&str> = value["permissions"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p.as_str().unwrap())
        .collect();
    assert_eq!(
        permissions,
        ["allow-remote-power-status", "allow-remote-power-cancel"]
    );
    assert_eq!(value["windows"], serde_json::json!(["remote-power"]));
    // no other capability applies to that window
    for file in [
        "default.json",
        "desktop.json",
        "mobile.json",
        "capture.json",
    ] {
        let value: serde_json::Value =
            serde_json::from_str(&read(&format!("capabilities/{file}"))).unwrap();
        for key in ["windows", "webviews"] {
            let names = value[key].as_array().cloned().unwrap_or_default();
            assert!(
                names.iter().all(|w| w != "remote-power" && w != "*"),
                "{file}"
            );
        }
    }
}

/// Rule: no Tauri command starts a power action. The commands of `remote_power.rs` read, stop or
/// add a hint; the one call into the system sits in the countdown's tick, which only the tray
/// thread runs.
#[test]
fn no_tauri_command_starts_a_power_action() {
    let src = source("remote_power.rs");
    let start = src.find("// ---- commands ----").expect("commands marker");
    let end = src.find("#[cfg(test)]").expect("unit tests");
    let commands = &src[start..end];
    for word in ["remote_input::", ".request(", ".tick(", "Power::", "Fire"] {
        assert!(!commands.contains(word), "a command reaches `{word}`");
    }
    assert_eq!(src.matches("remote_input::power(").count(), 1);
    let tick = src.find("pub fn tick(self: &Arc<Self>").expect("tick");
    let call = src.find("remote_input::power(").unwrap();
    assert!(
        tick < call && call < start,
        "the system call is in the tick"
    );
    assert_eq!(src.matches("#[tauri::command]").count(), 0);
    assert_async(
        &src,
        &[
            "remote_power_status",
            "remote_power_cancel",
            "remote_set_busy",
        ],
    );
    // The countdown holds no app handle: window code is reached only through the closures
    // `remote::attach` builds, never from the hub's sink. (On Windows a sink path into window code
    // pulls comctl32 v6 imports into the unit-test binary, which has no manifest, and that binary
    // then fails to load with STATUS_ENTRYPOINT_NOT_FOUND.)
    let core = &src
        [src.find("pub struct PowerCore").unwrap()..src.find("pub fn window_closures").unwrap()];
    for word in [
        "AppHandle",
        "get_webview_window",
        "WebviewWindowBuilder",
        "show_window(",
        "close_window(",
    ] {
        assert!(!core.contains(word), "the countdown reaches `{word}`");
    }
    // and nothing in the shell asks Windows to switch off by itself
    for file in ["remote.rs", "lib.rs", "capture.rs", "lan_sync.rs"] {
        let text = source(file);
        assert!(!text.contains("remote_input::power("), "{file}");
        assert!(!text.contains("ExitWindowsEx"), "{file}");
    }
}

/// Rule: no Tauri command starts a program. A start comes only from the hub's input session (the
/// sink): the one call into the system is the closure `remote::attach` hands the list, called in
/// `ProgramsCore::start`. No command takes a path, and the list holds no app handle (no window or
/// dialog code on the sink's path – see the power test above for why that matters on Windows).
#[test]
fn no_tauri_command_starts_a_program() {
    let commands = remote_commands_source();
    for word in [
        "launch",
        ".start(",
        "start_program",
        "path: String",
        "PathBuf::from",
    ] {
        assert!(!commands.contains(word), "a command reaches `{word}`");
    }
    let src = source("remote_programs.rs");
    // the code without its comments (the header explains what the file must not reach)
    let code: String = src[..src.find("#[cfg(test)]\nmod tests").unwrap()]
        .lines()
        .filter(|line| !line.trim_start().starts_with("//"))
        .collect::<Vec<_>>()
        .join("\n");
    let code = code.as_str();
    assert_eq!(code.matches("(env.launch)(").count(), 1);
    let start = code
        .find("fn start_at(&self, peer: &[u8; 32], slot: u8, epoch: u32, now: Instant)")
        .unwrap();
    let call = code.find("(env.launch)(").unwrap();
    let after = start + code[start..].find("\n    }\n").unwrap();
    assert!(start < call && call < after, "the call is in `start`");
    for word in [
        "AppHandle",
        "tauri::",
        "get_webview_window",
        "dialog",
        "remote_input",
        "std::process",
        "Command::new",
    ] {
        assert!(!code.contains(word), "remote_programs.rs reaches `{word}`");
    }
    // the closure is built once, in `attach`, from the one call of the input crate
    let remote = source("remote.rs");
    let code = &remote[..remote.find("#[cfg(test)]").unwrap()];
    assert_eq!(code.matches("remote_input::launch").count(), 1);
    let attach = code.find("pub fn attach(").unwrap();
    let launch = code.find("remote_input::launch").unwrap();
    assert!(attach < launch && launch < code.find("fn watch(").unwrap());
    // the sink is the only way to `start`
    assert_eq!(
        code.matches("self.programs.start(peer.as_bytes(), slot, epoch)")
            .count(),
        1
    );
    for file in ["lib.rs", "capture.rs", "lan_sync.rs", "remote_power.rs"] {
        let text = source(file);
        assert!(!text.contains("remote_input::launch"), "{file}");
        assert!(!text.contains("ShellExecute"), "{file}");
    }
}

/// `has` tells the page only whether a secret is stored: it is a command of the shared
/// `secure-store:default` (desktop and Android) and refuses Rust-only names like every other
/// command. The bool-only answer is pinned in the plugin (`models.rs`).
#[test]
fn secret_presence_is_a_registered_command_of_the_page() {
    let plugin = format!("{}/plugins/secure-store", env!("CARGO_MANIFEST_DIR"));
    // Windows checkouts have CRLF line ends, like `source` above.
    let file = |f: &str| {
        fs::read_to_string(format!("{plugin}/{f}"))
            .unwrap()
            .replace("\r\n", "\n")
    };
    assert!(file("build.rs").contains("\"has\","));
    assert!(file("permissions/default.toml").contains("\"allow-has\","));
    assert!(file("src/lib.rs").contains("commands::has,"));
    assert!(read("capabilities/default.json").contains("\"secure-store:default\""));
    let commands = file("src/commands.rs");
    let has = &commands[commands.find("async fn has<").unwrap()..];
    let has = &has[..has.find("\n}\n").unwrap()];
    assert!(has.contains("webview_name(&request.name)?"));
    assert!(has.contains("-> Result<HasResponse>"));
}

/// Device exchange: the phone's commands on the phone only, the PC's on the desktop only; the
/// PC's grant commands ask in a native dialog and therefore never run on the main thread.
#[test]
fn exchange_commands_sit_on_their_side_only() {
    let phone_side = [
        "exchange_client_open",
        "exchange_client_send",
        "exchange_client_ping",
        "exchange_client_close",
        "exchange_client_take",
        "exchange_client_confirm",
        "exchange_client_files",
        "exchange_client_send_file",
        "exchange_client_pick",
        "exchange_client_send_shared",
        "exchange_client_answer",
        "exchange_client_withdraw",
        "exchange_client_forget",
        "exchange_client_resend",
        "exchange_client_thumb",
        "exchange_client_share",
        "exchange_client_save",
        "exchange_client_clip",
        "exchange_client_space",
    ];
    let pc_side = [
        "exchange_status",
        "exchange_send",
        "exchange_take",
        "exchange_confirm",
        "exchange_set_enabled",
        "exchange_set_device",
        "exchange_files",
        "exchange_drag_start",
        "exchange_pick_files",
        "exchange_answer",
        "exchange_withdraw",
        "exchange_forget",
        "exchange_resend",
        "exchange_open_file",
        "exchange_reveal",
        "exchange_thumb",
        "exchange_read",
        "exchange_folder",
        "exchange_choose_folder",
        "exchange_reset_folder",
        "exchange_reveal_folder",
    ];
    let mobile = mobile_handler_commands();
    let desktop = handler_commands();
    let mobile_json = permissions_of("capabilities/mobile.json");
    let desktop_json = permissions_of("capabilities/desktop.json");
    let default_json = permissions_of("capabilities/default.json");
    for name in phone_side {
        let permission = format!("allow-{}", name.replace('_', "-"));
        assert!(mobile.iter().any(|c| c == name), "{name}: not on the phone");
        assert!(!desktop.iter().any(|c| c == name), "{name}: on the desktop");
        assert!(mobile_json.contains(&permission), "{permission}");
        assert!(!desktop_json.contains(&permission) && !default_json.contains(&permission));
    }
    for name in pc_side {
        let permission = format!("allow-{}", name.replace('_', "-"));
        assert!(
            desktop.iter().any(|c| c == name),
            "{name}: not on the desktop"
        );
        assert!(!mobile.iter().any(|c| c == name), "{name}: on the phone");
        assert!(desktop_json.contains(&permission), "{permission}");
        assert!(!mobile_json.contains(&permission) && !default_json.contains(&permission));
    }
    let src = source("exchange.rs");
    for name in ["exchange_set_enabled", "exchange_set_device"] {
        let at = src.find(&format!("pub fn {name}(")).expect(name);
        let before = &src[..at];
        let attr = before.rfind("#[tauri::command").expect("attribute");
        assert!(
            before[attr..].starts_with("#[tauri::command(async)]"),
            "{name} waits for a dialog: async"
        );
    }
    // nothing of it logs
    for file in ["exchange.rs", "exchange_client.rs", "exchange_store.rs"] {
        let text = source(file);
        for needle in [
            "println!",
            "eprintln!",
            "dbg!",
            "tracing::",
            "log::info",
            "log::warn",
            "log::error",
            "log::debug",
            "log::trace",
        ] {
            assert!(!text.contains(needle), "{file}: {needle}");
        }
    }
}

/// Every `.rs` file below `dir` (not `target`, not `gen`).
fn rust_files(dir: &std::path::Path, out: &mut Vec<std::path::PathBuf>) {
    for entry in fs::read_dir(dir).unwrap().flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        if path.is_dir() {
            if name != "target" && name != "gen" && name != "node_modules" {
                rust_files(&path, out);
            }
        } else if name.ends_with(".rs") {
            out.push(path);
        }
    }
}

/// A program started by bare name (`Command::new("reg")`) is looked up by Windows next to the
/// app's own exe first. The portable exe often lives in the Downloads folder, so a downloaded
/// file called `reg.exe` would run in its place. Programs are started by a full path that
/// Windows names (system folder) or that the app built itself, never by a text literal.
/// (A line rule: a literal on the next line or behind a `const` is not seen; reviews keep those out.)
#[test]
fn no_program_is_started_by_bare_name() {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let mut files = Vec::new();
    for dir in ["src", "crates", "plugins"] {
        rust_files(&root.join(dir), &mut files);
    }
    assert!(files.len() > 50, "found the sources");
    let mut hits = Vec::new();
    for file in files {
        let text = fs::read_to_string(&file).unwrap();
        for (n, line) in text.lines().enumerate() {
            let code = line.split("//").next().unwrap_or("");
            if let Some(at) = code.find("Command::new(") {
                let arg = code[at + "Command::new(".len()..].trim_start();
                if arg.starts_with('"') || arg.starts_with("r\"") || arg.starts_with("r#") {
                    hits.push(format!("{}:{}", file.display(), n + 1));
                }
            }
        }
    }
    assert!(hits.is_empty(), "started by bare name: {hits:?}");
}

/// F2 (launch review 2026-11): an answer given while the hub was stopped and started belongs to
/// controls that are gone. Every command that puts a native question re-checks after the answer
/// that the hub is still the one it asked about.
#[test]
fn every_remote_question_rechecks_the_hub_after_the_answer() {
    let commands = remote_commands_source();
    let mut asking = 0;
    for body in commands.split("#[tauri::command").skip(1) {
        let name = body
            .split("pub fn ")
            .nth(1)
            .and_then(|r| r.split('(').next())
            .unwrap_or("?");
        let ask = ["confirmed(&app", "asked(&app"]
            .iter()
            .filter_map(|q| body.find(q))
            .min();
        let Some(at) = ask else { continue };
        asking += 1;
        let after = &body[at..];
        assert!(
            after.contains("same_remote(&parts)") || after.contains("same_hub(&parts"),
            "{name} asks at the PC but does not re-check the hub after the answer"
        );
    }
    assert!(asking >= 4, "the asking commands were found ({asking})");
}

/// F3/NS7 (launch review 2026-11): the page writes only its backups (`backups/`, `backups/auto/`)
/// into the app data folder. Its file scope is exactly that folder, so the native private files
/// there (exchange inbox on Android, trust list, grants, keys) are out of reach on every platform,
/// not only because Windows separates Local and Roaming.
#[test]
fn the_page_file_scope_is_the_backup_folder_only() {
    for entry in fs::read_dir(format!("{}/capabilities", env!("CARGO_MANIFEST_DIR"))).unwrap() {
        let path = entry.unwrap().path();
        if path.extension().is_none_or(|e| e != "json") {
            continue;
        }
        let name = path.file_name().unwrap().to_string_lossy().into_owned();
        let value: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
        for p in value["permissions"].as_array().into_iter().flatten() {
            if p["identifier"] != "fs:scope" {
                continue;
            }
            let paths: Vec<&str> = p["allow"]
                .as_array()
                .unwrap()
                .iter()
                .map(|a| a["path"].as_str().unwrap())
                .collect();
            assert_eq!(
                paths,
                ["$APPDATA/backups/**", "$APPDATA/backups"],
                "{name}: file scope"
            );
            assert!(p.get("deny").is_none_or(|d| d.is_array()), "{name}");
        }
    }
    // the page's own file calls stay inside that folder
    let web = read("../src/core/backup/safety.ts");
    assert!(web.contains("export const BACKUP_DIR = 'backups';"));
    let auto = read("../src/core/backup/auto.ts");
    assert!(auto.contains("export const AUTO_DIR = `${BACKUP_DIR}/auto`;"));
    let recovery = read("../src/core/db/recovery.ts");
    assert!(recovery.contains("platform.files.write(`backups/${fileName}`"));
}

/// H6 (launch review 2026-11): the page cannot confirm a pairing by itself. `lan_pair_confirm`
/// takes no code from the page; Rust shows the name and the code of the waiting attempt in a
/// native question (cancel is the default) and confirms with its own copy of the code.
#[test]
fn a_pairing_is_confirmed_in_a_native_question_with_rust_s_own_code() {
    let lan = source("lan_sync.rs");
    let at = lan.find("pub fn lan_pair_confirm(").expect("command");
    let body = &lan[at..];
    let body = &body[..body.find("\n}\n").unwrap()];
    let head = &body[..body.find('{').unwrap()];
    assert!(
        !head.contains("code"),
        "the page hands over no code: {head}"
    );
    let ask = body.find("asked_to_pair(&app").expect("a native question");
    // never while a phone controls mouse and keyboard: ticket, check, question, ticket checked
    let ticket = body.find("remote.ticket()").expect("ticket");
    let busy = body
        .find("remote.full_session_open()")
        .expect("session check");
    let checked = body.find(".confirm(ticket)").expect("ticket checked");
    assert!(ticket < busy && busy < ask && ask < checked, "order");
    let helper = &lan[lan.find("fn asked_to_pair(").expect("helper")..];
    let helper = &helper[..helper.find("\n}\n").unwrap()];
    assert!(helper.contains("crate::native_ask::ask(app, title, text, false, allow, cancel)"));
    let confirm = body.find(".confirm_deliver(").expect("the confirm");
    assert!(ask < confirm, "asked before the confirm");
    assert!(
        body[..confirm].contains("pending"),
        "the code comes from the waiting attempt Rust holds"
    );
}

/// E4 (launch review 2026-11): pausing a device or switching it off at the PC drops its outbox.
#[test]
fn pausing_a_device_drops_its_outbox() {
    let src = source("exchange.rs");
    let at = src.find("pub fn exchange_set_device(").expect("command");
    let body = &src[at..];
    let body = &body[..body.find("\n}\n").unwrap()];
    let set = body.find(".set_device(&key, grant)").expect("the write");
    let drop = body
        .find("outbox.discard_for(")
        .expect("the outbox is dropped");
    assert!(set < drop, "after the grant is stored");
    assert!(body.contains("if !grant.on || grant.paused {"));
}

/// H2 (launch review 2026-11): every phone-side dialer gets its target through the Wi-Fi gate.
#[test]
fn every_phone_dialer_goes_through_the_wifi_gate() {
    for file in ["exchange_client.rs", "remote_client.rs"] {
        let src = source(file);
        let code = &src[..src.find("#[cfg(test)]").unwrap_or(src.len())];
        assert!(code.contains("crate::lan_client::dial_target("), "{file}");
        assert!(!code.contains("hub_entry("), "{file} dials around the gate");
    }
    let lan = source("lan_client.rs");
    let gate = &lan[lan.find("pub(crate) fn dial_target<").unwrap()..];
    let gate = &gate[..gate.find("\n}\n").unwrap()];
    assert!(gate.contains("if !dial_allowed(app.lan_watch().wifi_state()) {"));
}

/// E3/E4 (launch review 2026-11): off reaches the switch file without a running hub, nothing new
/// is queued for a paused device, and an exchange answer belongs to the hub that asked.
#[test]
fn exchange_off_pause_and_answers_hold() {
    let src = source("exchange.rs");
    let body = |name: &str| {
        let at = src.find(&format!("pub fn {name}(")).unwrap();
        let b = &src[at..];
        b[..b.find("\n}\n").unwrap()].to_owned()
    };
    let enabled = body("exchange_set_enabled");
    let early = enabled
        .find("exchange_dir(&app).ok_or(\"no-data-dir\")")
        .expect("off without a hub, under the slot lock");
    let attach = &src[src.find("pub fn attach(").unwrap()..];
    let attach = &attach[..attach.find("\n}\n").unwrap()];
    assert!(
        attach.contains("if !switch_at(&dir).enabled() {"),
        "attach applies an earlier off"
    );
    assert!(early < enabled.find("let parts = state.parts()?;").unwrap());
    let file = &enabled[early..];
    assert!(file.contains("switch_at(&dir)") && file.contains(".set(false)"));
    let send = body("exchange_send");
    assert!(send.find("effective()").unwrap() < send.find("outbox.push(").unwrap());
    let ask = &src[src.find("fn ask(").unwrap()..];
    let ask = &ask[..ask.find("\n}\n").unwrap()];
    assert!(
        ask.find(".confirm(ticket)").unwrap()
            < ask
                .find("Arc::ptr_eq(&now.exchange, &parts.exchange)")
                .unwrap()
    );
}

/// The bank folder (finance, package 4b): the webview never names a path. Choose, forget and list
/// take only the app; read takes one file name, which the crate checks (plain name, directly
/// inside). Rust opens the folder dialog itself, and the module never writes into the folder.
#[test]
fn bank_folder_commands_take_no_path() {
    let src = source("bank_folder.rs");
    for name in [
        "bank_folder_choose",
        "bank_folder_forget",
        "bank_folder_list",
    ] {
        assert!(
            src.contains(&format!(
                "#[tauri::command(async)]\npub fn {name}(app: AppHandle) ->"
            )),
            "{name}"
        );
    }
    assert!(src.contains(
        "#[tauri::command(async)]\npub fn bank_folder_read(app: AppHandle, name: String) ->"
    ));
    assert_eq!(src.matches("#[tauri::command").count(), 4);
    assert!(src.contains(".blocking_pick_folder()"));
    // The only file it writes or removes is its own config file.
    assert_eq!(src.matches("std::fs::write(").count(), 1);
    assert_eq!(src.matches("std::fs::remove_file(").count(), 1);
    assert!(src.contains("std::fs::remove_file(config_file(&app)?)"));
    assert!(!src.contains("rename(") && !src.contains("remove_dir"));
    // Desktop only: Android gets none of them.
    let mobile = read("capabilities/mobile.json");
    let default = read("capabilities/default.json");
    assert!(!mobile.contains("bank-folder") && !default.contains("bank-folder"));
}

/// Rule "no free input" of PC care (`docs/rules/disk-pc-care.md`, PC optimieren CONCEPT §1): no
/// command of `src/optimize.rs` takes a path, a key, a value name, a program or a URI. Every
/// argument is the app handle or state, a number id, a yes/no, the closed `Target` (a switch or a
/// catalogue choice), the closed `Profile` (`play` | `battery`, optional), or a text that the
/// command checks against a closed list before using it.
#[test]
fn optimize_commands_take_only_ids_closed_enums_or_catalogue_checked_text() {
    let src = source("optimize.rs");
    let mut seen = 0;
    for (at, _) in src.match_indices("#[tauri::command") {
        let start = at + src[at..].find("pub fn ").expect("command fn");
        let name_end = start + src[start..].find('(').unwrap();
        let name = src[start + "pub fn ".len()..name_end].trim().to_owned();
        let args_end = name_end + src[name_end..].find(") ->").expect("return type");
        let body_end = args_end + src[args_end..].find("\n}\n").expect("end of fn");
        let body = &src[args_end..body_end];
        seen += 1;
        for arg in src[name_end + 1..args_end]
            .split(',')
            .map(str::trim)
            .filter(|a| !a.is_empty())
        {
            // `State<'_, PcCare>` splits at its comma
            if arg == "PcCare>" {
                continue;
            }
            let (arg_name, ty) = arg.split_once(':').expect("name: type");
            let (arg_name, ty) = (arg_name.trim(), ty.trim());
            match ty {
                "AppHandle" | "State<'_" | "u64" | "bool" | "Target" => {}
                // The closed serde enum of `pc_tune::journal`; only the power-plan change takes it.
                "Option<Profile>" => assert_eq!(
                    (name.as_str(), arg_name),
                    ("disk_tweak_set", "profile"),
                    "{name}: a profile argument"
                ),
                "String" => {
                    // A text names an entry of a closed list and is looked up there before use.
                    let checked = match (name.as_str(), arg_name) {
                        ("disk_care_open_tool", "tool") => body.contains("Tool::from_code(&tool)"),
                        ("disk_startup_set", "id") => body.contains("startup::set_enabled("),
                        ("disk_tweak_set", "id") => body.contains("tweaks::set_as("),
                        _ => false,
                    };
                    assert!(
                        checked,
                        "{name}({arg_name}: String) is not checked against a list"
                    );
                }
                other => panic!("{name}: argument {arg_name} has the type {other}"),
            }
            for word in ["path", "key", "uri", "url", "program", "value", "command"] {
                assert!(
                    !arg_name.to_ascii_lowercase().contains(word),
                    "{name}: argument {arg_name}"
                );
            }
        }
    }
    assert!(seen >= 16, "parsed {seen} commands");
    assert!(
        src.contains("tweaks::set_as("),
        "the profile goes through the catalogue"
    );
    // D2: the memory speed is read only once `ramSpeed` passed its hand test, checked before the
    // SMBIOS read.
    let ram = &src[src
        .find("pub fn disk_opt_ram_speed(")
        .expect("disk_opt_ram_speed")..];
    let gate = ram
        .find("reads::verified(::pc_tune::reads::RAM_SPEED)")
        .expect("ramSpeed gate");
    assert!(gate < ram.find("system_info::ram_speed()").expect("read"));
    // Package 3 writes nothing: none of its commands reaches the journal or the registry.
    for name in [
        "disk_opt_ram_speed",
        "disk_opt_driver",
        "disk_opt_clock",
        "disk_opt_reads",
    ] {
        let at = src.find(&format!("pub fn {name}(")).unwrap();
        let body = &src[at..at + src[at..].find("\n}\n").unwrap()];
        for w in [
            "care.with",
            "set_as",
            "set_enabled",
            "Journal",
            "apply_undo",
        ] {
            assert!(!body.contains(w), "{name}: {w}");
        }
    }
    // The new reads of "Optimieren" take nothing at all.
    for name in [
        "disk_care_tools",
        "disk_display_modes",
        "disk_has_battery",
        "disk_opt_reads",
        "disk_opt_ram_speed",
        "disk_opt_driver",
        "disk_opt_clock",
    ] {
        assert!(
            src.contains(&format!("pub fn {name}() ->")),
            "{name} takes arguments"
        );
    }
}

/// Device exchange, package 2c: no file command takes or gives a path – only tokens. Every file
/// command runs off the main thread (dialogs, hashing, copying). The phone's picker/share plugin
/// has no command of its own and is granted nowhere: only Rust reaches it.
#[test]
fn exchange_file_commands_take_tokens_never_paths() {
    for (file, prefix) in [
        ("exchange.rs", "exchange_"),
        ("exchange_client.rs", "exchange_client_"),
    ] {
        let src = source(file);
        let mut at = 0;
        let mut seen = 0;
        while let Some(found) = src[at..].find("#[tauri::command") {
            let start = at + found;
            let attr_end = start + src[start..].find(']').unwrap();
            let attr = &src[start..=attr_end];
            let sig_end = start + src[start..].find('{').unwrap();
            let sig = &src[start..sig_end];
            at = sig_end;
            if !sig.contains(&format!("fn {prefix}")) {
                continue;
            }
            seen += 1;
            assert!(
                !sig.contains("PathBuf") && !sig.contains("path:") && !sig.contains("&Path"),
                "{file}: a command takes or gives a path: {sig}"
            );
            assert!(
                attr.contains("async") || sig.contains("async fn"),
                "{file}: a command runs on the main thread: {sig}"
            );
        }
        assert!(seen >= 8, "{file}: commands not found");
    }
    // L1b „Zu Unterlagen …“: the two read commands take an id or a token and give bytes only
    for (file, name, arg) in [
        ("exchange.rs", "exchange_read", "token: String"),
        ("downloads.rs", "downloads_read", "id: u64"),
    ] {
        let src = source(file);
        let at = src.find(&format!("pub fn {name}(")).expect(name);
        let sig = &src[at..at + src[at..].find('{').unwrap()];
        assert!(
            !sig.contains("PathBuf") && !sig.contains("path") && !sig.contains("Path"),
            "{name}: takes or gives a path: {sig}"
        );
        assert!(sig.contains(arg), "{name}: {sig}");
        assert!(
            sig.contains("Result<tauri::ipc::Response, String>"),
            "{name}: bytes only: {sig}"
        );
        let body = &src[at..];
        let body = &body[..body.find("\n}\n").unwrap()];
        assert!(
            body.contains("crate::file_read::read_capped("),
            "{name}: not capped"
        );
    }
    // the exchange's read is refused while a phone controls mouse and keyboard, like _Öffnen_
    let src = source("exchange.rs");
    let at = src.find("pub fn exchange_read(").unwrap();
    let body = &src[at..];
    let body = &body[..body.find("\n}\n").unwrap()];
    assert!(body.contains("still_uncontrolled_in(") && body.contains("exchange_files::openable("));
    let build = std::fs::read_to_string(
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("plugins/exchange-files/build.rs"),
    )
    .unwrap();
    assert!(build.contains("const COMMANDS: &[&str] = &[];"));
    for cap in [
        "capabilities/default.json",
        "capabilities/desktop.json",
        "capabilities/mobile.json",
        "capabilities/capture.json",
    ] {
        assert!(
            !permissions_of(cap)
                .iter()
                .any(|p| p.starts_with("exchange-files:")),
            "{cap}"
        );
    }
    // package 3: the share target's copy is Rust's call alone – no command, no permission for it
    let share_build = std::fs::read_to_string(
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("plugins/share-intent/build.rs"),
    )
    .unwrap();
    assert!(!share_build.contains("copy_shared") && !share_build.contains("copyShared"));
    for cap in [
        "capabilities/default.json",
        "capabilities/desktop.json",
        "capabilities/mobile.json",
        "capabilities/capture.json",
    ] {
        assert!(
            !permissions_of(cap)
                .iter()
                .any(|p| p.contains("copy-shared")),
            "{cap}"
        );
    }
    // _Öffnen_ is checked in Rust (risk class and the name on disk), never trusted from the page
    let src = source("exchange.rs");
    let open = &src[src.find("pub fn exchange_open_file(").unwrap()..];
    assert!(open[..open.find("\n}\n").unwrap()].contains("exchange_files::openable("));
}

/// Built-in model on the phone (package 4): the same commands as on the desktop, granted in
/// `mobile.json`, except `llm_import` (no file dialog of the shell on the phone: own GGUF files stay
/// desktop-only). llama.cpp is a dependency of the desktop and of 64-bit Android only.
#[test]
fn the_phone_gets_the_built_in_model_without_own_files() {
    let shared = [
        "llm_status",
        "llm_download",
        "llm_download_cancel",
        "llm_remove",
        "llm_load",
        "llm_unload",
        "llm_generate",
        "llm_cancel",
    ];
    let mobile = mobile_handler_commands();
    let desktop = handler_commands();
    let mobile_json = permissions_of("capabilities/mobile.json");
    let desktop_json = permissions_of("capabilities/desktop.json");
    for name in shared {
        let permission = format!("allow-{}", name.replace('_', "-"));
        assert!(mobile.iter().any(|c| c == name), "{name}: not on the phone");
        assert!(desktop.iter().any(|c| c == name), "{name}: not on the PC");
        assert!(
            mobile_json.contains(&permission),
            "{permission}: mobile.json"
        );
        assert!(
            desktop_json.contains(&permission),
            "{permission}: desktop.json"
        );
    }
    assert!(!mobile.iter().any(|c| c == "llm_import"));
    assert!(!mobile_json.contains(&"allow-llm-import".to_owned()));
    assert!(!permissions_of("capabilities/default.json").contains(&"allow-llm-import".to_owned()));
    let llm = source("local_llm.rs");
    let real = &llm[llm.find("mod real {").expect("real module")..];
    let import = real.find("pub async fn llm_import(").expect("llm_import");
    let attrs = &real[real[..import].rfind("///").unwrap()..import];
    assert!(
        attrs.contains("#[cfg(desktop)]"),
        "the real llm_import is desktop-only"
    );
    // the phone loads with a smaller context (RAM)
    assert!(llm.contains("#[cfg(target_os = \"android\")]\npub const MAX_CONTEXT: u32 = 4096;"));
    // LF line ends: a Windows checkout has CRLF
    let cargo = read("Cargo.toml").replace("\r\n", "\n");
    let android = cargo
        .find(
            "[target.'cfg(all(target_os = \"android\", target_arch = \"aarch64\"))'.dependencies]",
        )
        .expect("aarch64 table");
    assert!(cargo[android..].starts_with(
        "[target.'cfg(all(target_os = \"android\", target_arch = \"aarch64\"))'.dependencies]\ntaschenmesser-local-llm"
    ));
    assert!(!cargo[..cargo.find("[target.").unwrap()].contains("taschenmesser-local-llm ="));
}
