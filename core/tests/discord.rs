//! Talks to a fake Discord over the same protocol as the real one.
#![cfg(unix)]

use holocom_core::{
    discord::{frame, Discord},
    presence,
    session::Session,
};
use serde_json::{json, Value};
use std::{
    io::{Read, Write},
    os::unix::net::{UnixListener, UnixStream},
    sync::mpsc,
    thread,
};

fn read(stream: &mut UnixStream) -> Option<(u32, Value)> {
    let mut head = [0; 8];
    stream.read_exact(&mut head).ok()?;
    let mut body = vec![0; u32::from_le_bytes(head[4..].try_into().unwrap()) as usize];
    stream.read_exact(&mut body).ok()?;
    Some((u32::from_le_bytes(head[..4].try_into().unwrap()), serde_json::from_slice(&body).unwrap()))
}

#[test]
fn the_card_is_shown_once_cleared_and_shown_again_after_discord_restarts() {
    let dir = tempfile::tempdir().unwrap();
    std::env::set_var("XDG_RUNTIME_DIR", dir.path());
    let mut discord = Discord::default();
    let card = presence::activity(&Session { character_name: Some("Kaelen Voss".into()), ..Session::default() });
    assert_eq!(discord.show(&card, 1).unwrap_err().to_string(), "Discord is not running");

    let listener = UnixListener::bind(dir.path().join("discord-ipc-0")).unwrap();
    let (send, received) = mpsc::channel();
    thread::spawn(move || {
        for (number, stream) in listener.incoming().enumerate() {
            let mut stream = stream.unwrap();
            assert_eq!(read(&mut stream).unwrap().0, 0);
            stream.write_all(&frame(1, &json!({ "evt": "READY" }))).unwrap();
            while let Some((_, message)) = read(&mut stream) {
                let activity = message["args"]["activity"].clone();
                stream.write_all(&frame(1, &json!({ "evt": null }))).unwrap();
                let cleared = activity.is_null();
                send.send((number, activity)).unwrap();
                if cleared {
                    break; // Discord closes.
                }
            }
        }
    });

    let mut discord = Discord::default();
    discord.show(&card, 1).unwrap();
    discord.show(&card, 1).unwrap();
    discord.clear();
    discord.clear();
    let (_, shown) = received.recv().unwrap();
    assert_eq!(shown["details"], "Kaelen Voss");
    assert_eq!(shown["timestamps"]["start"], 1);
    assert!(shown["assets"]["large_image"].as_str().unwrap().ends_with("/public/icons/unknown.png"));
    assert!(received.recv().unwrap().1.is_null(), "the same card is not sent twice");

    thread::sleep(std::time::Duration::from_millis(4100));
    assert!(discord.show(&card, 2).is_err(), "Discord has closed");
    thread::sleep(std::time::Duration::from_millis(5100));
    discord.show(&card, 2).unwrap();
    let (connection, shown) = received.recv().unwrap();
    assert_eq!((connection, shown["timestamps"]["start"].as_i64()), (1, Some(2)));
}
