//! Signed updates: downloaded in the background, installed when Holocom closes.

use holocom_core::{config::data_dir, journal};
use serde::Serialize;
use std::{sync::Mutex, thread, time::Duration};
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

const ENDPOINT: &str = "https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/latest.json";
/// Public key given at build time. Without it, a build never updates itself.
const PUBLIC_KEY: Option<&str> = option_env!("HOLOCOM_UPDATE_KEY");
const EVERY: Duration = Duration::from_secs(6 * 3600);

#[derive(Default)]
enum Step {
    #[default]
    Idle,
    Checking,
    UpToDate,
    Downloading(String, u8),
    Ready(Box<Update>, Vec<u8>),
    Failed(String),
}

#[derive(Default)]
pub struct Updates(Mutex<Step>);

#[derive(Serialize)]
pub struct View {
    pub state: &'static str,
    pub version: Option<String>,
    pub percent: u8,
    pub error: Option<String>,
}

fn set(app: &AppHandle, step: Step) {
    if let Ok(mut current) = app.state::<Updates>().0.lock() {
        *current = step;
    }
}

pub fn view(app: &AppHandle) -> View {
    let view = |state, version: Option<&String>, percent, error: Option<&String>| View { state, version: version.cloned(), percent, error: error.cloned() };
    if PUBLIC_KEY.is_none_or(str::is_empty) {
        return view("disabled", None, 0, None);
    }
    let updates = app.state::<Updates>();
    let Ok(step) = updates.0.lock() else { return view("idle", None, 0, None) };
    match &*step {
        Step::Idle => view("idle", None, 0, None),
        Step::Checking => view("checking", None, 0, None),
        Step::UpToDate => view("upToDate", None, 100, None),
        Step::Downloading(version, percent) => view("downloading", Some(version), *percent, None),
        Step::Ready(update, _) => view("ready", Some(&update.version), 100, None),
        Step::Failed(error) => view("failed", None, 0, Some(error)),
    }
}

async fn run(app: &AppHandle, key: &str) -> tauri_plugin_updater::Result<Step> {
    let endpoint = ENDPOINT.parse().map_err(|_| tauri_plugin_updater::Error::EmptyEndpoints)?;
    let updater = app.updater_builder().pubkey(key).endpoints(vec![endpoint])?.build()?;
    let Some(update) = updater.check().await? else { return Ok(Step::UpToDate) };
    let mut received = 0;
    let version = update.version.clone();
    let progress = |size: usize, total: Option<u64>| {
        received += size as u64;
        let percent = total.filter(|total| *total > 0).map_or(0, |total| (received * 100 / total).min(100) as u8);
        set(app, Step::Downloading(version.clone(), percent));
    };
    // The signature is checked before the bytes are returned.
    let bytes = update.download(progress, || {}).await?;
    Ok(Step::Ready(Box::new(update), bytes))
}

pub fn check(app: &AppHandle) {
    let Some(key) = PUBLIC_KEY.filter(|key| !key.is_empty()) else { return };
    {
        let updates = app.state::<Updates>();
        let Ok(mut step) = updates.0.lock() else { return };
        if matches!(*step, Step::Checking | Step::Downloading(..) | Step::Ready(..)) {
            return;
        }
        *step = Step::Checking;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let step = run(&app, key).await.unwrap_or_else(|error| {
            journal::write(&data_dir(), &format!("Update check: {error}"));
            Step::Failed(error.to_string())
        });
        set(&app, step);
    });
}

pub fn start(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || loop {
        check(&app);
        thread::sleep(EVERY);
    });
}

/// Runs the downloaded installer. On Windows this also closes Holocom.
pub fn install(app: &AppHandle) {
    let step = app.state::<Updates>().0.lock().map(|mut step| std::mem::take(&mut *step)).unwrap_or_default();
    if let Step::Ready(update, bytes) = step {
        journal::write(&data_dir(), &format!("Installing Holocom {}", update.version));
        // The player asked to close Holocom: the installer must not open it again.
        if let Err(error) = update.restart_after_install(false).install(bytes) {
            journal::write(&data_dir(), &format!("The update was not installed: {error}"));
        }
    }
}
