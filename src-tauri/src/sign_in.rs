//! Starts SWTOR and fills the password saved by the player.
//!
//! The launcher runs as administrator, and Windows ignores keys sent to it by a normal program. Holocom stays a
//! normal program: it starts itself a second time as administrator, only for this, and only when it is needed.

use crate::open_game;
use holocom_core::{
    config::{data_dir, Config},
    engine::Engine,
    game, journal,
    login::{self, Failure, SignIn},
};
use std::{path::Path, process::Command, thread, time::Duration};
use tauri::{AppHandle, Emitter, Manager};

const FILL: &str = "--fill-password";
const OPEN: &str = "--open-launcher";
/// Time for Steam to update the game and for the player to answer Windows.
const WAIT: Duration = Duration::from_secs(120);

fn job(launcher: &Path, steam: bool) -> SignIn {
    let data = data_dir();
    let submit = Config::load(&data).login_submit;
    SignIn { data, launcher: launcher.to_owned(), known_layout: !steam, submit, wait: WAIT }
}

/// The administrator part: `--fill-password [--open-launcher] <swtor.exe>`. Gives the exit code of the program.
pub fn helper() -> Option<i32> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().map(String::as_str) != Some(FILL) {
        return None;
    }
    let result = (|| {
        let swtor = game::resolve(args.last()?)?;
        let root = game::install_root(&swtor)?;
        let launcher = root.join("launcher.exe");
        if args.iter().any(|arg| arg == OPEN) {
            Command::new(&launcher).current_dir(root).spawn().ok()?;
        }
        Some(job(&launcher, game::is_steam(&swtor)).run())
    })();
    Some(match result {
        Some(Ok(())) => 0,
        Some(Err(failure)) => failure as i32,
        None => Failure::NoLauncher as i32,
    })
}

fn run_helper(swtor: &Path, open: bool) -> std::io::Result<Result<(), Failure>> {
    let program = std::env::current_exe()?;
    let arguments = format!("{FILL} {}\"{}\"", if open { "--open-launcher " } else { "" }, swtor.display());
    let code = login::run_as_admin(&program, &arguments)?;
    Ok(if code == 0 { Ok(()) } else { Err(Failure::from_exit_code(code).unwrap_or(Failure::Unsupported)) })
}

/// Returns false when the game must be started the normal way.
pub fn start(app: &AppHandle, swtor: &Path) -> bool {
    let Some(launcher) = game::install_root(swtor).map(|root| root.join("launcher.exe")).filter(|file| file.is_file()) else { return false };
    let steam = game::is_steam(swtor);
    // Steam must start its own launcher. The other one is opened by the helper, so Windows asks only once.
    if steam && open_game(app, swtor).is_err() {
        return false;
    }
    let (app, swtor) = (app.clone(), swtor.to_owned());
    thread::spawn(move || {
        let result = if steam {
            match job(&launcher, true).run() {
                Err(Failure::NeedsAdmin) => run_helper(&swtor, false),
                other => Ok(other),
            }
        } else {
            run_helper(&swtor, true)
        };
        let failure = match result {
            Ok(Ok(())) => return,
            Ok(Err(failure)) => failure.code(),
            // The player refused, or Windows could not start the helper: the game still opens.
            Err(_) => {
                if !steam {
                    let _ = open_game(&app, &swtor);
                }
                "loginRefused"
            }
        };
        journal::write(app.state::<Engine>().dir(), &format!("Launcher password: {failure}"));
        let _ = app.emit("notice", failure);
    });
    true
}
