//! Text and images of the Discord card.

use crate::{catalog::{Role, CATALOG}, session::Session};
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Activity {
    pub details: String,
    pub state: String,
    pub large_text: String,
    pub small_text: String,
    pub large_icon: String,
    pub small_icon: String,
}

pub fn style_label(session: &Session) -> Option<String> {
    let name = session.style.as_deref()?;
    Some(CATALOG.style_named(name).map_or_else(|| name.to_owned(), |style| style.label.clone()))
}

pub fn discipline_label(session: &Session) -> Option<String> {
    let name = session.discipline.as_deref()?;
    Some(CATALOG.discipline_named(name).map_or_else(|| name.to_owned(), |item| item.label.clone()))
}

pub fn large_icon(session: &Session) -> String {
    let discipline = session.discipline.as_deref().and_then(|name| CATALOG.discipline_named(name)).map(|item| &item.icon);
    let style = session.style.as_deref().and_then(|name| CATALOG.style_named(name)).map(|item| &item.icon);
    discipline.or(style).cloned().unwrap_or_else(|| "unknown".into())
}

pub fn small_icon(session: &Session) -> &'static str {
    if session.dead {
        return "dead";
    }
    session.faction.map(|faction| faction.icon()).or(session.role.map(Role::icon)).unwrap_or("idle")
}

/// 1234567 becomes 1,234,567.
pub fn number(value: i64) -> String {
    let digits = value.unsigned_abs().to_string();
    let mut text = String::from(if value < 0 { "-" } else { "" });
    for (index, digit) in digits.chars().enumerate() {
        if index > 0 && (digits.len() - index).is_multiple_of(3) {
            text.push(',');
        }
        text.push(digit);
    }
    text
}

fn join<const N: usize>(parts: [Option<String>; N]) -> Option<String> {
    let text = parts.into_iter().flatten().filter(|part| !part.is_empty()).collect::<Vec<_>>().join(" · ");
    (!text.is_empty()).then_some(text)
}

/// Discord refuses texts over 128 characters.
fn clip(value: String) -> String {
    if value.chars().count() <= 128 { value } else { value.chars().take(127).chain(['…']).collect() }
}

pub fn activity(session: &Session) -> Activity {
    let place = join([session.area.clone(), session.difficulty.clone(), session.server.clone()]);
    let health = session.health.zip(session.max_health).filter(|(_, max)| *max > 0).map(|(now, max)| {
        format!("{} / {} HP · {}%", number(now), number(max), (now as f64 * 100.0 / max as f64).round())
    });
    let (details, state) = if session.dead {
        (join([session.character_name.clone(), Some("Defeated".into())]), place.unwrap_or_else(|| "Out of combat".into()))
    } else if session.in_combat {
        let details = if session.role == Some(Role::Heal) {
            format!("{} HPS · {} healing", number(session.hps()), number(session.fight.healing))
        } else {
            format!("{} DPS · {} damage", number(session.dps()), number(session.fight.damage))
        };
        (Some(details), join([Some("In combat".into()), session.target.clone(), session.area.clone()]).unwrap_or_default())
    } else {
        (join([session.character_name.clone(), style_label(session), discipline_label(session)]), place.unwrap_or_else(|| "Unknown area".into()))
    };
    let mood = if session.in_combat { "Combat" } else if session.dead { "Defeated" } else { "Out of combat" };
    Activity {
        details: clip(details.unwrap_or_else(|| "Waiting for a character".into())),
        state: clip(state),
        large_text: clip(
            join([session.role.map(|role| role.label().into()), health, session.faction.map(|faction| faction.label().into())])
                .unwrap_or_else(|| "Star Wars: The Old Republic".into()),
        ),
        small_text: clip(
            join([session.companion.as_ref().map(|name| format!("Companion · {name}")), session.origin.clone(), Some(mood.into())]).unwrap_or_default(),
        ),
        large_icon: large_icon(session),
        small_icon: small_icon(session).into(),
    }
}
