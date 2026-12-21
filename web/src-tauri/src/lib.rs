//! Native shell of Nemo. The app itself is the web frontend in `../src`; this crate only
//! provides the window and the plugins that `web/src/core/platform/tauri` wraps behind the
//! `PlatformService` interface. Keep it thin: logic belongs into the (tested) TypeScript side.

#[cfg(desktop)]
mod association;
#[cfg(desktop)]
mod bank_folder;
#[cfg(desktop)]
mod browser;
#[cfg(windows)]
mod browser_win;
#[cfg(desktop)]
mod capture;
mod device_wipe;
#[cfg(desktop)]
mod disk;
#[cfg(desktop)]
mod downloads;
#[cfg(desktop)]
mod file_read;
// Home-network sync, device side: the phone, and a second PC that pairs with the hub PC.
mod lan_client;
#[cfg(desktop)]
mod lan_sync;
#[cfg(desktop)]
mod lan_sync_net;
#[cfg(desktop)]
mod local_api;
// The page's fetch: public addresses only, the home network only where the user allowed.
mod net;
// Built-in local model: the desktop app, and the phone for the chat ("Leicht" models, 64-bit only;
// any other build gets the stub that answers `build` / `platform`).
mod local_llm;
#[cfg(desktop)]
mod oauth;
#[cfg(desktop)]
mod optimize;
#[cfg(desktop)]
mod panic_log;
#[cfg(desktop)]
mod portable;
// Device exchange: the PC side (desktop), the phone side (mobile and unit tests) and the files
// both keep their delivery state in.
#[cfg(desktop)]
mod exchange;
#[cfg(any(mobile, test))]
mod exchange_client;
// Windows: files dropped on the exchange page reach Rust as paths through WebView2 (package 2c).
#[cfg(windows)]
mod exchange_drop;
mod exchange_files;
mod exchange_store;
#[cfg(desktop)]
mod native_ask;
#[cfg(desktop)]
mod remote;
#[cfg(desktop)]
mod remote_notice;
#[cfg(desktop)]
mod remote_power;
#[cfg(desktop)]
mod remote_programs;
// Remote control, phone side. Compiled for the phone (and for the unit tests): on the desktop no
// command of it is registered.
#[cfg(any(mobile, test))]
mod remote_client;
#[cfg(desktop)]
mod screenshot;
#[cfg(desktop)]
mod system;
#[cfg(desktop)]
mod texts;
#[cfg(desktop)]
mod torrent;
#[cfg(desktop)]
mod update;
#[cfg(desktop)]
pub mod vault_bridge;
#[cfg(desktop)]
pub mod vault_host;
#[cfg(desktop)]
mod webview2;
#[cfg(desktop)]
mod window_state;

/// Windows creates the main window itself (config `tauri.windows.conf.json` sets `create: false`) so
/// that portable mode can point WebView2 at a `data/` folder next to the executable.
#[cfg(windows)]
fn create_main_window(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let config = app
        .config()
        .app
        .windows
        .first()
        .cloned()
        .ok_or("no window configured")?;
    let mut builder = tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?;
    // As it was left; the first start maximised (src/window_state.rs).
    let open = window_state::opening(
        app.handle(),
        (
            config.min_width.unwrap_or(380.0),
            config.min_height.unwrap_or(560.0),
        ),
        (config.width, config.height),
    );
    builder = builder.inner_size(open.width, open.height);
    // A kept place is in physical px (the builder only takes logical ones): the window is made hidden,
    // moved, maximised there and then shown, so it never shows at a wrong place first.
    let place = open.position;
    builder = match place {
        Some(_) => builder.visible(false),
        None => builder.center().maximized(open.maximized),
    };
    if let Some(dir) = std::env::current_exe()
        .ok()
        .and_then(|exe| portable::data_dir(&exe, &app.config().identifier))
    {
        builder = builder.data_directory(dir);
    }
    // Dev-Preview: say so in the title bar (the stable build keeps the configured title).
    if portable::is_dev_identifier(&app.config().identifier) {
        builder = builder.title("Nemo Dev");
    }
    // Started by "start with Windows" (see capture.rs): stay in the tray.
    let autostart = std::env::args().any(|a| a == capture::AUTOSTART_FLAG);
    if autostart {
        builder = builder.visible(false);
    }
    let window = builder.build()?;
    if let Some((x, y)) = place {
        let _ = window.set_position(window_state::place(x, y));
        // Again on the monitor it now stands on (its scaling may differ from the primary one's).
        let _ = window.set_size(tauri::LogicalSize::new(open.width, open.height));
        if open.maximized {
            let _ = window.maximize();
        }
        if !autostart && config.visible {
            let _ = window.show();
        }
    }
    Ok(())
}

