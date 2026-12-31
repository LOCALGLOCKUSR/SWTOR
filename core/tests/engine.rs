use holocom_core::{
    catalog::{Faction, Role, CATALOG},
    config::Config,
    discord,
    engine::{Engine, LogReader},
    game,
    history::{History, MAX_FIGHTS},
    icons::{path_hash, Icons, Image},
    journal,
    presence,
    say::Bubble,
    server::{answer, Call},
    session::{EndedFight, Fight, Session},
};
use std::{fs, io::Write, path::Path};

const SAMPLE: &str = include_str!("sample.log");

fn lines(count: usize) -> Vec<&'static str> {
    SAMPLE.lines().take(count).collect()
}
fn play(lines: &[&str]) -> Session {
    let mut session = Session::default();
    for line in lines {
        session.apply(line);
    }
    session
}
/// The same line, written by another player.
fn as_player(line: &str, player: &str) -> String {
    line.replace("@Kaelen Voss#689501114780001", player)
}

#[test]
fn sample_log_confirms_identity_style_faction_and_fight() {
    let state = play(&lines(9));
    assert_eq!(state.character_name.as_deref(), Some("Kaelen Voss"));
    assert_eq!(state.server.as_deref(), Some("Darth Malgus"));
    assert_eq!(state.style.as_deref(), Some("Sorcier"));
    assert_eq!(state.discipline.as_deref(), Some("Folie"));
    assert_eq!(state.role, Some(Role::Dps));
    assert_eq!(state.faction, Some(Faction::Empire));
    assert_eq!(state.origin.as_deref(), Some("Sith Inquisitor"));
    assert_eq!(state.companion.as_deref(), Some("Khem Val"));
    assert!(!state.in_combat);
    assert_eq!(state.target, None);
    assert_eq!(state.fight.damage, 26300 + 23200);
    assert_eq!(state.fight.taken, 11200);
    assert_eq!(state.fight.crits, 1);
    assert_eq!((state.health, state.max_health), (Some(301200), Some(312400)));
}

#[test]
fn a_shared_capital_or_a_style_does_not_set_the_faction() {
    let state = play(&lines(2));
    assert_eq!(state.area.as_deref(), Some("Dromund Kaas"));
    assert_eq!(state.faction, None);
    assert_eq!(CATALOG.area_faction("Flotte impériale"), Some(Faction::Empire));
}

#[test]
fn a_group_member_does_not_replace_the_local_character() {
    let mut state = play(&lines(2));
    state.apply(&as_player(lines(2)[1], "@Group Mate#999"));
    assert_eq!(state.character_name.as_deref(), Some("Kaelen Voss"));
}

#[test]
fn switching_character_forgets_the_previous_one() {
    let mut state = play(&lines(9));
    state.apply(&as_player(lines(1)[0], "@Republic Alt#777"));
    assert_eq!(state.character_name.as_deref(), Some("Republic Alt"));
    assert_eq!((state.discipline, state.faction, state.origin, state.companion), (None, None, None, None));
    assert_eq!((state.session_damage, state.lines_read), (0, 10));
}

#[test]
fn a_fight_that_crosses_midnight_keeps_its_length() {
    let mut state = Session::default();
    state.fight.started_at = Some("23:59:50.000".into());
    state.fight_ended_at = Some("00:01:50.000".into());
    assert_eq!(state.fight_seconds(), 120.0);
}

#[test]
fn a_finished_fight_is_reported_once() {
    let mut state = Session::default();
    let ended: Vec<EndedFight> = SAMPLE.lines().filter_map(|line| state.apply(line)).collect();
    assert_eq!(ended.len(), 1);
    assert_eq!(ended[0].fight.damage, 49500);
    assert!((ended[0].seconds - 6.63).abs() < 0.001);
}

#[test]
fn damaged_lines_are_ignored() {
    let mut state = Session::default();
    for line in ["", "[", "[]", "[a] [b] [c] [d] [e", "é[à] [ù]", "[1] [@] [@/] [] [{}{:}] (", "[1] [@#|(/)] [=] [] [x {836045448945477}: y {836045448945501}] (*~)"] {
        state.apply(line);
    }
    assert_eq!(state.fight, Fight::default());
}

