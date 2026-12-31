#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod handover;
mod sign_in;
mod updates;
mod windows;

use holocom_core::{
    config::{data_dir, Config},
    engine::{Engine, Signal, Snapshot},
    game,
    history::Entry,
    journal, login,
    server, PORT, VERSION,
};
use serde::Serialize;
use std::{
    path::Path,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    thread,
    time::Duration,
};
use tauri::{
    ipc::Response,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WindowEvent, Wry,
};
use windows::{hide, show};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_opener::OpenerExt;

struct TrayItems(Vec<MenuItem<Wry>>);

/// Problems found at startup that the window must show.
#[derive(Default)]
struct Status {
    server_error: Mutex<Option<String>>,
    shortcut_error: Mutex<Option<String>>,
    quitting: AtomicBool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppStatus {
    server_error: Option<String>,
    shortcut_error: Option<String>,
    overlay_url: String,
    update: updates::View,
}

fn text(value: &Mutex<Option<String>>) -> Option<String> {
    value.lock().map(|value| value.clone()).unwrap_or_default()
}

/// Closes Holocom, and installs a downloaded update when the game is not running.
fn quit(app: &AppHandle) {
    if app.state::<Status>().quitting.swap(true, Ordering::SeqCst) {
        return;
    }
    if !app.state::<Engine>().snapshot().game_running {
        updates::install(app);
    }
    app.exit(0);
}

fn start_game(app: &AppHandle) -> Result<(), String> {
    let swtor = app.state::<Engine>().game_path().ok_or("gameNotFound")?;
    if login::has_password(app.state::<Engine>().dir()) && sign_in::start(app, &swtor) {
        return Ok(());
    }
    open_game(app, &swtor)
}

fn open_game(app: &AppHandle, swtor: &Path) -> Result<(), String> {
    let opener = app.opener();
    for target in game::launch_targets(swtor) {
        let opened = if target.starts_with("steam:") {
            opener.open_url(&target, None::<&str>)
        } else if Path::new(&target).is_file() {
            opener.open_path(&target, None::<&str>)
        } else {
            continue;
        };
        if opened.is_ok() {
            return Ok(());
        }
    }
    Err("launchFailed".into())
}

fn set_shortcut(app: &AppHandle, shortcut: &str) -> Result<(), String> {
    let shortcuts = app.global_shortcut();
    let _ = shortcuts.unregister_all();
    let result = if shortcut.is_empty() { Ok(()) } else { shortcuts.register(shortcut).map_err(|_| "shortcutTaken".to_owned()) };
    if let Ok(mut error) = app.state::<Status>().shortcut_error.lock() {
        *error = result.clone().err();
    }
    result
}

#[tauri::command]
fn snapshot(engine: State<Engine>) -> Snapshot {
    engine.snapshot()
}

#[tauri::command]
fn status(app: AppHandle, status: State<Status>) -> AppStatus {
    AppStatus {
        server_error: text(&status.server_error),
        shortcut_error: text(&status.shortcut_error),
        overlay_url: format!("http://127.0.0.1:{PORT}/overlay"),
        update: updates::view(&app),
    }
}

#[tauri::command]
fn get_config(engine: State<Engine>) -> Config {
    engine.config()
}

#[tauri::command(async)]
fn set_config(app: AppHandle, engine: State<Engine>, config: Config) -> Result<Config, String> {
    let previous = engine.config().say_shortcut;
    let shortcut = config.say_shortcut.clone();
    if shortcut != previous {
        if let Err(error) = set_shortcut(&app, &shortcut) {
            let _ = set_shortcut(&app, &previous);
            return Err(error);
        }
    }
    let saved = engine.set_config(config)?;
    let _ = app.emit("config", &saved);
    Ok(saved)
}

#[tauri::command]
fn fights(engine: State<Engine>) -> Vec<Entry> {
    engine.fights()
}

#[tauri::command]
fn clear_fights(engine: State<Engine>) -> Result<(), String> {
    engine.clear_fights().map_err(|error| error.to_string())
}

#[tauri::command(async)]
fn icon(engine: State<Engine>, name: String) -> Result<Response, String> {
    engine.icon(&name).map(Response::new).ok_or_else(|| "iconNotFound".into())
}

#[tauri::command(async)]
fn launch(app: AppHandle) -> Result<(), String> {
    start_game(&app)
}

/// Asks for a folder. Returns nothing when the player cancels.
#[tauri::command(async)]
fn pick_folder(app: AppHandle) -> Option<String> {
    let folder = app.dialog().file().blocking_pick_folder()?;
    Some(folder.into_path().ok()?.to_string_lossy().into_owned())
}

#[tauri::command]
fn say(app: AppHandle, engine: State<Engine>, text: String) -> bool {
    let sent = engine.say(&text);
    if sent {
        hide(&app, "say");
    }
    sent
}

#[tauri::command]
fn close_say(app: AppHandle) {
    hide(&app, "say");
}

#[tauri::command]
fn has_password(engine: State<Engine>) -> bool {
    login::has_password(engine.dir())
}

/// The interface can write the password but never read it back.
#[tauri::command]
fn save_password(engine: State<Engine>, password: String) -> Result<(), String> {
    login::save_password(engine.dir(), &password).map_err(|_| "passwordNotSaved".into())
}

#[tauri::command]
fn forget_password(engine: State<Engine>) -> Result<(), String> {
    login::forget_password(engine.dir()).map_err(|_| "failed".into())
}

/// Names of the tray menu, in the language of the interface.
#[tauri::command]
fn tray_texts(items: State<TrayItems>, texts: Vec<String>) {
    for (item, text) in items.0.iter().zip(texts) {
        let _ = item.set_text(text);
    }
}

#[tauri::command]
fn mini(app: AppHandle, on: bool) {
    show(&app, if on { "mini" } else { "main" });
    hide(&app, if on { "main" } else { "mini" });
}

#[tauri::command]
fn open_project(app: AppHandle) {
    let _ = app.opener().open_url("https://github.com/LOCALGLOCKUSR/SWTOR", None::<&str>);
}

#[tauri::command]
fn check_update(app: AppHandle) {
    updates::check(&app);
}

#[tauri::command(async)]
fn quit_app(app: AppHandle) {
    quit(&app);
}

/// Text to paste in a bug report. It has no character name.
#[tauri::command]
fn diagnostics(app: AppHandle, engine: State<Engine>, status: State<Status>) -> String {
    let now = engine.snapshot();
    let path = |path: &Option<std::path::PathBuf>| {
        let home = std::env::var("USERPROFILE").unwrap_or_default();
        let text = path.as_ref().map_or("not found".into(), |path| path.display().to_string());
        if home.is_empty() { text } else { text.replace(&home, "%USERPROFILE%") }
    };
    [
        format!("Holocom {VERSION} on {} {}", std::env::consts::OS, std::env::consts::ARCH),
        format!("SWTOR: {} ({})", path(&now.game_path), if now.game_running { "running" } else { "closed" }),
        format!("Logs: {}", path(&now.log_dir)),
        format!("Current log: {}, {} lines", path(&now.file), now.state.lines_read),
        format!("Log error: {}", now.error.as_deref().unwrap_or("none")),
        format!("Discord: {} ({})", if now.discord_running { "running" } else { "closed" }, now.discord.detail),
        format!("Launcher password: {}", if login::has_password(engine.dir()) { "saved" } else { "none" }),
        format!("OBS server: {}", text(&status.server_error).unwrap_or_else(|| "ok".into())),
        format!("Shortcut: {}", text(&status.shortcut_error).unwrap_or_else(|| "ok".into())),
        format!("Update: {}", updates::view(&app).state),
        journal::tail(engine.dir(), 25),
    ]
    .join("\n")
}

fn tray(app: &AppHandle) -> tauri::Result<()> {
    let item = |id: &str, text: &str| MenuItem::<Wry>::with_id(app, id, text, true, None::<&str>);
    let items = vec![item("open", "Open Holocom")?, item("play", "Play SWTOR")?, item("say", "Write a stream reply")?, item("quit", "Quit")?];
    let menu = Menu::with_items(app, &[&items[0], &items[1], &items[2], &items[3]])?;
    app.manage(TrayItems(items));
    let mut builder = TrayIconBuilder::with_id("holocom").tooltip("Holocom").menu(&menu).show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show(app, "main"),
            "play" => {
                if start_game(app).is_err() {
                    show(app, "main");
                }
            }
            "say" => show(app, "say"),
            "quit" => {
                let app = app.clone();
                thread::spawn(move || quit(&app));
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show(tray.app_handle(), "main");
            }
        })
        .build(app)?;
    Ok(())
}

