//! The loop that follows the game, the combat log and Discord.

use crate::{
    config::Config,
    discord::Discord,
    game::{self, Processes, Running},
    history::{Entry, History},
    icons::Icons,
    journal,
    presence::{self, Activity},
    say::Bubble,
    session::Session,
    VERSION,
};
use serde::Serialize;
use std::{
    fs::File,
    io::{self, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

/// Follows one combat log and reads only what was added.
#[derive(Default)]
pub struct LogReader {
    pub file: Option<PathBuf>,
    offset: u64,
    pending: Vec<u8>,
    pub session: Session,
}

impl LogReader {
    /// Reads the new lines of `file` and gives each finished fight to `ended`.
    pub fn follow(&mut self, file: &Path, mut ended: impl FnMut(crate::session::EndedFight)) -> io::Result<()> {
        let mut log = File::open(file)?;
        let size = log.metadata()?.len();
        if self.file.as_deref() != Some(file) || size < self.offset {
            *self = Self { file: Some(file.to_owned()), ..Self::default() };
        }
        if size == self.offset {
            return Ok(());
        }
        log.seek(SeekFrom::Start(self.offset))?;
        self.offset += log.take(size - self.offset).read_to_end(&mut self.pending)? as u64;
        let Some(end) = self.pending.iter().rposition(|byte| *byte == b'\n') else { return Ok(()) };
        let rest = self.pending.split_off(end + 1);
        let block = std::mem::replace(&mut self.pending, rest);
        for line in block.split(|byte| *byte == b'\n') {
            // The game writes Windows-1252. UTF-8 is accepted when the line is valid.
            let text = std::str::from_utf8(line).map_or_else(|_| encoding_rs::WINDOWS_1252.decode(line).0, Into::into);
            if let Some(fight) = self.session.apply(&text) {
                ended(fight);
            }
        }
        Ok(())
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct DiscordStatus {
    pub connected: bool,
    pub detail: String,
}

/// Answer of /api/state. OBS overlays depend on these names.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub mode: &'static str,
    pub state: Session,
    pub file: Option<PathBuf>,
    pub error: Option<String>,
    pub log_dir: Option<PathBuf>,
    pub game_path: Option<PathBuf>,
    pub game_running: bool,
    pub discord_running: bool,
    pub version: &'static str,
    pub discord: DiscordStatus,
    pub activity: Activity,
    pub dps: i64,
    pub hps: i64,
    pub fight_seconds: f64,
    pub style_label: Option<String>,
    pub discipline_label: Option<String>,
}

struct Shared {
    config: Config,
    history: History,
    session: Session,
    file: Option<PathBuf>,
    running: Running,
    error: Option<String>,
    log_dir: Option<PathBuf>,
    game_path: Option<PathBuf>,
    discord: DiscordStatus,
    bubble: Option<Bubble>,
    /// Asks the loop to look for the game and the logs again.
    rescan: bool,
}

#[derive(Clone)]
pub struct Engine {
    dir: PathBuf,
    shared: Arc<Mutex<Shared>>,
    icons: Arc<Mutex<Icons>>,
}

/// What the desktop app must react to.
pub enum Signal {
    Updated,
    /// The game was open and has been closed for a few seconds.
    GameClosed,
}

fn lock<T>(value: &Mutex<T>) -> MutexGuard<'_, T> {
    value.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

const TICK: Duration = Duration::from_millis(500);
const DISCORD_TICK: Duration = Duration::from_secs(1);
const PROCESS_EVERY: Duration = Duration::from_secs(3);
const SCAN_EVERY: Duration = Duration::from_secs(15);
const IMAGES_EVERY: Duration = Duration::from_secs(600);
const CLOSED_AFTER: Duration = Duration::from_secs(8);

impl Engine {
    pub fn new(dir: PathBuf) -> Self {
        let shared = Shared {
            config: Config::load(&dir),
            history: History::load(&dir),
            session: Session::default(),
            file: None,
            running: Running::default(),
            error: None,
            log_dir: None,
            game_path: None,
            discord: DiscordStatus { connected: false, detail: "Waiting for SWTOR".into() },
            bubble: None,
            rescan: true,
        };
        Self { icons: Arc::new(Mutex::new(Icons::new(&dir))), dir, shared: Arc::new(Mutex::new(shared)) }
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }
    pub fn config(&self) -> Config {
        lock(&self.shared).config.clone()
    }
    pub fn fights(&self) -> Vec<Entry> {
        lock(&self.shared).history.fights.clone()
    }
    pub fn clear_fights(&self) -> io::Result<()> {
        lock(&self.shared).history.clear()
    }

    /// Checks the paths, saves, and applies the new settings at once.
    pub fn set_config(&self, mut config: Config) -> Result<Config, String> {
        if let Some(path) = config.game_path.take().filter(|path| !path.trim().is_empty()) {
            let found = game::resolve(&path).ok_or("gameNotFound")?;
            config.game_path = Some(found.to_string_lossy().into_owned());
        }
        config.log_dir = config.log_dir.take().map(|dir| dir.trim().to_owned()).filter(|dir| !dir.is_empty());
        if config.log_dir.as_ref().is_some_and(|dir| !Path::new(dir).is_dir()) {
            return Err("logsNotFound".into());
        }
        config.save(&self.dir).map_err(|error| error.to_string())?;
        let mut shared = lock(&self.shared);
        shared.config = config.clone();
        shared.rescan = true;
        Ok(config)
    }

    pub fn game_path(&self) -> Option<PathBuf> {
        lock(&self.shared).game_path.clone()
    }

    pub fn icon(&self, name: &str) -> Option<Vec<u8>> {
        let path = self.game_path();
        lock(&self.icons).png(name, path.as_deref())
    }

    pub fn say(&self, text: &str) -> bool {
        let Some(bubble) = Bubble::parse(text) else { return false };
        lock(&self.shared).bubble = Some(bubble);
        true
    }
    pub fn bubble(&self) -> Option<crate::say::BubbleView> {
        lock(&self.shared).bubble.as_ref()?.view()
    }

    pub fn snapshot(&self) -> Snapshot {
        let shared = lock(&self.shared);
        let session = &shared.session;
        Snapshot {
            mode: "live",
            file: shared.file.clone(),
            error: shared.error.clone(),
            log_dir: shared.log_dir.clone(),
            game_path: shared.game_path.clone(),
            game_running: shared.running.game,
            discord_running: shared.running.discord,
            version: VERSION,
            discord: shared.discord.clone(),
            activity: presence::activity(session),
            dps: session.dps(),
            hps: session.hps(),
            fight_seconds: session.fight_seconds(),
            style_label: presence::style_label(session),
            discipline_label: presence::discipline_label(session),
            state: session.clone(),
        }
    }

    /// Starts the log loop and the Discord loop, each on its own thread.
    pub fn start(&self, mut signal: impl FnMut(Signal) + Send + 'static) {
        let engine = self.clone();
        thread::spawn(move || {
            let mut follow = Follow::default();
            loop {
                let begin = Instant::now();
                if engine.tick(&mut follow) {
                    signal(Signal::GameClosed);
                }
                signal(Signal::Updated);
                thread::sleep(TICK.saturating_sub(begin.elapsed()));
            }
        });
        // Discord answers through a pipe and can hang: it must never hold back the log or OBS.
        let engine = self.clone();
        thread::spawn(move || {
            let mut card = Card::default();
            loop {
                engine.show_card(&mut card);
                thread::sleep(DISCORD_TICK);
            }
        });
    }

    fn show_card(&self, card: &mut Card) {
        let (enabled, visible, activity) = {
            let shared = lock(&self.shared);
            let visible = shared.running.game && shared.session.character_name.is_some();
            (shared.config.discord, visible, presence::activity(&shared.session))
        };
        let status = if !enabled || !visible {
            card.discord.clear();
            card.started = None;
            DiscordStatus { connected: false, detail: if enabled { "waiting" } else { "off" }.into() }
        } else {
            if card.images_at.is_none_or(|at| at.elapsed() >= IMAGES_EVERY) {
                card.images_at = Some(Instant::now());
                card.discord.use_images(Discord::uploaded_images());
            }
            let started = *card.started.get_or_insert_with(|| SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs());
            match card.discord.show(&activity, started) {
                Ok(()) => DiscordStatus { connected: true, detail: "sent".into() },
                Err(failure) => DiscordStatus { connected: false, detail: failure.to_string() },
            }
        };
        let mut shared = lock(&self.shared);
        let news = !status.connected && !matches!(status.detail.as_str(), "waiting" | "off") && status.detail != shared.discord.detail;
        shared.discord = status.clone();
        drop(shared);
        if news {
            journal::write(&self.dir, &format!("Discord: {}", status.detail));
        }
    }

    /// One step. Slow work is done without holding the lock, so the window and OBS never wait.
    /// Returns true once each time the game closes.
    fn tick(&self, follow: &mut Follow) -> bool {
        let due = |last: Option<Instant>, every: Duration| last.is_none_or(|at| at.elapsed() >= every);
        let (config, rescan) = {
            let mut shared = lock(&self.shared);
            (shared.config.clone(), std::mem::take(&mut shared.rescan))
        };

        if due(follow.processes_at, PROCESS_EVERY) {
            follow.running = follow.processes.check();
            follow.processes_at = Some(Instant::now());
        }
        let running = follow.running.clone();
        if rescan || due(follow.scanned_at, SCAN_EVERY) {
            let chosen = config.game_path.as_deref().and_then(game::resolve);
            let known = follow.game_path.take().filter(|path| !rescan && path.is_file());
            follow.game_path = chosen.or(known).or_else(game::find);
            follow.log_dir = config.log_dir.clone().map(PathBuf::from).filter(|dir| dir.is_dir()).or_else(game::find_log_dir);
            follow.scanned_at = Some(Instant::now());
        }
        if follow.game_path.is_none() {
            // Found only because the game is open: keep it for the next launch.
            if let Some(path) = running.game_path.as_ref().filter(|path| path.is_file()) {
                follow.game_path = Some(path.clone());
                let mut shared = lock(&self.shared);
                shared.config.game_path = Some(path.to_string_lossy().into_owned());
                let _ = shared.config.save(&self.dir);
            }
        }

        let mut error = None;
        let log = match &follow.log_dir {
            None => {
                error = Some("noLogFolder".to_owned());
                None
            }
            Some(dir) => match game::newest_log(dir) {
                Ok(Some(log)) => Some(log),
                Ok(None) => {
                    error = Some("noLog".to_owned());
                    None
                }
                Err(failure) => {
                    error = Some(failure.to_string());
                    None
                }
            },
        };

        // Without the game, an old log says nothing about the current session.
        let mut fights = Vec::new();
        if let Some(log) = log.filter(|_| running.game || !cfg!(windows)) {
            // A log opened for the first time holds fights that may already be in the history.
            let replay = follow.reader.file.as_deref() != Some(log.as_path());
            if let Err(failure) = follow.reader.follow(&log, |fight| fights.push(fight)) {
                error = Some(failure.to_string());
            }
            if replay {
                fights.clear();
            }
        }

        let mut news = Vec::new();
        {
            let mut shared = lock(&self.shared);
            for fight in fights {
                if let Err(failure) = shared.history.add(fight) {
                    news.push(format!("History: {failure}"));
                }
            }
            if follow.game_path != shared.game_path {
                news.push(format!("SWTOR: {}", if follow.game_path.is_some() { "found" } else { "not found" }));
            }
            if error != shared.error {
                news.push(format!("Combat log: {}", error.as_deref().unwrap_or("ok")));
            }
            shared.session = follow.reader.session.clone();
            shared.file = follow.reader.file.clone();
            shared.running = running.clone();
            shared.game_path = follow.game_path.clone();
            shared.log_dir = follow.log_dir.clone();
            shared.error = error;
        }
        for line in news {
            journal::write(&self.dir, &line);
        }

        if running.game {
            follow.saw_game = true;
            follow.missing = None;
        } else if follow.saw_game && follow.missing.get_or_insert_with(Instant::now).elapsed() >= CLOSED_AFTER {
            follow.saw_game = false;
            follow.missing = None;
            return true;
        }
        false
    }
}

#[derive(Default)]
struct Follow {
    processes: Processes,
    processes_at: Option<Instant>,
    running: Running,
    scanned_at: Option<Instant>,
    game_path: Option<PathBuf>,
    log_dir: Option<PathBuf>,
    reader: LogReader,
    saw_game: bool,
    missing: Option<Instant>,
}

#[derive(Default)]
struct Card {
    discord: Discord,
    images_at: Option<Instant>,
    started: Option<u64>,
}