#[test]
fn the_log_is_read_once_even_when_lines_arrive_in_pieces() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("combat_2026-12-31_20_00_00_000001.txt");
    // Windows-1252, as written by the game.
    let bytes = encoding_rs::WINDOWS_1252.encode(SAMPLE).0.into_owned();
    let mut reader = LogReader::default();
    let mut fights = 0;
    let mut log = fs::File::create(&file).unwrap();
    for piece in bytes.chunks(97) {
        log.write_all(piece).unwrap();
        reader.follow(&file, |_| fights += 1).unwrap();
    }
    assert_eq!(fights, 1);
    assert_eq!(reader.session, play(&SAMPLE.lines().collect::<Vec<_>>()));
    assert_eq!(game::newest_log(dir.path()).unwrap().as_deref(), Some(file.as_path()));

    fs::write(&file, &bytes[..200]).unwrap();
    reader.follow(&file, |_| ()).unwrap();
    assert_eq!(reader.session.lines_read, 1, "a log that starts again is read from its beginning");
}

#[test]
fn the_state_keeps_the_names_used_by_existing_overlays() {
    let dir = tempfile::tempdir().unwrap();
    let state = serde_json::to_value(Engine::new(dir.path().into()).snapshot()).unwrap();
    for name in ["mode", "state", "file", "error", "logDir", "gamePath", "gameRunning", "discordRunning", "version", "discord"] {
        assert!(state.get(name).is_some(), "{name}");
    }
    for name in [
        "characterName", "characterId", "serverCode", "server", "area", "areaId", "difficulty", "style", "styleId", "discipline", "disciplineId", "role", "faction",
        "factionSource", "origin", "companion", "inCombat", "dead", "health", "maxHealth", "target", "lastEventAt", "fight", "sessionDamage", "sessionHealing",
        "deaths", "linesRead", "fightEndedAt",
    ] {
        assert!(state["state"].get(name).is_some(), "{name}");
    }
    for name in ["startedAt", "damage", "healing", "taken", "hits", "crits", "biggestHit"] {
        assert!(state["state"]["fight"].get(name).is_some(), "{name}");
    }
}

