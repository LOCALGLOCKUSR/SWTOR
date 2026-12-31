//! Finds SWTOR and its combat logs, and starts the game.

use std::{
    env, fs, io,
    path::{Path, PathBuf},
    time::SystemTime,
};
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System, UpdateKind};

const FOLDERS: [&str; 2] = ["Star Wars - The Old Republic", "Star Wars-The Old Republic"];
const STEAM_URL: &str = "steam://rungameid/1286830";

/// Accepts swtor.exe, launcher.exe or any folder of the install, and returns swtor.exe.
pub fn resolve(input: &str) -> Option<PathBuf> {
    let value = input.trim().trim_matches('"');
    if value.is_empty() {
        return None;
    }
    let path = PathBuf::from(value);
    let is_exe = path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("exe"));
    if is_exe && path.file_name().is_some_and(|name| name.eq_ignore_ascii_case("swtor.exe")) {
        return path.is_file().then_some(path);
    }
    let folder = if is_exe { path.parent()?.to_owned() } else { path };
    [folder.join("swtor").join("retailclient"), folder.join("retailclient"), folder]
        .into_iter()
        .map(|dir| dir.join("swtor.exe"))
        .find(|file| file.is_file())
}

/// Folder that holds launcher.exe and Assets.
pub fn install_root(swtor: &Path) -> Option<&Path> {
    swtor.parent()?.parent()?.parent()
}

