//! Holocom engine. It has no window: the desktop app and the OBS overlay only read its state.

pub mod catalog;
pub mod config;
pub mod discord;
pub mod engine;
pub mod game;
pub mod history;
pub mod icons;
pub mod journal;
pub mod login;
pub mod parser;
pub mod presence;
pub mod say;
pub mod server;
pub mod session;

pub const PORT: u16 = 43187;
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
