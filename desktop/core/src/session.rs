//! What is known about the local player, built line by line from the combat log.

use crate::{
    catalog::{Faction, Role, CATALOG},
    parser::{self, event, Entity, Kind},
};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Fight {
    pub started_at: Option<String>,
    pub damage: i64,
    pub healing: i64,
    pub taken: i64,
    pub hits: i64,
    pub crits: i64,
    pub biggest_hit: i64,
}

/// Serialized as is in /api/state: OBS overlays depend on these names.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub character_name: Option<String>,
    pub character_id: Option<String>,
    pub server_code: Option<String>,
    pub server: Option<String>,
    pub area: Option<String>,
    pub area_id: Option<String>,
    pub difficulty: Option<String>,
    pub style: Option<String>,
    pub style_id: Option<String>,
    pub discipline: Option<String>,
    pub discipline_id: Option<String>,
    pub role: Option<Role>,
    pub faction: Option<Faction>,
    pub faction_source: Option<String>,
    pub origin: Option<String>,
    pub companion: Option<String>,
    pub in_combat: bool,
    pub dead: bool,
    pub health: Option<i64>,
    pub max_health: Option<i64>,
    pub target: Option<String>,
    pub last_event_at: Option<String>,
    pub fight: Fight,
    pub session_damage: i64,
    pub session_healing: i64,
    pub deaths: i64,
    pub lines_read: i64,
    pub fight_ended_at: Option<String>,
}

fn owned(value: Option<&str>) -> Option<String> {
    value.map(str::to_owned)
}

impl Session {
    /// Applies one line. Returns the fight that this line ended, if any.
    pub fn apply(&mut self, line: &str) -> Option<EndedFight> {
        let record = parser::split(line)?;
        self.lines_read += 1;
        self.last_event_at = Some(record.time.to_owned());
        let source = parser::entity(record.source);
        let target = parser::entity(record.target);

        if let Some(area) = record.area() {
            let ended = self.end_fight(record.time);
            self.identify(&source);
            if !area.name.is_empty() {
                self.area = Some(area.name.to_owned());
            }
            self.area_id = owned(area.id);
            self.difficulty = owned(area.difficulty);
            if let Some(code) = area.server {
                self.server_code = Some(code.to_owned());
                self.server = Some(CATALOG.server(code));
            }
            self.note_health(&source);
            if let Some(faction) = CATALOG.area_faction(area.name) {
                self.confirm_faction(faction, area.name, None);
            }
            self.fight = Fight::default();
            self.fight_ended_at = None;
            self.target = None;
            return ended;
        }

        if let Some(change) = record.discipline() {
            // Group members change discipline in this log too. Only AreaEntered names the local player.
            if self.character_id.is_some() && source.player_id != self.character_id.as_deref() {
                return None;
            }
            self.identify(&source);
            self.style_id = owned(change.style_id);
            self.discipline_id = owned(change.discipline_id);
            if let Some(known) = change.discipline_id.and_then(|id| CATALOG.discipline(id)) {
                self.style = Some(known.style.clone());
                self.discipline = Some(known.name.clone());
                self.role = Some(known.role);
            } else if change.style_name.is_some() {
                self.style = owned(change.style_name);
            }
            self.note_health(&source);
            return None;
        }

        let from_me = self.is_me(&source);
        let to_me = self.is_me(&target);
        if source.kind == Kind::Companion && source.player_id.is_some() && source.player_id == self.character_id.as_deref() {
            if let Some(name) = source.name {
                self.companion = Some(name.to_owned());
                if let Some(origin) = CATALOG.companion(name) {
                    self.confirm_faction(origin.faction, name, Some(&origin.origin));
                }
            }
        }
        if from_me {
            self.note_health(&source);
        }
        if to_me {
            self.note_health(&target);
        }

        let mut ended = None;
        if from_me && record.is(event::ENTER_COMBAT) {
            ended = self.end_fight(record.time);
            self.in_combat = true;
            self.fight = Fight { started_at: Some(record.time.to_owned()), ..Fight::default() };
            self.fight_ended_at = None;
        }
        if from_me && record.is(event::EXIT_COMBAT) {
            ended = self.end_fight(record.time);
            self.target = None;
        }
        if to_me && record.is(event::DEATH) {
            self.dead = true;
            self.deaths += 1;
            self.health = Some(0);
        }
        if to_me && record.is(event::REVIVED) {
            self.dead = false;
        }
        if from_me && record.is(event::TARGET_SET) {
            self.target = owned(target.name);
        }
        if from_me && record.is(event::TARGET_CLEARED) {
            self.target = None;
        }

        if let Some(amount) = record.amount() {
            if record.is(event::DAMAGE) {
                if from_me {
                    self.fight.damage += amount.effective;
                    self.session_damage += amount.effective;
                    self.fight.hits += 1;
                    self.fight.crits += i64::from(amount.critical);
                    self.fight.biggest_hit = self.fight.biggest_hit.max(amount.effective);
                }
                if to_me {
                    self.fight.taken += amount.effective;
                }
            } else if from_me && record.is(event::HEAL) {
                self.fight.healing += amount.effective;
                self.session_healing += amount.effective;
            }
        }
        ended
    }