pub fn steam_libraries(vdf: &str) -> Vec<PathBuf> {
    vdf.lines()
        .filter_map(|line| line.trim().strip_prefix("\"path\""))
        .map(|value| PathBuf::from(value.trim().trim_matches('"').replace(r"\\", r"\")))
        .collect()
}

#[cfg(windows)]
mod registry {
    use std::path::PathBuf;
    use winreg::{enums::*, RegKey, HKEY};

    pub fn text(root: HKEY, key: &str, name: &str) -> Option<String> {
        RegKey::predef(root).open_subkey(key).ok()?.get_value(name).ok()
    }

    pub fn steam() -> Vec<PathBuf> {
        [
            text(HKEY_CURRENT_USER, r"Software\Valve\Steam", "SteamPath"),
            text(HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Valve\Steam", "InstallPath"),
        ]
        .into_iter()
        .flatten()
        .map(PathBuf::from)
        .collect()
    }

    /// Install folders of the programs that Windows lists as SWTOR.
    pub fn installed() -> Vec<PathBuf> {
        const UNINSTALL: &str = r"Microsoft\Windows\CurrentVersion\Uninstall";
        let keys = [
            (HKEY_LOCAL_MACHINE, format!(r"SOFTWARE\WOW6432Node\{UNINSTALL}")),
            (HKEY_LOCAL_MACHINE, format!(r"SOFTWARE\{UNINSTALL}")),
            (HKEY_CURRENT_USER, format!(r"SOFTWARE\{UNINSTALL}")),
        ];
        let mut found = Vec::new();
        for (root, path) in keys {
            let Ok(list) = RegKey::predef(root).open_subkey(&path) else { continue };
            for name in list.enum_keys().flatten() {
                let Ok(program) = list.open_subkey(&name) else { continue };
                let title: String = program.get_value("DisplayName").unwrap_or_default();
                let folder: String = program.get_value("InstallLocation").unwrap_or_default();
                let text = format!("{title} {folder}").to_lowercase();
                if !folder.is_empty() && (text.contains("old republic") || text.contains("swtor")) {
                    found.push(PathBuf::from(folder.trim_matches('"')));
                }
            }
        }
        found
    }

    pub fn documents() -> Option<PathBuf> {
        let value = text(HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders", "Personal")?;
        let home = std::env::var("USERPROFILE").unwrap_or_default();
        let one_drive = std::env::var("OneDrive").unwrap_or_default();
        Some(PathBuf::from(value.replace("%USERPROFILE%", &home).replace("%OneDrive%", &one_drive)))
    }
}

#[cfg(not(windows))]
mod registry {
    use std::path::PathBuf;
    pub fn steam() -> Vec<PathBuf> {
        Vec::new()
    }
    pub fn installed() -> Vec<PathBuf> {
        Vec::new()
    }
    pub fn documents() -> Option<PathBuf> {
        None
    }
}

fn candidates() -> Vec<PathBuf> {
    let mut libraries = Vec::new();
    for root in registry::steam() {
        if let Ok(vdf) = fs::read_to_string(root.join("steamapps").join("libraryfolders.vdf")) {
            libraries.extend(steam_libraries(&vdf));
        }
        libraries.push(root);
    }
    let mut parents = Vec::new();
    if cfg!(windows) {
        for letter in 'C'..='Z' {
            let drive = PathBuf::from(format!(r"{letter}:\"));
            if !drive.is_dir() {
                continue;
            }
            for dir in [r"Program Files (x86)\Steam", r"Program Files\Steam", "SteamLibrary", "Steam", r"Games\Steam", r"Games\SteamLibrary"] {
                libraries.push(drive.join(dir));
            }
            for dir in [r"Program Files (x86)\Electronic Arts\BioWare", r"Program Files\Electronic Arts\BioWare", "Games", ""] {
                parents.push(drive.join(dir));
            }
        }
    }
    parents.splice(0..0, libraries.into_iter().map(|library| library.join("steamapps").join("common")));
    let named = parents.iter().flat_map(|parent| FOLDERS.map(|name| parent.join(name)));
    registry::installed().into_iter().chain(named).collect()
}

pub fn find() -> Option<PathBuf> {
    candidates().iter().find_map(|folder| resolve(&folder.to_string_lossy()))
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Running {
    pub game: bool,
    pub game_path: Option<PathBuf>,
    pub discord: bool,
}

/// Empty when Windows does not allow listing processes: the game is then reported as closed.
pub struct Processes(Option<System>);

impl Default for Processes {
    fn default() -> Self {
        Self(System::new_with_specifics(RefreshKind::nothing()).ok())
    }
}

impl Processes {
    pub fn check(&mut self) -> Running {
        let kind = ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet);
        let mut running = Running::default();
        let Some(system) = &mut self.0 else { return running };
        system.refresh_processes_specifics(ProcessesToUpdate::All, true, kind);
        for process in system.processes().values() {
            match process.name().to_string_lossy().to_lowercase().as_str() {
                "swtor.exe" => {
                    running.game = true;
                    running.game_path = process.exe().map(Path::to_owned).or(running.game_path);
                }
                "discord.exe" | "discordptb.exe" | "discordcanary.exe" => running.discord = true,
                _ => {}
            }
        }
        running
    }
}

pub fn log_dirs() -> Vec<PathBuf> {
    let home = PathBuf::from(env::var_os("USERPROFILE").or_else(|| env::var_os("HOME")).unwrap_or_default());
    let mut documents: Vec<PathBuf> = registry::documents().into_iter().collect();
    documents.push(home.join("Documents"));
    for root in ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"].iter().filter_map(env::var_os).map(PathBuf::from).chain([home.join("OneDrive")]) {
        documents.push(root.join("Documents"));
        documents.push(root.join("Dokumente"));
    }
    documents.into_iter().map(|dir| dir.join("Star Wars - The Old Republic").join("CombatLogs")).collect()
}

/// SWTOR names logs combat_YYYY-MM-DD_HH_MM_SS_ffffff.txt, so the last name is the newest file.
pub fn newest_log(dir: &Path) -> io::Result<Option<PathBuf>> {
    let newest = fs::read_dir(dir)?
        .flatten()
        .filter_map(|entry| entry.file_name().into_string().ok())
        .filter(|name| {
            let name = name.to_lowercase();
            name.starts_with("combat_") && name.ends_with(".txt")
        })
        .max();
    Ok(newest.map(|name| dir.join(name)))
}

/// The folder with the most recent log, or the first folder that exists.
pub fn find_log_dir() -> Option<PathBuf> {
    let dirs: Vec<PathBuf> = log_dirs().into_iter().filter(|dir| dir.is_dir()).collect();
    let time = |dir: &PathBuf| -> Option<SystemTime> { fs::metadata(newest_log(dir).ok()??).ok()?.modified().ok() };
    // On a tie the first folder wins: it is the one Windows declares.
    dirs.iter().rev().filter_map(|dir| Some((time(dir)?, dir))).max_by_key(|(time, _)| *time).map(|(_, dir)| dir.clone()).or_else(|| dirs.first().cloned())
}

pub fn is_steam(swtor: &Path) -> bool {
    swtor.to_string_lossy().replace('/', r"\").to_lowercase().contains(r"\steamapps\common\")
}

/// SWTOR needs its launcher to sign in: Steam starts its own, other installs have launcher.exe.
pub fn launch_targets(swtor: &Path) -> Vec<String> {
    let path = swtor.to_string_lossy().replace('/', r"\");
    let root = path.rsplitn(4, '\\').nth(3).unwrap_or_default();
    let launcher = format!(r"{root}\launcher.exe");
    if is_steam(swtor) { vec![STEAM_URL.into(), launcher] } else { vec![launcher, path] }
}
