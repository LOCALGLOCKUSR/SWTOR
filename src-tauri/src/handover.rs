//! Moves an installation of Holocom 0.8 to this version.
//!
//! Holocom 0.8 updates itself by unpacking Holocom-Windows.zip over its folder, then the player opens Holocom.exe.
//! That package holds this program and its installer. The installer does the real work: see installer.nsh.

use holocom_core::{config::data_dir, journal};
use std::{fs, process::Command};

const SETUP: &str = "Holocom-Setup.exe";

/// Returns true when the installer was started: this program must then close at once.
pub fn run(play: bool) -> bool {
    let Some(folder) = std::env::current_exe().ok().and_then(|exe| exe.parent().map(|dir| dir.to_owned())) else { return false };
    let packed = folder.join(SETUP);
    if !packed.is_file() {
        return false;
    }
    let setup = std::env::temp_dir().join("Holocom-handover-setup.exe");
    // The packed installer goes away first, so a failure can never start it again and again.
    let moved = fs::copy(&packed, &setup).and_then(|_| fs::remove_file(&packed));
    let started = moved.and_then(|()| {
        let mut command = Command::new(&setup);
        command.args(["/S", "/R"]).current_dir(std::env::temp_dir());
        if play {
            command.args(["/ARGS", "--play"]);
        }
        command.spawn()
    });
    match started {
        Ok(_) => {
            journal::write(&data_dir(), "Moving from Holocom 0.8");
            true
        }
        Err(error) => {
            journal::write(&data_dir(), &format!("The move from Holocom 0.8 did not start: {error}"));
            false
        }
    }
}
