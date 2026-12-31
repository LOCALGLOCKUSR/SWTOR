//! The three windows. Only the main one exists at startup, the others are created just after.

use tauri::{utils::config::Color, AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const NIGHT: Color = Color(10, 27, 44, 255);

/// Creates a window, or returns the one that exists.
/// On Windows this must not run in an event handler or a plain command: it would block the app.
pub fn get(app: &AppHandle, label: &str) -> tauri::Result<WebviewWindow> {
    if let Some(window) = app.get_webview_window(label) {
        return Ok(window);
    }
    let page = if label == "main" { "index.html".to_owned() } else { format!("index.html#{label}") };
    let window = WebviewWindowBuilder::new(app, label, WebviewUrl::App(page.into())).background_color(NIGHT);
    let window = match label {
        "mini" => window.title("Holocom mini").inner_size(330.0, 60.0),
        "say" => window.title("Holocom reply").inner_size(620.0, 84.0),
        _ => window.title("Holocom").inner_size(1080.0, 720.0).min_inner_size(820.0, 560.0),
    };
    let window = if label == "main" {
        window
    } else {
        window.decorations(false).resizable(false).always_on_top(true).skip_taskbar(true).visible(false)
    };
    window.center().build()
}

pub fn show(app: &AppHandle, label: &'static str) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Ok(window) = get(&app, label) {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
            if label == "say" {
                let _ = app.emit_to("say", "say-open", ());
            }
        }
    });
}

pub fn hide(app: &AppHandle, label: &str) {
    if let Some(window) = app.get_webview_window(label) {
        let _ = window.hide();
    }
}
