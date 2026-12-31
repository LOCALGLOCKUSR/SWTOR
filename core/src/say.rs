//! The streamer's written reply, shown as a bubble by the OBS overlay.

use serde::Serialize;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub const MAX_CHARS: usize = 140;

#[derive(Clone, Debug)]
pub struct Bubble {
    id: u128,
    pub to: Option<String>,
    pub text: String,
    expires: Instant,
}

#[derive(Debug, Serialize)]
pub struct BubbleView {
    pub id: u128,
    pub to: Option<String>,
    pub text: String,
    /// Milliseconds left on screen.
    pub ms: u128,
}

impl Bubble {
    /// `@name text` answers someone. Returns nothing for an empty message.
    pub fn parse(input: &str) -> Option<Self> {
        let clean = input.split_whitespace().collect::<Vec<_>>().join(" ");
        let mention = clean.strip_prefix('@').and_then(|rest| rest.split_once(' ')).filter(|(name, _)| {
            (1..=25).contains(&name.len()) && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
        });
        let (to, text) = match mention {
            Some((name, text)) => (Some(name.to_owned()), text),
            None => (None, clean.as_str()),
        };
        let text: String = text.chars().take(MAX_CHARS).collect();
        if text.is_empty() {
            return None;
        }
        // Longer messages stay longer: 5 to 12 seconds.
        let seconds = (4.0 + text.chars().count() as f64 / 16.0).clamp(5.0, 12.0);
        let id = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
        Some(Self { id, to, text, expires: Instant::now() + Duration::from_secs_f64(seconds) })
    }

    pub fn view(&self) -> Option<BubbleView> {
        let left = self.expires.checked_duration_since(Instant::now()).filter(|left| !left.is_zero())?;
        Some(BubbleView { id: self.id, to: self.to.clone(), text: self.text.clone(), ms: left.as_millis() })
    }
}
