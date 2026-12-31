//! Reads one line of a SWTOR combat log. Identifiers are used instead of labels, so every language works.

pub mod event {
    pub const AREA: &str = "836045448953664";
    pub const DISCIPLINE: &str = "836045448953665";
    pub const ENTER_COMBAT: &str = "836045448945489";
    pub const EXIT_COMBAT: &str = "836045448945490";
    pub const DEATH: &str = "836045448945493";
    pub const REVIVED: &str = "836045448945494";
    pub const DAMAGE: &str = "836045448945501";
    pub const HEAL: &str = "836045448945500";
    pub const TARGET_SET: &str = "836045448953668";
    pub const TARGET_CLEARED: &str = "836045448953669";
}

#[derive(Debug, PartialEq)]
pub struct Record<'a> {
    pub time: &'a str,
    pub source: &'a str,
    pub target: &'a str,
    pub event: &'a str,
    pub suffix: &'a str,
}

/// Splits `[time] [source] [target] [ability] [event] rest`, where fields may contain brackets.
pub fn split(line: &str) -> Option<Record<'_>> {
    let mut rest = line.trim();
    let mut fields = [""; 5];
    for field in &mut fields {
        rest = rest.trim_start();
        if !rest.starts_with('[') {
            return None;
        }
        let mut depth = 0;
        let end = rest.char_indices().find_map(|(index, c)| {
            match c {
                '[' => depth += 1,
                ']' => depth -= 1,
                _ => {}
            }
            (depth == 0).then_some(index)
        })?;
        *field = &rest[1..end];
        rest = &rest[end + 1..];
    }
    let [time, source, target, _ability, event] = fields;
    Some(Record { time, source, target, event, suffix: rest.trim() })
}

#[derive(Debug, PartialEq, Clone, Copy)]
pub enum Kind {
    Player,
    Companion,
    Npc,
    Other,
}

#[derive(Debug, PartialEq)]
pub struct Entity<'a> {
    pub kind: Kind,
    pub name: Option<&'a str>,
    /// Character id of the player, or of the owner of a companion.
    pub player_id: Option<&'a str>,
    pub health: Option<(i64, i64)>,
}

/// Every `{123}` identifier, in order.
pub fn ids(value: &str) -> impl Iterator<Item = &str> {
    value
        .split('{')
        .skip(1)
        .filter_map(|part| part.split_once('}').map(|(id, _)| id))
        .filter(|id| !id.is_empty() && id.bytes().all(|b| b.is_ascii_digit()))
}

fn before_id(value: &str) -> Option<&str> {
    let name = value.split('{').next().unwrap_or(value).trim();
    (!name.is_empty()).then_some(name)
}

fn health(field: &str) -> Option<(i64, i64)> {
    let inner = field.trim_end().strip_suffix(')')?;
    let (now, max) = inner[inner.rfind('(')? + 1..].split_once('/')?;
    Some((now.parse().ok()?, max.parse().ok()?))
}

pub fn entity(field: &str) -> Entity<'_> {
    if field.is_empty() || field == "=" {
        return Entity { kind: Kind::Other, name: None, player_id: None, health: None };
    }
    let health = health(field);
    let identity = field.split('|').next().unwrap_or(field);
    let Some(player) = identity.strip_prefix('@') else {
        return Entity { kind: Kind::Npc, name: before_id(identity), player_id: None, health };
    };
    let (owner, companion) = match player.split_once('/') {
        Some((owner, companion)) => (owner, Some(companion)),
        None => (player, None),
    };
    let (name, player_id) = match owner.rsplit_once('#') {
        Some((name, id)) => (name, Some(id)),
        None => (owner, None),
    };
    match companion {
        Some(companion) => Entity { kind: Kind::Companion, name: before_id(companion), player_id, health },
        None => Entity { kind: Kind::Player, name: Some(name), player_id, health },
    }
}

impl<'a> Record<'a> {
    /// First identifier of the event: AreaEntered, DisciplineChanged, ApplyEffect...
    pub fn action(&self) -> Option<&'a str> {
        ids(self.event).next()
    }
    /// Second identifier of the event: Damage, Heal, EnterCombat...
    pub fn detail(&self) -> Option<&'a str> {
        ids(self.event).nth(1)
    }
    pub fn is(&self, detail: &str) -> bool {
        self.detail() == Some(detail)
    }
    fn value(&self) -> &'a str {
        self.event.split_once(':').map_or("", |(_, value)| value.trim())
    }

    pub fn area(&self) -> Option<Area<'a>> {
        if self.action() != Some(event::AREA) {
            return None;
        }
        // `Name {id} Difficulty {id}`
        let value = self.value();
        let difficulty = value.split_once('}').and_then(|(_, rest)| before_id(rest));
        let server = self.suffix.strip_prefix('(').and_then(|rest| rest.split_once(')')).map(|(code, _)| code);
        Some(Area {
            name: before_id(value).unwrap_or(""),
            id: self.detail(),
            difficulty,
            server: server.filter(|code| code.starts_with("he")),
        })
    }

    pub fn discipline(&self) -> Option<DisciplineChange<'a>> {
        (self.action() == Some(event::DISCIPLINE)).then(|| DisciplineChange {
            style_name: before_id(self.value()),
            style_id: self.detail(),
            discipline_id: ids(self.event).nth(2),
        })
    }

    /// `(26300* ~26300 energy {id})`: the part after `~` is what really counted.
    pub fn amount(&self) -> Option<Amount> {
        let inner = self.suffix.strip_prefix('(')?;
        let digits = |text: &str| text.bytes().take_while(u8::is_ascii_digit).count();
        let length = digits(inner);
        let amount: i64 = inner[..length].parse().ok()?;
        let rest = &inner[length..];
        let critical = rest.starts_with('*');
        let effective = rest
            .trim_start_matches('*')
            .trim_start()
            .strip_prefix('~')
            .and_then(|text| text[..digits(text)].parse().ok())
            .unwrap_or(amount);
        Some(Amount { effective, critical })
    }
}

pub struct Area<'a> {
    pub name: &'a str,
    pub id: Option<&'a str>,
    pub difficulty: Option<&'a str>,
    pub server: Option<&'a str>,
}

pub struct DisciplineChange<'a> {
    pub style_name: Option<&'a str>,
    pub style_id: Option<&'a str>,
    pub discipline_id: Option<&'a str>,
}

pub struct Amount {
    pub effective: i64,
    pub critical: bool,
}