    fn is_me(&self, entity: &Entity) -> bool {
        entity.kind == Kind::Player
            && match (self.character_id.as_deref(), entity.player_id) {
                (Some(mine), Some(id)) => mine == id,
                _ => entity.name.is_some() && entity.name == self.character_name.as_deref(),
            }
    }

    fn identify(&mut self, player: &Entity) {
        if player.kind != Kind::Player {
            return;
        }
        // Another character in the same log: nothing known about the previous one still applies.
        if self.character_id.is_some() && player.player_id.is_some() && player.player_id != self.character_id.as_deref() {
            *self = Session { lines_read: self.lines_read, last_event_at: self.last_event_at.take(), ..Session::default() };
        }
        self.character_name = owned(player.name).or(self.character_name.take());
        self.character_id = owned(player.player_id).or(self.character_id.take());
    }

    fn confirm_faction(&mut self, faction: Faction, source: &str, origin: Option<&str>) {
        if self.faction.is_none() {
            self.faction = Some(faction);
            self.faction_source = Some(source.to_owned());
        }
        if self.origin.is_none() {
            self.origin = owned(origin);
        }
    }

    fn note_health(&mut self, entity: &Entity) {
        let Some((health, max)) = entity.health else { return };
        // SWTOR writes 1/max while a character is loading.
        if health == 1 && max > 1 {
            return;
        }
        self.health = Some(health);
        self.max_health = Some(max);
        self.dead = health <= 0;
    }

    fn end_fight(&mut self, time: &str) -> Option<EndedFight> {
        if !std::mem::take(&mut self.in_combat) {
            return None;
        }
        self.fight_ended_at = Some(time.to_owned());
        Some(EndedFight {
            seconds: self.fight_seconds(),
            fight: self.fight.clone(),
            character: self.character_name.clone(),
            style: self.style.clone(),
            discipline: self.discipline.clone(),
            role: self.role,
            area: self.area.clone(),
        })
    }

    pub fn fight_seconds(&self) -> f64 {
        let Some(start) = &self.fight.started_at else { return 0.0 };
        let end = self.fight_ended_at.as_ref().or(self.last_event_at.as_ref()).unwrap_or(start);
        seconds_between(start, end).max(1.0)
    }
    pub fn dps(&self) -> i64 {
        per_second(self.fight.damage, self.fight_seconds())
    }
    pub fn hps(&self) -> i64 {
        per_second(self.fight.healing, self.fight_seconds())
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct EndedFight {
    pub seconds: f64,
    pub fight: Fight,
    pub character: Option<String>,
    pub style: Option<String>,
    pub discipline: Option<String>,
    pub role: Option<Role>,
    pub area: Option<String>,
}

pub fn per_second(total: i64, seconds: f64) -> i64 {
    if seconds <= 0.0 { 0 } else { (total as f64 / seconds).round() as i64 }
}

fn seconds_between(start: &str, end: &str) -> f64 {
    let seconds = |label: &str| label.split(':').fold(0.0, |total, part| total * 60.0 + part.parse::<f64>().unwrap_or(0.0));
    let difference = seconds(end) - seconds(start);
    // Log times have no date, so a large step back means the fight crossed midnight.
    if difference < -43_200.0 { difference + 86_400.0 } else { difference.max(0.0) }
}