#[test]
fn the_local_server_refuses_other_sites() {
    let dir = tempfile::tempdir().unwrap();
    let engine = Engine::new(dir.path().into());
    let host = "127.0.0.1:43187";
    let say = Call { post: true, url: "/api/say", host, content_type: "application/json", body: r#"{"text":"@bob salut"}"#, ..Default::default() };
    assert_eq!(answer(&engine, &Call { origin: Some("https://evil.example"), ..Call { ..say } }).status, 403);
    assert!(engine.bubble().is_none());
    let say = Call { post: true, url: "/api/say", host, content_type: "application/json", body: r#"{"text":"@bob salut"}"#, ..Default::default() };
    assert_eq!(answer(&engine, &say).status, 200);
    let bubble = engine.bubble().unwrap();
    assert_eq!((bubble.to.as_deref(), bubble.text.as_str()), (Some("bob"), "salut"));
    assert_eq!(answer(&engine, &Call { url: "/api/say", host, post: true, content_type: "text/plain", body: "{}", ..Default::default() }).status, 403);
    assert_eq!(answer(&engine, &Call { url: "/api/state", host: "evil.example", ..Default::default() }).status, 403);
    assert_eq!(answer(&engine, &Call { url: "/api/state", host: "127.0.0.1.evil.example", ..Default::default() }).status, 403);
    assert_eq!(answer(&engine, &Call { url: "/api/game-icon?name=../config", host, ..Default::default() }).status, 404);

    let overlay = |engine: &Engine| String::from_utf8(answer(engine, &Call { url: "/overlay", host, ..Default::default() }).body).unwrap();
    assert!(overlay(&engine).contains("Holocom overlay"));
    fs::write(dir.path().join("overlay.html"), "mine").unwrap();
    assert_eq!(overlay(&engine), "mine");
}

#[test]
fn bubbles_are_cleaned_and_limited() {
    assert!(Bubble::parse("  \n ").is_none());
    assert_eq!(Bubble::parse(&"é".repeat(300)).unwrap().text.chars().count(), 140);
    assert_eq!(Bubble::parse("@only").unwrap().text, "@only");
}

#[test]
fn settings_of_the_previous_version_are_kept() {
    let dir = tempfile::tempdir().unwrap();
    fs::write(dir.path().join("config.json"), r#"{"gamePath":"D:\\x\\swtor.exe","futureOption":3}"#).unwrap();
    let config = Config::load(dir.path());
    assert_eq!(config.game_path.as_deref(), Some(r"D:\x\swtor.exe"));
    assert!(config.discord && config.close_with_game);
    config.save(dir.path()).unwrap();
    assert!(fs::read_to_string(dir.path().join("config.json")).unwrap().contains("futureOption"));
}

#[test]
fn wrong_folders_are_refused() {
    let dir = tempfile::tempdir().unwrap();
    let engine = Engine::new(dir.path().into());
    let bad = Config { game_path: Some("/nope/swtor.exe".into()), ..Config::default() };
    assert_eq!(engine.set_config(bad).unwrap_err(), "gameNotFound");
    let bad = Config { log_dir: Some("/nope".into()), ..Config::default() };
    assert_eq!(engine.set_config(bad).unwrap_err(), "logsNotFound");
}

#[test]
fn the_game_is_accepted_from_any_of_its_folders() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let retail = root.join("swtor").join("retailclient");
    let exe = retail.join("swtor.exe");
    fs::create_dir_all(&retail).unwrap();
    fs::write(&exe, "").unwrap();
    for input in [root.to_owned(), root.join("launcher.exe"), root.join("swtor"), retail, exe.clone()] {
        assert_eq!(game::resolve(&input.to_string_lossy()).as_ref(), Some(&exe));
    }
    assert_eq!(game::resolve(&format!("\"{}\"", root.display())).as_ref(), Some(&exe));
    assert_eq!(game::resolve(""), None);
}

#[test]
fn steam_installs_start_through_steam() {
    let steam = Path::new(r"D:\SteamLibrary\steamapps\common\Star Wars - The Old Republic\swtor\retailclient/swtor.exe");
    assert_eq!(game::launch_targets(steam), ["steam://rungameid/1286830", r"D:\SteamLibrary\steamapps\common\Star Wars - The Old Republic\launcher.exe"]);
    assert_eq!(game::launch_targets(Path::new(r"E:\Jeux\SWTOR\swtor\retailclient\swtor.exe"))[0], r"E:\Jeux\SWTOR\launcher.exe");
    let vdf = "\"path\"\t\t\"D:\\\\SteamLibrary\"\n\"label\"\t\t\"\"";
    assert_eq!(game::steam_libraries(vdf), [Path::new(r"D:\SteamLibrary")]);
}

#[test]
fn history_ignores_short_fights_and_stays_small() {
    let dir = tempfile::tempdir().unwrap();
    let fight = |seconds, damage| EndedFight {
        seconds,
        fight: Fight { damage, ..Fight::default() },
        character: None,
        style: None,
        discipline: None,
        role: None,
        area: None,
    };
    let mut history = History::load(dir.path());
    assert!(!history.add(fight(2.0, 100)).unwrap());
    assert!(!history.add(fight(60.0, 0)).unwrap());
    for damage in 1..=MAX_FIGHTS as i64 + 5 {
        assert!(history.add(fight(10.0, damage)).unwrap());
    }
    let mut again = History::load(dir.path());
    assert_eq!(again.fights.len(), MAX_FIGHTS);
    assert_eq!(again.fights[0].fight.damage, MAX_FIGHTS as i64 + 5);
    again.clear().unwrap();
    assert!(History::load(dir.path()).fights.is_empty());
}

#[test]
fn the_discord_card_matches_the_session() {
    let card = presence::activity(&play(&lines(2)));
    assert_eq!(card.details, "Kaelen Voss · Sorcerer · Madness");
    assert_eq!(card.state, "Dromund Kaas · Darth Malgus");
    assert_eq!(card.large_icon, "discipline-folie");
    assert_eq!(card.small_icon, "dps");
    let fight = presence::activity(&play(&lines(8)));
    assert_eq!(fight.details, "16,445 DPS · 49,500 damage");
    assert_eq!(fight.state, "In combat · Garde impérial · Dromund Kaas");
    assert_eq!(presence::activity(&Session::default()).details, "Waiting for a character");
    assert_eq!(discord::frame(1, &serde_json::json!({})), [1, 0, 0, 0, 2, 0, 0, 0, b'{', b'}']);
}

#[test]
fn archive_hashes_match_the_game() {
    assert_eq!(path_hash("/resources/en-us/str/abl.stb"), 0x8154_956d_5430_5b3b);
    assert_eq!(path_hash("/resources/systemgenerated/client.gom"), 0x6107_069d_b7c7_0d58);
    assert_eq!(path_hash(r"\resources\gfx\icons\larger\cc_ico_sorcerer.dds"), 2403518176588723120);
    assert_eq!(path_hash("abcdefghijkl"), 8481701692093692027);
}

/// A small archive with one uncompressed 1x1 icon, in the layout of the game.
#[test]
fn an_icon_is_read_from_a_game_archive() {
    let mut dds = vec![0_u8; 132];
    dds[..4].copy_from_slice(b"DDS ");
    dds[12] = 1;
    dds[16] = 1;
    dds[88] = 32;
    dds[128..].copy_from_slice(&[10, 20, 30, 255]);
    assert_eq!(Image::from_dds(&dds).unwrap().rgba, [30, 20, 10, 255]);
    assert!(Image::from_dds(&dds[..130]).is_err());

    let mut packed = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::default());
    packed.write_all(&dds).unwrap();
    let packed = packed.finish().unwrap();
    let mut archive = vec![0_u8; 28];
    archive[..4].copy_from_slice(b"MYP\0");
    archive[4] = 5;
    archive[12] = 28;
    archive.extend(1_u32.to_le_bytes());
    archive.extend(0_u64.to_le_bytes());
    archive.extend((28_u64 + 12 + 34).to_le_bytes());
    archive.extend(0_u32.to_le_bytes());
    archive.extend((packed.len() as u32).to_le_bytes());
    archive.extend((dds.len() as u32).to_le_bytes());
    archive.extend(path_hash("/resources/gfx/icons/character/role_tank.dds").to_le_bytes());
    archive.extend(0_u32.to_le_bytes());
    archive.extend(1_u16.to_le_bytes());
    archive.extend(&packed);

    let dir = tempfile::tempdir().unwrap();
    let exe = dir.path().join("swtor/retailclient/swtor.exe");
    fs::create_dir_all(dir.path().join("Assets")).unwrap();
    fs::write(dir.path().join("Assets/swtor_main_gfx_assets_1.tor"), &archive).unwrap();
    let mut icons = Icons::new(&dir.path().join("data"));
    assert!(icons.png("tank", Some(&exe)).unwrap().starts_with(b"\x89PNG"));
    assert!(icons.png("tank", None).is_some(), "the icon is cached");
    assert!(icons.png("heal", Some(&exe)).is_none());
    assert!(icons.png("../config", Some(&exe)).is_none());
}

#[test]
fn the_journal_stays_small_and_on_one_line_per_event() {
    let dir = tempfile::tempdir().unwrap();
    journal::write(dir.path(), "first\r\nline");
    journal::write(dir.path(), "second");
    let tail = journal::tail(dir.path(), 5);
    assert_eq!(tail.lines().count(), 2);
    assert!(tail.lines().next().unwrap().ends_with("first  line"));
    assert!(tail.starts_with("20"), "{tail}");
    fs::write(dir.path().join("holocom.log"), "x".repeat(300_000)).unwrap();
    journal::write(dir.path(), "new file");
    assert!(fs::metadata(dir.path().join("holocom.log")).unwrap().len() < 200);
}

/// The whole loop on a real folder: a fight written while Holocom runs lands in the state and the history.
#[test]
#[cfg(not(windows))]
fn a_running_engine_follows_the_log() {
    let dir = tempfile::tempdir().unwrap();
    let logs = dir.path().join("logs");
    fs::create_dir(&logs).unwrap();
    let file = logs.join("combat_2026-12-31_20_00_00_000001.txt");
    fs::write(&file, lines(2).join("\r\n") + "\r\n").unwrap();
    let engine = Engine::new(dir.path().join("data"));
    engine.set_config(Config { log_dir: Some(logs.to_string_lossy().into()), discord: false, ..Config::default() }).unwrap();
    engine.start(|_| ());
    let wait = |done: &dyn Fn() -> bool| (0..100).any(|_| done() || (std::thread::sleep(std::time::Duration::from_millis(100)), false).1);
    assert!(wait(&|| engine.snapshot().state.character_name.is_some()));
    assert!(engine.fights().is_empty());
    let rest = SAMPLE.lines().skip(2).collect::<Vec<_>>().join("\r\n") + "\r\n";
    fs::OpenOptions::new().append(true).open(&file).unwrap().write_all(rest.as_bytes()).unwrap();
    assert!(wait(&|| engine.fights().len() == 1));
    assert_eq!(engine.fights()[0].fight.damage, 49500);
    assert_eq!(engine.snapshot().discord.detail, "off");
}

/// The version is written once in Cargo.toml and once in package.json, which also names the installer.
#[test]
fn versions_match() {
    let package: serde_json::Value = serde_json::from_str(include_str!("../../package.json")).unwrap();
    assert_eq!(package["version"], holocom_core::VERSION);
}
