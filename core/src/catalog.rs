//! Disciplines, servers, areas and companions known to Holocom, read from catalog.json.

use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::LazyLock};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    Tank,
    Heal,
    Dps,
}

impl Role {
    pub fn label(self) -> &'static str {
        match self {
            Role::Tank => "Tank",
            Role::Heal => "Healer",
            Role::Dps => "DPS",
        }
    }
    pub fn icon(self) -> &'static str {
        match self {
            Role::Tank => "tank",
            Role::Heal => "heal",
            Role::Dps => "dps",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Faction {
    Empire,
    Republic,
}

impl Faction {
    pub fn label(self) -> &'static str {
        match self {
            Faction::Empire => "Empire",
            Faction::Republic => "Republic",
        }
    }
    pub fn icon(self) -> &'static str {
        match self {
            Faction::Empire => "empire",
            Faction::Republic => "republic",
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Discipline {
    pub id: String,
    pub name: String,
    pub style: String,
    pub role: Role,
    pub label: String,
    pub icon: String,
    pub source: String,
    pub discord_key: String,
}

#[derive(Debug, Deserialize)]
pub struct Style {
    pub name: String,
    pub label: String,
    pub icon: String,
    pub source: String,
}

#[derive(Debug, Deserialize)]
struct Area {
    names: Vec<String>,
    faction: Faction,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Origin {
    pub origin: String,
    pub faction: Faction,
}

#[derive(Debug, Deserialize)]
pub struct Catalog {
    pub disciplines: Vec<Discipline>,
    pub styles: Vec<Style>,
    servers: HashMap<String, String>,
    areas: Vec<Area>,
    companions: HashMap<String, Origin>,
}

pub static CATALOG: LazyLock<Catalog> =
    LazyLock::new(|| serde_json::from_str(include_str!("../catalog.json")).expect("catalog.json is valid"));

/// Lowercase without the accents used in SWTOR names.
fn normalize(value: &str) -> String {
    value
        .trim()
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'à' | 'â' | 'ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'î' | 'ï' => 'i',
            'ô' | 'ö' => 'o',
            'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            other => other,
        })
        .collect()
}

impl Catalog {
    pub fn discipline(&self, id: &str) -> Option<&Discipline> {
        self.disciplines.iter().find(|item| item.id == id)
    }
    pub fn discipline_named(&self, name: &str) -> Option<&Discipline> {
        self.disciplines.iter().find(|item| item.name == name)
    }
    pub fn style_named(&self, name: &str) -> Option<&Style> {
        self.styles.iter().find(|item| item.name == name)
    }
    pub fn server(&self, code: &str) -> String {
        self.servers.get(code).cloned().unwrap_or_else(|| code.to_owned())
    }
    pub fn area_faction(&self, area: &str) -> Option<Faction> {
        let key = normalize(area);
        self.areas.iter().find(|item| item.names.iter().any(|name| normalize(name) == key)).map(|item| item.faction)
    }
    pub fn companion(&self, name: &str) -> Option<&Origin> {
        self.companions.get(&normalize(name))
    }
}
