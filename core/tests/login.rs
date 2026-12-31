//! The saved password, and typing it in a stand-in for the launcher.
#![cfg(windows)]

use holocom_core::login::{self, Failure, SignIn};
use std::{fs, path::PathBuf, process::Command, thread, time::Duration};

const SECRET: &str = "Kael3n!éà#Voss_%&{}[]~ \\\"'";

#[test]
fn the_password_is_encrypted_on_disk_and_can_be_forgotten() {
    let dir = tempfile::tempdir().unwrap();
    assert!(!login::has_password(dir.path()));
    login::save_password(dir.path(), SECRET).unwrap();
    assert!(login::has_password(dir.path()));
    let file = fs::read(dir.path().join("login.dat")).unwrap();
    assert!(!file.windows(5).any(|part| part == b"Kael3"));
    login::forget_password(dir.path()).unwrap();
    login::forget_password(dir.path()).unwrap();
    assert!(!login::has_password(dir.path()));
    for bad in ["", "two\nlines", &"x".repeat(200)] {
        assert!(login::save_password(dir.path(), bad).is_err());
    }
}

/// Opens the stand-in launcher built by scripts/fake-launcher.ps1, and returns what each field received.
fn sign_in(mode: &str, known_layout: bool, submit: bool) -> (Result<(), Failure>, String) {
    let launcher = PathBuf::from(std::env::var_os("HOLOCOM_FAKE_LAUNCHER").expect("HOLOCOM_FAKE_LAUNCHER"));
    let dir = tempfile::tempdir().unwrap();
    login::save_password(dir.path(), SECRET).unwrap();
    let report = dir.path().join("report.txt");
    let mut window = Command::new(&launcher).arg(&report).arg(mode).spawn().unwrap();
    let job = SignIn { data: dir.path().into(), launcher, known_layout, submit, wait: Duration::from_secs(20) };
    let result = job.run();
    thread::sleep(Duration::from_millis(700));
    let _ = window.kill();
    let _ = window.wait();
    (result, fs::read_to_string(report).unwrap_or_default())
}

#[test]
#[ignore = "needs a desktop and scripts/fake-launcher.ps1"]
fn the_password_only_goes_to_a_password_field() {
    assert_eq!(sign_in("login", false, true), (Ok(()), format!("name=\npassword={SECRET}\nenter=1\n")));
    assert_eq!(sign_in("login", false, false), (Ok(()), format!("name=\npassword={SECRET}\nenter=0\n")));
    // Text already there is replaced.
    assert_eq!(sign_in("filled", false, false), (Ok(()), format!("name=\npassword={SECRET}\nenter=0\n")));
    // No password field, with or without a known layout: nothing is typed.
    let nothing = "name=\npassword=\nenter=0\n".to_owned();
    assert_eq!(sign_in("clear", false, true), (Err(Failure::NoField), nothing.clone()));
    assert_eq!(sign_in("clear", true, true), (Err(Failure::NoField), nothing.clone()));
    assert_eq!(sign_in("two", false, true), (Err(Failure::NoField), nothing));
}

#[test]
#[ignore = "needs a desktop and scripts/fake-launcher.ps1"]
fn another_program_with_the_same_name_gets_nothing() {
    let real = PathBuf::from(std::env::var_os("HOLOCOM_FAKE_LAUNCHER").unwrap());
    let dir = tempfile::tempdir().unwrap();
    let copy = dir.path().join("launcher.exe");
    fs::copy(&real, &copy).unwrap();
    login::save_password(dir.path(), SECRET).unwrap();
    let report = dir.path().join("report.txt");
    let mut window = Command::new(&copy).arg(&report).arg("login").spawn().unwrap();
    let job = SignIn { data: dir.path().into(), launcher: real, known_layout: true, submit: true, wait: Duration::from_secs(4) };
    assert_eq!(job.run(), Err(Failure::NoLauncher));
    let _ = window.kill();
    let _ = window.wait();
    assert!(!fs::read_to_string(report).unwrap_or_default().contains("Kael3n"));
}
