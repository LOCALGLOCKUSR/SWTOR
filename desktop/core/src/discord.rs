//! Discord Rich Presence over the local Discord pipe.

use crate::{catalog::CATALOG, presence::Activity};
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    io::{self, Read, Write},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

const APP_ID: &str = "1584669114008604714";
const ICONS: &str = "https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/public/icons";
/// Discord drops activity updates that arrive faster.
const MIN_INTERVAL: Duration = Duration::from_secs(4);
const RETRY: Duration = Duration::from_secs(5);

trait Pipe: Read + Write + Send {}
impl<T: Read + Write + Send> Pipe for T {}

#[cfg(windows)]
fn open(index: u8) -> io::Result<Box<dyn Pipe>> {
    let file = std::fs::OpenOptions::new().read(true).write(true).open(format!(r"\\.\pipe\discord-ipc-{index}"))?;
    Ok(Box::new(file))
}

#[cfg(unix)]
fn open(index: u8) -> io::Result<Box<dyn Pipe>> {
    let dir = std::env::var("XDG_RUNTIME_DIR").unwrap_or_else(|_| "/tmp".into());
    let stream = std::os::unix::net::UnixStream::connect(format!("{dir}/discord-ipc-{index}"))?;
    stream.set_read_timeout(Some(Duration::from_secs(3)))?;
    Ok(Box::new(stream))
}

pub fn frame(opcode: u32, payload: &Value) -> Vec<u8> {
    let body = payload.to_string().into_bytes();
    [&opcode.to_le_bytes()[..], &(body.len() as u32).to_le_bytes()[..], &body].concat()
}

fn read_frame(pipe: &mut dyn Pipe) -> io::Result<(u32, Value)> {
    let mut head = [0; 8];
    pipe.read_exact(&mut head)?;
    let [opcode, length] = [0, 4].map(|at| u32::from_le_bytes([head[at], head[at + 1], head[at + 2], head[at + 3]]));
    if length > 1 << 20 {
        return Err(io::Error::other("Discord sent an invalid answer"));
    }
    let mut body = vec![0; length as usize];
    pipe.read_exact(&mut body)?;
    Ok((opcode, serde_json::from_slice(&body).unwrap_or(Value::Null)))
}

#[derive(Default)]
pub struct Discord {
    pipe: Option<Box<dyn Pipe>>,
    last: Option<Value>,
    sent: Option<Instant>,
    failed: Option<Instant>,
    uploaded: HashSet<String>,
}

impl Discord {
    /// Names of the images uploaded to the Discord application. Others use the hosted Holocom emblems.
    pub fn uploaded_images() -> HashSet<String> {
        let url = format!("https://discord.com/api/v10/oauth2/applications/{APP_ID}/assets?nocache=true");
        let names = || -> Option<HashSet<String>> {
            let list: Vec<Value> = ureq::get(&url).call().ok()?.body_mut().read_json().ok()?;
            Some(list.iter().filter_map(|item| item["name"].as_str()).map(str::to_lowercase).collect())
        };
        names().unwrap_or_default()
    }

    pub fn use_images(&mut self, uploaded: HashSet<String>) {
        self.uploaded = uploaded;
    }

    fn image(&self, icon: &str) -> String {
        let key = CATALOG.disciplines.iter().find(|item| item.icon == icon).map_or(icon, |item| &item.discord_key);
        if self.uploaded.contains(key) { key.to_owned() } else { format!("{ICONS}/{icon}.png") }
    }

    fn connect(&mut self) -> io::Result<()> {
        if self.pipe.is_some() {
            return Ok(());
        }
        let not_running = || io::Error::new(io::ErrorKind::NotConnected, "Discord is not running");
        if self.failed.is_some_and(|at| at.elapsed() < RETRY) {
            return Err(not_running());
        }
        self.failed = Some(Instant::now());
        let mut pipe = (0..10).find_map(|index| open(index).ok()).ok_or_else(not_running)?;
        pipe.write_all(&frame(0, &json!({ "v": 1, "client_id": APP_ID })))?;
        let (opcode, _) = read_frame(&mut *pipe)?;
        if opcode != 1 {
            return Err(io::Error::other("Discord refused the connection"));
        }
        self.pipe = Some(pipe);
        self.last = None;
        self.failed = None;
        Ok(())
    }

    fn send(&mut self, activity: Value) -> io::Result<()> {
        let nonce = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis().to_string();
        let payload = json!({ "cmd": "SET_ACTIVITY", "nonce": nonce, "args": { "pid": std::process::id(), "activity": activity } });
        let result = (|| {
            let pipe = self.pipe.as_mut().ok_or(io::ErrorKind::NotConnected)?;
            pipe.write_all(&frame(1, &payload))?;
            // Discord answers each command. Reading it keeps the pipe from filling up.
            let (opcode, answer) = read_frame(&mut **pipe)?;
            match (opcode, answer["evt"].as_str()) {
                (2, _) => Err(io::Error::other("Discord closed the connection")),
                (_, Some("ERROR")) => Err(io::Error::other(answer["data"]["message"].as_str().unwrap_or("Discord refused the card").to_owned())),
                _ => Ok(()),
            }
        })();
        if result.is_err() {
            self.pipe = None;
            self.failed = Some(Instant::now());
        }
        result
    }

    pub fn show(&mut self, activity: &Activity, started: u64) -> io::Result<()> {
        self.connect()?;
        let value = json!({
            "details": activity.details,
            "state": activity.state,
            "timestamps": { "start": started },
            "assets": {
                "large_image": self.image(&activity.large_icon),
                "large_text": activity.large_text,
                "small_image": self.image(&activity.small_icon),
                "small_text": activity.small_text,
            },
            "buttons": [{ "label": "Holocom on GitHub", "url": "https://github.com/LOCALGLOCKUSR/SWTOR" }],
        });
        if self.last.as_ref() == Some(&value) || self.sent.is_some_and(|at| at.elapsed() < MIN_INTERVAL) {
            return Ok(());
        }
        self.send(value.clone())?;
        self.sent = Some(Instant::now());
        self.last = Some(value);
        Ok(())
    }

    /// Removes the card. Does nothing when no card is shown.
    pub fn clear(&mut self) {
        if self.pipe.is_some() && self.last.take().is_some() {
            let _ = self.send(Value::Null);
        }
    }
}