/// Starts the game as soon as the first search has found it.
fn play_when_found(app: AppHandle) {
    thread::spawn(move || {
        for _ in 0..40 {
            if app.state::<Engine>().game_path().is_some() {
                break;
            }
            thread::sleep(Duration::from_millis(250));
        }
        if start_game(&app).is_err() {
            show(&app, "main");
        }
    });
}

fn wants_to_play(args: &[String]) -> bool {
    args.iter().any(|arg| arg == "--play")
}

/// Another Holocom may still be closing, or an older version may use the address.
fn serve(app: AppHandle) {
    let engine = app.state::<Engine>().inner().clone();
    let Err(error) = server::start(&engine, PORT) else { return };
    journal::write(engine.dir(), &format!("OBS server: {error}"));
    if let Ok(mut current) = app.state::<Status>().server_error.lock() {
        *current = Some(error.to_string());
    }
    thread::spawn(move || {
        while server::start(&engine, PORT).is_err() {
            thread::sleep(Duration::from_secs(5));
        }
        journal::write(engine.dir(), "OBS server: ok");
        if let Ok(mut current) = app.state::<Status>().server_error.lock() {
            *current = None;
        }
    });
}

fn main() {
    if let Some(code) = sign_in::helper() {
        std::process::exit(code);
    }
    let play = wants_to_play(&std::env::args().collect::<Vec<_>>());
    if handover::run(play) {
        return;
    }
    std::panic::set_hook(Box::new(|info| journal::write(&data_dir(), &format!("Crash: {info}"))));

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _| {
            if wants_to_play(&args) {
                play_when_found(app.clone());
            } else {
                show(app, "main");
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _, event| {
                    if event.state() == ShortcutState::Pressed {
                        show(app, "say");
                    }
                })
                .build(),
        )
        .manage(Engine::new(data_dir()))
        .manage(Status::default())
        .manage(updates::Updates::default())
        .invoke_handler(tauri::generate_handler![
            snapshot, status, get_config, set_config, fights, clear_fights, icon, launch, pick_folder, say, close_say, mini, open_project, check_update, quit_app, tray_texts, has_password, save_password, forget_password,
            diagnostics
        ])
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                let _ = window.hide();
            }
            WindowEvent::Focused(false) if window.label() == "say" => {
                let _ = window.hide();
            }
            _ => {}
        })
        .setup(move |app| {
            let handle = app.handle().clone();
            let engine = app.state::<Engine>().inner().clone();
            journal::write(engine.dir(), &format!("Holocom {VERSION} started"));
            serve(handle.clone());
            windows::get(&handle, "main")?;
            let _ = set_shortcut(&handle, &engine.config().say_shortcut);
            tray(&handle)?;
            let events = handle.clone();
            engine.start(move |signal| match signal {
                Signal::Updated => {
                    let _ = events.emit("state", events.state::<Engine>().snapshot());
                }
                Signal::GameClosed => {
                    if events.state::<Engine>().config().close_with_game {
                        quit(&events);
                    }
                }
            });
            updates::start(&handle);
            if play {
                play_when_found(handle.clone());
            }
            // Ready before the first use, without slowing down the main window.
            tauri::async_runtime::spawn_blocking(move || {
                thread::sleep(Duration::from_secs(3));
                for label in ["say", "mini"] {
                    let _ = windows::get(&handle, label);
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!());
    match app {
        Ok(app) => app.run(|_, _| {}),
        Err(error) => journal::write(&data_dir(), &format!("Holocom could not start: {error}")),
    }
}
