//! Settings, in the same config.json as Holocom 0.8.

use serde::{Deserialize, Serialize};
use std::{fs, io, path::{Path, PathBuf}};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Config {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub game_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub log_dir: Option<String>,
    /// "en" or "fr". Empty means the language of Windows.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub language: Option<String>,
    pub say_shortcut: String,
    pub close_with_game: bool,
    pub discord: bool,
    /// Also press Enter after typing the saved password in the launcher.
    pub login_submit: bool,
    /// The first-launch check was finished or skipped.
    pub ready: bool,
    /// Settings written by another version are kept.
    #[serde(flatten)]
    pub other: serde_json::Map<String, serde_json::Value>,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            game_path: None,
            log_dir: None,
            language: None,
            say_shortcut: "Ctrl+Shift+Enter".into(),
            close_with_game: true,
            discord: true,
            login_submit: false,
            ready: false,
            other: Default::default(),
        }
    }
}

/// %LOCALAPPDATA%\Holocom on Windows.
pub fn data_dir() -> PathBuf {
    if let Some(dir) = std::env::var_os("HOLOCOM_DATA_DIR") {
        return dir.into();
    }
    if cfg!(windows) {
        PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("Holocom")
    } else {
        PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join(".config/holocom")
    }
}

/// Writes next to the file first, so a crash never leaves it half written.
pub fn write_atomic(file: &Path, content: &[u8]) -> io::Result<()> {
    if let Some(dir) = file.parent() {
        fs::create_dir_all(dir)?;
    }
    let draft = file.with_extension("tmp");
    fs::write(&draft, content)?;
    fs::rename(draft, file)
}

impl Config {
    pub fn load(dir: &Path) -> Self {
        fs::read_to_string(dir.join("config.json")).ok().and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default()
    }
    pub fn save(&self, dir: &Path) -> io::Result<()> {
        write_atomic(&dir.join("config.json"), &serde_json::to_vec_pretty(self)?)
    }
}
