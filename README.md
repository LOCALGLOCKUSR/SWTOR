# Holocom desktop (0.9 beta)

The new Holocom, built with Tauri 2. It installs next to Holocom 0.8 as **Holocom Beta** and reads the same settings.

- `core`: engine in Rust, without a window. Combat log, session, Discord, game detection, game icons, OBS server.
- `src-tauri`: windows, tray icon, shortcut, updates.
- `src`: interface in React.

```bash
npm install
npm run dev                      # interface alone, with sample data
cargo test -p holocom-core       # engine
npx tauri build                  # Windows installer
```

Sample data pages: `/?empty`, `/?first`, `/?lang=fr`, `/#mini`, `/#say`.

`core/catalog.json` lists disciplines, servers, areas and companions.
Names of `/api/state` and `/api/say` must not change: OBS overlays depend on them.

Updates stay off until a build has `HOLOCOM_UPDATE_KEY`, the public key of the update signature.
