"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FACTION_LABEL, ROLE_LABEL } from "@/lib/catalog";
import { disciplineIcon, iconPath, styleIcon } from "@/lib/icons";
import { displayDiscipline, displayStyle } from "@/lib/labels";
import { buildActivity, healthLabel } from "@/lib/presence";
import { SAMPLE_LINES } from "@/lib/sample-log";
import { applyLog, emptySession, fightSeconds, perSecond, type SessionState } from "@/lib/session";

type ApiPayload = {
  mode: "demo" | "live";
  lines?: string[];
  state?: SessionState;
  error?: string | null;
  file?: string | null;
  logDir?: string | null;
  gamePath?: string | null;
  gameRunning?: boolean;
  discordRunning?: boolean;
  version?: string;
  discord: { connected: boolean; detail: string };
};

type UpdateInfo = { current: string; latest: string | null; updateAvailable: boolean };

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function elapsed(from: number, now: number): string {
  if (!from || !now) return "00:00:00";
  const total = Math.max(0, Math.floor((now - from) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":");
}

export function Dashboard() {
  const [payload, setPayload] = useState<ApiPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cursor, setCursor] = useState(1);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [gamePath, setGamePath] = useState("");
  const [configMessage, setConfigMessage] = useState<string | null>(null);
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/state", { cache: "no-store" });
        if (!response.ok) throw new Error("Holocom is not responding.");
        const data = (await response.json()) as ApiPayload;
        if (!cancelled) {
          setPayload(data);
          setLoadError(null);
        }
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Holocom could not load.");
      }
    }
    void load();
    const poll = setInterval(() => void load(), 1000);
    const boot = setTimeout(() => {
      const current = Date.now();
      setStartedAt(current);
      setNow(current);
    }, 0);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearInterval(clock);
      clearTimeout(boot);
    };
  }, []);

  useEffect(() => {
    if (payload?.mode !== "live") return;
    let cancelled = false;
    async function check() {
      try {
        const response = await fetch("/api/update", { cache: "no-store" });
        const data = (await response.json()) as UpdateInfo;
        if (!cancelled) setUpdate(data);
      } catch {
        if (!cancelled) setUpdate(null);
      }
    }
    void check();
    const timer = setInterval(() => void check(), 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [payload?.mode]);

  useEffect(() => {
    if (payload?.mode !== "demo") return;
    const timer = setInterval(() => {
      setCursor((current) => (current >= SAMPLE_LINES.length ? 1 : current + 1));
    }, 1600);
    return () => clearInterval(timer);
  }, [payload?.mode]);

  const state = useMemo(() => {
    if (!payload) return emptySession();
    if (payload.mode === "live" && payload.state) return payload.state;
    const lines = payload.lines ?? SAMPLE_LINES;
    return applyLog(lines.slice(0, cursor));
  }, [payload, cursor]);

  const activity = buildActivity(state, elapsed(startedAt, now));
  const largeName = disciplineIcon(state.discipline, state.style);
  const smallName = state.dead ? "dead" : (state.faction ?? state.role ?? "idle");
  const seconds = fightSeconds(state);
  const dps = perSecond(state.fight.damage, seconds);
  const hps = perSecond(state.fight.healing, seconds);
  const live = payload?.mode === "live";
  const waiting = live && !state.characterName;
  const styleLabel = displayStyle(state.style);
  const disciplineLabel = displayDiscipline(state.discipline);

  async function saveGamePath(): Promise<boolean> {
    const nextPath = gamePath.trim();
    if (!nextPath) {
      setConfigMessage("Enter the SWTOR folder or the path to swtor.exe.");
      return false;
    }
    const response = await fetch("/api/config", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ gamePath: nextPath }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setConfigMessage(data.error ?? "The path could not be saved.");
      return false;
    }
    setConfigMessage("Game path saved.");
    return true;
  }

  async function launchGame() {
    if (gamePath.trim() && !(await saveGamePath())) return;
    const response = await fetch("/api/launch", { method: "POST" });
    const data = (await response.json()) as { error?: string };
    setConfigMessage(response.ok ? "SWTOR is starting." : (data.error ?? "SWTOR could not be launched."));
  }

  async function installUpdate() {
    setUpdating(true);
    setUpdateMessage("Downloading the update…");
    try {
      const response = await fetch("/api/update", { method: "POST" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setUpdateMessage(data.error ?? "The update could not be installed.");
        setUpdating(false);
        return;
      }
      setUpdateMessage("Holocom is installing the update and will reopen.");
    } catch {
      setUpdateMessage("The update could not be installed.");
      setUpdating(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-5 md:px-8 md:py-8">
      <header className="flex flex-col gap-4 border-b border-amber-200/15 pb-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/holocom.png" alt="" className="size-14" />
          <div>
            <p className="text-[11px] tracking-[0.32em] text-amber-200/80 uppercase">Holocom</p>
            <h1 className="font-heading text-2xl text-balance md:text-3xl">SWTOR presence</h1>
            <p className="text-sm text-muted-foreground">Combat log, live character sheet, Discord card.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">{live ? "Live" : payload ? "Demo" : "Loading"}</Badge>
          {payload?.version ? <Badge variant="outline">Version {payload.version}</Badge> : null}
        </div>
      </header>

      {live && update?.updateAvailable ? (
        <Card className="ring-amber-200/40">
          <CardHeader>
            <CardTitle>Update available</CardTitle>
            <CardDescription>
              Holocom {update.latest} is ready. Version {update.current} is installed. You do not need to run Holocom-Setup.exe again.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button type="button" disabled={updating} onClick={() => void installUpdate()}>
              {updating ? "Updating…" : "Update now"}
            </Button>
            {updateMessage ? <p className="text-sm text-muted-foreground">{updateMessage}</p> : null}
          </CardContent>
        </Card>
      ) : null}

      {loadError ? <Notice title="Holocom is not responding" detail={loadError} /> : null}

      {!payload && !loadError ? <Notice title="Holocom is starting" detail="Reading the current state." /> : null}

      {payload?.mode === "demo" ? (
        <Notice
          title="Sample session"
          detail="This page replays a sample log. On your PC, Holocom reads the real combat log."
        />
      ) : null}

      {live ? (
        <section className="grid gap-3 sm:grid-cols-3">
          <Status label="SWTOR" value={payload.gameRunning ? "Running" : "Closed"} ok={Boolean(payload.gameRunning)} />
          <Status label="Discord" value={payload.discordRunning ? "Open" : "Closed"} ok={Boolean(payload.discordRunning)} />
          <Status
            label="Presence"
            value={payload.discord.connected ? "Sent" : payload.discord.detail}
            ok={payload.discord.connected}
          />
        </section>
      ) : null}

      {waiting ? (
        <Notice
          title="Waiting for a character"
          detail={payload?.error ?? "Turn on combat logging, then enter the world with a character."}
        />
      ) : null}

      {live && payload.error && state.characterName ? <Notice title="Combat log" detail={payload.error} /> : null}

      <section className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
        <div className="grid gap-5">
          <Card className="bg-card/80">
            <CardContent className="flex flex-col gap-5 pt-1 sm:flex-row sm:items-center">
              <div className="relative size-24 shrink-0">
                <GameIcon
                  key={largeName}
                  name={largeName}
                  alt={disciplineLabel ?? styleLabel ?? "Unknown style"}
                  className="size-24 rounded-2xl bg-black/30 object-contain ring-1 ring-amber-200/20"
                />
                <GameIcon
                  key={smallName}
                  name={smallName}
                  alt=""
                  className="absolute -right-1 -bottom-1 size-8 rounded-full bg-[#12141c] object-contain ring-2 ring-[#12141c]"
                />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-xs tracking-[0.18em] text-amber-200/70 uppercase">
                  {state.inCombat ? "In combat" : state.dead ? "Defeated" : state.characterName ? "In game" : "Waiting"}
                </p>
                <h2 className="truncate font-heading text-3xl">{state.characterName ?? "No character yet"}</h2>
                <p className="truncate text-sm text-muted-foreground">
                  {[styleLabel, disciplineLabel, state.role ? ROLE_LABEL[state.role] : null].filter(Boolean).join(" · ") ||
                    "Combat style and discipline appear from the first log lines"}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {[state.area, state.server, state.faction ? FACTION_LABEL[state.faction] : null].filter(Boolean).join(" · ") ||
                    "Area and server appear after you enter the world"}
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            <Fact label="Area" value={state.area} />
            <Fact label="Server" value={state.server} />
            <Fact label="Difficulty" value={state.difficulty} />
            <Fact label="Combat style" value={styleLabel} icon={state.style ? styleIcon(state.style) : null} />
            <Fact label="Discipline" value={disciplineLabel} icon={state.discipline ? largeName : null} />
            <Fact label="Role" value={state.role ? ROLE_LABEL[state.role] : null} icon={state.role} />
            <Fact label="Faction" value={state.faction ? FACTION_LABEL[state.faction] : null} empty="Not confirmed yet" icon={state.faction} />
            <Fact label="Origin story" value={state.origin} empty="Not confirmed yet" />
            <Fact label="Companion" value={state.companion} />
            <Fact label="Target" value={state.target} />
            <Fact label="Health" value={healthLabel(state)} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Combat</CardTitle>
              <CardDescription>
                {state.inCombat ? "Fight in progress" : state.fight.startedAt ? "Last fight" : "No fight read yet"}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <Stat label="DPS" value={formatNumber(dps)} />
              <Stat label="HPS" value={formatNumber(hps)} />
              <Stat label="Damage" value={formatNumber(state.fight.damage)} />
              <Stat label="Healing" value={formatNumber(state.fight.healing)} />
              <Stat label="Damage taken" value={formatNumber(state.fight.taken)} />
              <Stat label="Biggest hit" value={formatNumber(state.fight.biggestHit)} />
              <Stat label="Critical hits" value={state.fight.hits ? `${Math.round((state.fight.crits / state.fight.hits) * 100)}%` : "—"} />
              <Stat label="Deaths" value={String(state.deaths)} />
              <Stat label="Session damage" value={formatNumber(state.sessionDamage)} />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-5">
          <Card className="bg-[#1e1f22] text-[#f2f3f5] ring-white/10">
            <CardHeader>
              <CardDescription className="text-[#b5bac1]">Discord card</CardDescription>
              <CardTitle className="text-[#f2f3f5]">Holocom</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-4">
                <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-[#111214]">
                  <GameIcon key={`discord-${largeName}`} name={largeName} alt="" className="size-20 object-contain" />
                  <GameIcon
                    key={`discord-${smallName}`}
                    name={smallName}
                    alt=""
                    className="absolute -right-1 -bottom-1 size-7 rounded-full bg-[#111214] object-contain ring-2 ring-[#1e1f22]"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-sm text-[#b5bac1]">Playing Holocom</p>
                  <p className="truncate font-medium" title={activity.details}>
                    {activity.details}
                  </p>
                  <p className="truncate text-sm text-[#dbdee1]" title={activity.state}>
                    {activity.state}
                  </p>
                  <p className="text-sm text-[#b5bac1]">{elapsed(startedAt, now)} elapsed</p>
                </div>
              </div>
              <dl className="grid gap-2 text-sm">
                <div>
                  <dt className="text-[#b5bac1]">Large image</dt>
                  <dd>{activity.largeText}</dd>
                </div>
                <div>
                  <dt className="text-[#b5bac1]">Small image</dt>
                  <dd>{activity.smallText || "—"}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {live ? (
            <Card>
              <CardHeader>
                <CardTitle>Game</CardTitle>
                <CardDescription>
                  Holocom starts with SWTOR and closes when the game closes. It does not start with Windows.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3">
                <Input
                  value={gamePath}
                  onChange={(event) => setGamePath(event.target.value)}
                  placeholder={payload.gamePath ?? "SWTOR folder or swtor.exe"}
                  aria-label="SWTOR folder or swtor.exe"
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button type="button" onClick={() => void launchGame()}>
                    Launch SWTOR
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => void saveGamePath()}>
                    Save path
                  </Button>
                </div>
                {configMessage ? <p className="text-sm text-muted-foreground">{configMessage}</p> : null}
                <p className="text-sm text-muted-foreground">
                  {payload.gamePath ? `SWTOR: ${payload.gamePath}` : "SWTOR was not found. Paste its folder above."}
                </p>
                <p className="text-sm text-muted-foreground">
                  {payload.logDir ? `Combat log: ${payload.logDir}` : "No combat log folder found."}
                </p>
                {payload.file ? <p className="truncate text-xs text-muted-foreground">{payload.file}</p> : null}
                <p className="text-xs text-muted-foreground">
                  {update?.latest
                    ? update.updateAvailable
                      ? `Version ${update.current}. ${update.latest} can be installed from the banner above.`
                      : `Version ${update.current} is up to date.`
                    : "Holocom checks for updates at launch."}
                </p>
              </CardContent>
            </Card>
          ) : null}

          {payload?.mode === "demo" ? (
            <Button type="button" variant="secondary" onClick={() => setCursor(1)}>
              Restart the demo
            </Button>
          ) : null}
        </div>
      </section>
    </main>
  );
}

function Notice({ title, detail }: { title: string; detail: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{detail}</CardDescription>
      </CardHeader>
    </Card>
  );
}

function Status({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-card/70 px-4 py-3 ring-1 ring-foreground/10">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={ok ? "text-sm text-amber-100" : "text-sm text-muted-foreground"}>{value}</span>
    </div>
  );
}

let gameIconsReady: Promise<boolean> | null = null;

function iconsFromGame(): Promise<boolean> {
  gameIconsReady ??= fetch("/api/game-icon?ready=1")
    .then((response) => response.json() as Promise<{ ready?: boolean }>)
    .then((data) => Boolean(data.ready))
    .catch(() => false);
  return gameIconsReady;
}

function GameIcon({ name, alt, className }: { name: string; alt: string; className: string }) {
  const fallback = iconPath(name);
  const [src, setSrc] = useState(fallback);

  useEffect(() => {
    let cancelled = false;
    const gameIcon = `/api/game-icon?name=${encodeURIComponent(name)}`;
    void iconsFromGame().then((ready) => {
      if (!ready || cancelled) return;
      return fetch(gameIcon).then((response) => {
        if (!cancelled && response.ok) setSrc(gameIcon);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [name]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} />
  );
}

function Fact({
  label,
  value,
  empty = "—",
  icon = null,
}: {
  label: string;
  value: string | null;
  empty?: string;
  icon?: string | null;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-card/70 px-3 py-2 ring-1 ring-foreground/10">
      {icon ? <GameIcon key={icon} name={icon} alt="" className="size-10 rounded-md object-contain" /> : null}
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate font-medium">{value || empty}</p>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/30 px-3 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-heading text-xl">{value}</p>
    </div>
  );
}