/// Linux and macOS: the main window comes from the config; it is moved to the kept geometry (or
/// maximised the first time) right after it was made.
#[cfg(all(desktop, not(windows)))]
fn restore_main_window(app: &mut tauri::App) {
    use tauri::Manager as _;
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let config = app.config().app.windows.first().cloned();
    let (min, default) = config.map_or(((380.0, 560.0), (1100.0, 800.0)), |c| {
        (
            (c.min_width.unwrap_or(380.0), c.min_height.unwrap_or(560.0)),
            (c.width, c.height),
        )
    });
    let open = window_state::opening(app.handle(), min, default);
    let _ = window.set_size(tauri::LogicalSize::new(open.width, open.height));
    match open.position {
        Some((x, y)) => {
            let _ = window.set_position(window_state::place(x, y));
        }
        None => {
            let _ = window.center();
        }
    }
    if open.maximized {
        let _ = window.maximize();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Windows: explain a missing WebView2 runtime instead of failing silently, then tidy up after an update.
    #[cfg(windows)]
    {
        if !webview2::ensure_runtime() {
            return;
        }
        if let Ok(exe) = std::env::current_exe() {
            let args: Vec<String> = std::env::args().collect();
            portable::startup(&exe, &args);
        }
    }

    let builder = tauri::Builder::default();

    // Must be registered first. A second start (double click, "start with Windows" while the app
    // sits in the tray) hands over to the running instance instead of opening a second one that
    // would share the same profile and lose the hotkey. `portable::startup` above has already
    // waited for the previous process after a self-update, so an update relaunch is not mistaken
    // for a second instance.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
        // A second start with a magnet link or .torrent file (the OS association) hands it over.
        association::remember(app, &args);
        capture::show_main(app);
    }));

    let builder = builder
        .plugin(tauri_plugin_notification::init())
        .manage(net::Net::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        // Android self-update (download + installer intent); a stub that reports `unsupported` elsewhere.
        .plugin(tauri_plugin_apk_installer::init())
        // OS keystore, biometric gate for the vault key, screenshot protection (Android).
        .plugin(tauri_plugin_secure_store::init())
        // Text and links shared from other Android apps (ACTION_SEND).
        .plugin(tauri_plugin_share_intent::init())
        // Android: system bars hidden and screen kept on while the cockpit is open.
        .plugin(tauri_plugin_screen_mode::init())
        // Android, home-network sync: Wi-Fi events for the web app, hub search for lan_client.rs.
        .plugin(tauri_plugin_lan_watch::init());
    // Finance: payment notifications of the apps the user ticks become suggestions (Android only, off by
    // default: an empty allow-list; rules in docs/rules/payment-notifications.md).
    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_payment_notes::init());
    // Vault: a native alarm clears a copied secret on time while the page's timer is frozen in the
    // background (granted in capabilities/mobile.json only).
    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_clip_clear::init());
    // Home-screen widgets: the page hands over today's small snapshot; a tap opens a fixed screen (granted in
    // capabilities/mobile.json only).
    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_home_widgets::init());
    // Device exchange (package 2c): the picker, share sheet and „Speichern unter“ – reached from Rust
    // only (src/exchange_client.rs), the plugin has no command.
    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_exchange_files::init());

    // The device side of home-network sync (pairing by QR, requests to the hub PC): the phone, and a
    // second PC (one path per device, see lan_client.rs). The QR is scanned in the app (camera or
    // webcam in the WebView), not by a native scanner view.
    let builder = builder.manage(lan_client::LanClient::default());
    #[cfg(mobile)]
    let builder = builder
        .manage(remote_client::RemoteClient::default())
        .manage(exchange_client::ExchangeClient::default())
        .manage(local_llm::LocalLlm::new());

    // Desktop self-update (signature-verified by the plugin; see update.rs).
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        // Quick capture: global hotkey and "start with Windows" are driven from capture.rs.
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![capture::AUTOSTART_FLAG]),
        ))
        .manage(association::Launch::default())
        .manage(browser::BrowserState::default())
        .manage(capture::CaptureState::default())
        .manage(screenshot::SnipKey::default())
        .on_window_event(|window, event| {
            window_state::on_window_event(window, event);
            capture::on_window_event(window, event);
        })
        .manage(update::PendingUpdate::default())
        .manage(oauth::OAuthListener::default())
        .manage(lan_sync::LanSync::default())
        .manage(remote::RemoteHost::default())
        .manage(exchange::ExchangeHost::default())
        .manage(local_api::LocalApi::default())
        .manage(disk::DiskScans::default())
        .manage(optimize::PcCare::default())
        .manage(downloads::Downloads::default())
        .manage(torrent::Torrents::default())
        .manage(system::SystemMonitor::default())
        .manage(local_llm::LocalLlm::new())
        .manage(vault_bridge::VaultBridge::default())
        .invoke_handler(tauri::generate_handler![
            downloads::downloads_watch,
            net::net_fetch,
            net::net_fetch_send,
            net::net_fetch_read_body,
            net::net_fetch_cancel,
            net::net_fetch_cancel_body,
            net::net_allow,
            association::launch_take_pending,
            association::association_status,
            association::association_set,
            torrent::torrent_configure,
            torrent::torrent_stop,
            torrent::torrent_preview,
            torrent::torrent_add,
            torrent::torrent_pause,
            torrent::torrent_resume,
            torrent::torrent_remove,
            torrent::torrent_watch,
            torrent::torrent_pick_file,
            downloads::downloads_default_dir,
            downloads::downloads_add,
            downloads::downloads_pick_dir,
            bank_folder::bank_folder_choose,
            bank_folder::bank_folder_forget,
            bank_folder::bank_folder_list,
            bank_folder::bank_folder_read,
            screenshot::screen_snip,
            screenshot::desktop_set_snip_hotkey,
            downloads::downloads_pause,
            downloads::downloads_resume,
            downloads::downloads_remove,
            downloads::downloads_set_limit,
            downloads::downloads_set_job_limit,
            downloads::downloads_global_limit,
            downloads::downloads_verify,
            downloads::downloads_reveal,
            downloads::downloads_read,
            browser::browser_open,
            browser::browser_navigate,
            browser::browser_back,
            browser::browser_forward,
            browser::browser_reload,
            browser::browser_close,
            browser::browser_show,
            browser::browser_set_zoom,
            browser::browser_configure,
            browser::browser_clear_data,
            update::check_update,
            update::install_update,
            oauth::oauth_listen_start,
            oauth::oauth_listen_wait,
            lan_sync::lan_hub_start,
            lan_sync::lan_hub_stop,
            lan_sync::lan_hub_status,
            lan_sync::lan_pair_open,
            lan_sync::lan_pair_confirm,
            lan_sync::lan_pair_cancel,
            lan_sync::lan_devices,
            lan_sync::lan_revoke,
            lan_sync::lan_hub_rotate,
            lan_sync::lan_hub_request,
            lan_sync::lan_home_set,
            remote::remote_status,
            remote::remote_set_enabled,
            remote::remote_set_device,
            remote::remote_end,
            remote::remote_set_notice,
            remote::remote_programs,
            remote::remote_program_add,
            remote::remote_program_remove,
            remote_power::remote_power_status,
            remote_power::remote_power_cancel,
            remote_power::remote_set_busy,
            exchange::exchange_status,
            exchange::exchange_send,
            exchange::exchange_take,
            exchange::exchange_confirm,
            exchange::exchange_set_enabled,
            exchange::exchange_set_device,
            exchange::exchange_files,
            exchange::exchange_drag_start,
            exchange::exchange_pick_files,
            exchange::exchange_answer,
            exchange::exchange_withdraw,
            exchange::exchange_forget,
            exchange::exchange_resend,
            exchange::exchange_open_file,
            exchange::exchange_reveal,
            exchange::exchange_thumb,
            exchange::exchange_read,
            exchange::exchange_folder,
            exchange::exchange_choose_folder,
            exchange::exchange_reset_folder,
            exchange::exchange_reveal_folder,
            lan_client::lan_client_pair,
            lan_client::lan_client_pair_cancel,
            lan_client::lan_client_request,
            lan_client::lan_client_unpair,
            device_wipe::desktop::device_wipe,
            local_api::local_api_start,
            local_api::local_api_stop,
            local_api::local_api_set_tokens,
            local_api::local_api_respond,
            disk::disk_list_drives,
            disk::disk_scan_start,
            disk::disk_scan_cancel,
            disk::disk_scan_pause,
            disk::disk_scan_drop,
            disk::disk_scan_live,
            disk::disk_children,
            disk::disk_node,
            disk::disk_query,
            disk::disk_steam_games,
            disk::disk_known_places,
            disk::disk_place_sizes,
            disk::disk_recycle_size,
            disk::disk_node_path,
            disk::disk_reveal,
            disk::disk_find_duplicates,
            disk::disk_duplicates_cancel,
            disk::disk_can_delete,
            disk::disk_delete_plan,
            disk::disk_delete,
            disk::disk_delete_cancel,
            disk::disk_cleanup_scan,
            disk::disk_cleanup_cancel,
            optimize::disk_care_history,
            optimize::disk_care_open_tool,
            optimize::disk_care_undo,
            optimize::disk_care_health,
            optimize::disk_startup_list,
            optimize::disk_startup_set,
            optimize::disk_tweaks_list,
            optimize::disk_tweak_set,
            optimize::disk_tweaks_reset_all,
            optimize::disk_care_tools,
            optimize::disk_display_modes,
            optimize::disk_has_battery,
            optimize::disk_opt_reads,
            optimize::disk_opt_ram_speed,
            optimize::disk_opt_driver,
            optimize::disk_opt_clock,
            local_llm::llm_status,
            local_llm::llm_download,
            local_llm::llm_download_cancel,
            local_llm::llm_import,
            local_llm::llm_remove,
            local_llm::llm_load,
            local_llm::llm_unload,
            local_llm::llm_generate,
            local_llm::llm_cancel,
            system::system_info,
            system::system_processes,
            system::system_disk_io,
            system::system_health,
            system::system_open_task_manager,
            system::system_game_active,
            system::system_play_tone,
            capture::capture_set_hotkey,
            capture::desktop_set_vault_hotkey,
            capture::desktop_set_voice_hotkey,
            vault_bridge::vault_bridge_start,
            vault_bridge::vault_bridge_respond,
            vault_bridge::vault_bridge_stop,
            vault_bridge::vault_bridge_state,
            vault_bridge::vault_bridge_register,
            vault_bridge::vault_bridge_status,
            vault_bridge::vault_bridge_unregister,
            capture::capture_hide,
            capture::capture_read_clipboard,
            capture::desktop_set_close_to_tray,
            capture::desktop_set_tray_labels,
            capture::desktop_set_tray_today,
            capture::desktop_set_autostart,
            capture::desktop_autostart_enabled,
            capture::desktop_info,
            capture::desktop_data_dir,
            capture::desktop_safe_mode,
            capture::desktop_take_panic_log,
            capture::desktop_open_data_dir,
            capture::desktop_show_main
        ]);

    // Android has no other app command: only the device side of home-network sync (granted in
    // capabilities/default.json; the desktop list above is the one `tests/commands.rs` reads), the
    // phone side of remote control and device exchange, and the built-in model without `llm_import`
    // (granted in capabilities/mobile.json).
    #[cfg(mobile)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        lan_client::lan_client_pair,
        net::net_fetch,
        net::net_fetch_send,
        net::net_fetch_read_body,
        net::net_fetch_cancel,
        net::net_fetch_cancel_body,
        net::net_allow,
        lan_client::lan_client_pair_cancel,
        lan_client::lan_client_request,
        lan_client::lan_client_unpair,
        device_wipe::mobile::device_wipe,
        remote_client::remote_client_open,
        remote_client::remote_client_send,
        remote_client::remote_client_text,
        remote_client::remote_client_pointer,
        remote_client::remote_client_power,
        remote_client::remote_client_program,
        remote_client::remote_client_close,
        exchange_client::exchange_client_open,
        exchange_client::exchange_client_send,
        exchange_client::exchange_client_ping,
        exchange_client::exchange_client_close,
        exchange_client::exchange_client_take,
        exchange_client::exchange_client_confirm,
        exchange_client::exchange_client_files,
        exchange_client::exchange_client_send_file,
        exchange_client::exchange_client_pick,
        exchange_client::exchange_client_send_shared,
        exchange_client::exchange_client_answer,
        exchange_client::exchange_client_withdraw,
        exchange_client::exchange_client_forget,
        exchange_client::exchange_client_resend,
        exchange_client::exchange_client_thumb,
        exchange_client::exchange_client_share,
        exchange_client::exchange_client_save,
        exchange_client::exchange_client_clip,
        exchange_client::exchange_client_space,
        local_llm::llm_status,
        local_llm::llm_download,
        local_llm::llm_download_cancel,
        local_llm::llm_remove,
        local_llm::llm_load,
        local_llm::llm_unload,
        local_llm::llm_generate,
        local_llm::llm_cancel
    ]);

    // Windows creates the main window itself (portable data folder); every desktop OS then sets up
    // the hidden capture window and the tray.
    #[cfg(desktop)]
    let builder = builder.setup(|app| {
        #[cfg(windows)]
        create_main_window(app)?;
        // Elsewhere the configured window exists already: it takes the kept geometry now.
        #[cfg(not(windows))]
        restore_main_window(app);
        #[cfg(windows)]
        exchange_drop::hook(app.handle());
        // From here on a panic leaves a line in `<data folder>/logs/panic.log` (diagnostics export).
        if let Some(dir) = capture::app_data_folder(app.handle()) {
            panic_log::install(dir.join("logs"));
        }
        // Started with a magnet link or .torrent file (OS association): the page fetches it once loaded.
        association::remember(app.handle(), &std::env::args().collect::<Vec<_>>());
        capture::setup(app)
    });

    builder
        .run(tauri::generate_context!())
        .expect("error while running Nemo");
}
