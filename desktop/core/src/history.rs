//! The last fights, kept on this PC only.

use crate::{catalog::Role, config::write_atomic, session::{EndedFight, Fight}};
use serde::{Deserialize, Serialize};
use std::{fs, io, path::{Path, PathBuf}, time::{SystemTime, UNIX_EPOCH}};

pub const MAX_FIGHTS: usize = 500;
pub const MIN_SECONDS: f64 = 5.0;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    /// End of the fight, in milliseconds since 1970.
    pub ended: u64,
    pub seconds: f64,
    pub character: Option<String>,
    pub style: Option<String>,
    pub discipline: Option<String>,
    pub role: Option<Role>,
    pub area: Option<String>,
    #[serde(flatten)]
    pub fight: Fight,
}

pub struct History {
    file: PathBuf,
    /// Newest first.
    pub fights: Vec<Entry>,
}

impl History {
    pub fn load(dir: &Path) -> Self {
        let file = dir.join("fights.json");
        let fights = fs::read_to_string(&file).ok().and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default();
        Self { file, fights }
    }

    /// Ignores very short fights and fights where nothing happened. Returns whether it was kept.
    pub fn add(&mut self, ended: EndedFight) -> io::Result<bool> {
        let fight = &ended.fight;
        if ended.seconds < MIN_SECONDS || fight.damage + fight.healing + fight.taken == 0 {
            return Ok(false);
        }
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64;
        let EndedFight { seconds, fight, character, style, discipline, role, area } = ended;
        self.fights.insert(0, Entry { ended: now, seconds, character, style, discipline, role, area, fight });
        self.fights.truncate(MAX_FIGHTS);
        self.save()?;
        Ok(true)
    }

    pub fn clear(&mut self) -> io::Result<()> {
        self.fights.clear();
        self.save()
    }

    fn save(&self) -> io::Result<()> {
        write_atomic(&self.file, &serde_json::to_vec(&self.fights)?)
    }
}
