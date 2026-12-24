"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FACTION_LABEL, ROLE_LABEL } from "@/lib/catalog";
import { disciplineIcon, iconPath, styleIcon } from "@/lib/icons";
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

function formatNumber(value: number): string {
  return new Intl.NumberFormat("fr-FR").format(value);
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
  const [update, setUpdate] = useState<{ current: string; latest: string | null; updateAvailable: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/state", { cache: "no-store" });
        if (!response.ok) throw new Error("Holocom ne répond pas.");
        const data = (await response.json()) as ApiPayload;
        if (!cancelled) {
          setPayload(data);
          setLoadError(null);
        }
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Chargement impossible.");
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
    void fetch("/api/update", { cache: "no-store" })
      .then((response) => response.json() as Promise<{ current: string; latest: string | null; updateAvailable: boolean }>)
      .then((data) => {
        if (!cancelled) setUpdate(data);
      })
      .catch(() => {
        if (!cancelled) setUpdate(null);
      });
    return () => {
      cancelled = true;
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

  async function saveGamePath(): Promise<boolean> {
    const nextPath = gamePath.trim();
    if (!nextPath) {
      setConfigMessage("Indique le chemin de swtor.exe.");
      return false;
    }
    const response = await fetch("/api/config", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ gamePath: nextPath }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setConfigMessage(data.error ?? "Enregistrement impossible.");
      return false;
    }
    setConfigMessage("Chemin du jeu enregistré.");
    return true;
  }

  async function launchGame() {
    if (gamePath.trim() && !(await saveGamePath())) return;
    const response = await fetch("/api/launch", { method: "POST" });
    const data = (await response.json()) as { error?: string };
    setConfigMessage(response.ok ? "SWTOR est lancé." : (data.error ?? "Lancement impossible."));
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-5 md:px-8 md:py-8">
      <header className="flex flex-col gap-4 border-b border-amber-200/15 pb-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/holocom.png" alt="" className="size-14 rounded-2xl ring-1 ring-amber-200/30" />
          <div>
            <p className="text-[11px] tracking-[0.32em] text-amber-200/80 uppercase">Holocom</p>
            <h1 className="font-heading text-2xl text-balance md:text-3xl">Présence SWTOR</h1>
            <p className="text-sm text-muted-foreground">Journal de combat, fiche en direct, carte Discord.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">{live ? "En direct" : payload ? "Démonstration" : "Chargement"}</Badge>
          {payload?.version ? <Badge variant="outline">Version {payload.version}</Badge> : null}
          {update?.updateAvailable ? <Badge>Mise à jour {update.latest}</Badge> : null}
        </div>
      </header>

      {loadError ? (
        <Notice title="Holocom ne répond pas" detail={loadError} />
      ) : null}

      {!payload && !loadError ? <Notice title="Holocom démarre" detail="Lecture de l’état en cours." /> : null}

      {payload?.mode === "demo" ? (
        <Notice
          title="Session d’exemple"
          detail="Cette page rejoue un journal fictif. Sur ton PC, Holocom lit le vrai journal de combat."
        />
      ) : null}

      {live ? (
        <section className="grid gap-3 sm:grid-cols-3">
          <Status label="SWTOR" value={payload.gameRunning ? "Lancé" : "Fermé"} ok={Boolean(payload.gameRunning)} />
          <Status label="Discord" value={payload.discordRunning ? "Ouvert" : "Fermé"} ok={Boolean(payload.discordRunning)} />
          <Status
            label="Présence"
            value={payload.discord.connected ? "Envoyée" : payload.discord.detail}
            ok={payload.discord.connected}
          />
        </section>
      ) : null}

      {waiting ? (
        <Notice
          title="En attente d’une entrée en jeu"
          detail={payload?.error ?? "Active le journal de combat, puis entre dans le monde avec un personnage."}
        />
      ) : null}

      {live && payload.error && state.characterName ? <Notice title="Lecture du journal" detail={payload.error} /> : null}

      <section className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
        <div className="grid gap-5">
          <Card className="bg-card/80">
            <CardContent className="flex flex-col gap-5 pt-1 sm:flex-row sm:items-center">
              <div className="relative size-24 shrink-0">
                <GameIcon
                  key={largeName}
                  name={largeName}
                  alt={state.discipline ?? state.style ?? "Style inconnu"}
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
                  {state.inCombat ? "En combat" : state.dead ? "À terre" : state.characterName ? "En jeu" : "En attente"}
                </p>
                <h2 className="truncate font-heading text-3xl">{state.characterName ?? "Aucun personnage"}</h2>
                <p className="truncate text-sm text-muted-foreground">
                  {[state.style, state.discipline, state.role ? ROLE_LABEL[state.role] : null].filter(Boolean).join(" · ") ||
                    "Style et discipline dès la première ligne du journal"}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {[state.area, state.server, state.faction ? FACTION_LABEL[state.faction] : null].filter(Boolean).join(" · ") ||
                    "Zone et serveur après l’entrée dans le monde"}
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            <Fact label="Zone" value={state.area} />
            <Fact label="Serveur" value={state.server} />
            <Fact label="Difficulté" value={state.difficulty} />
            <Fact label="Style de combat" value={state.style} icon={state.style ? styleIcon(state.style) : null} />
            <Fact label="Discipline" value={state.discipline} icon={state.discipline ? largeName : null} />
            <Fact label="Rôle" value={state.role ? ROLE_LABEL[state.role] : null} icon={state.role} />
            <Fact label="Faction" value={state.faction ? FACTION_LABEL[state.faction] : null} empty="Pas encore confirmée" icon={state.faction} />
            <Fact label="Histoire d’origine" value={state.origin} empty="Pas encore confirmée" />
            <Fact label="Compagnon" value={state.companion} />
            <Fact label="Cible" value={state.target} />
            <Fact label="Points de vie" value={healthLabel(state)} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Combat</CardTitle>
              <CardDescription>
                {state.inCombat ? "Combat en cours" : state.fight.startedAt ? "Dernier combat" : "Aucun combat lu pour l’instant"}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <Stat label="DPS" value={formatNumber(dps)} />
              <Stat label="Soins / s" value={formatNumber(hps)} />
              <Stat label="Dégâts" value={formatNumber(state.fight.damage)} />
              <Stat label="Soins" value={formatNumber(state.fight.healing)} />
              <Stat label="Dégâts reçus" value={formatNumber(state.fight.taken)} />
              <Stat label="Plus gros coup" value={formatNumber(state.fight.biggestHit)} />
              <Stat label="Critiques" value={state.fight.hits ? `${Math.round((state.fight.crits / state.fight.hits) * 100)} %` : "—"} />
              <Stat label="Morts" value={String(state.deaths)} />
              <Stat label="Dégâts de session" value={formatNumber(state.sessionDamage)} />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-5">
          <Card className="bg-[#1e1f22] text-[#f2f3f5] ring-white/10">
            <CardHeader>
              <CardDescription className="text-[#b5bac1]">Carte Discord</CardDescription>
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
                  <p className="truncate text-sm text-[#b5bac1]">Joue à Holocom</p>
                  <p className="truncate font-medium" title={activity.details}>
                    {activity.details}
                  </p>
                  <p className="truncate text-sm text-[#dbdee1]" title={activity.state}>
                    {activity.state}
                  </p>
                  <p className="text-sm text-[#b5bac1]">{elapsed(startedAt, now)} écoulées</p>
                </div>
              </div>
              <dl className="grid gap-2 text-sm">
                <div>
                  <dt className="text-[#b5bac1]">Grande image</dt>
                  <dd>{activity.largeText}</dd>
                </div>
                <div>
                  <dt className="text-[#b5bac1]">Petite image</dt>
                  <dd>{activity.smallText || "—"}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {live ? (
            <Card>
              <CardHeader>
                <CardTitle>Jeu</CardTitle>
                <CardDescription>
                  Holocom se lance avec SWTOR et se ferme quand le jeu se ferme. Il ne démarre pas avec Windows.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3">
                <Input
                  value={gamePath}
                  onChange={(event) => setGamePath(event.target.value)}
                  placeholder={payload.gamePath ?? "Chemin de swtor.exe"}
                  aria-label="Chemin de swtor.exe"
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button type="button" onClick={() => void launchGame()}>
                    Lancer SWTOR
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => void saveGamePath()}>
                    Enregistrer le chemin
                  </Button>
                </div>
                {configMessage ? <p className="text-sm text-muted-foreground">{configMessage}</p> : null}
                <p className="text-sm text-muted-foreground">
                  {payload.logDir ? `Journal : ${payload.logDir}` : "Aucun dossier de journal trouvé."}
                </p>
                {payload.file ? <p className="truncate text-xs text-muted-foreground">{payload.file}</p> : null}
                <p className="text-xs text-muted-foreground">
                  {update?.latest
                    ? update.updateAvailable
                      ? `Version ${update.current}. La ${update.latest} s’installe au prochain lancement.`
                      : `Version ${update.current}, à jour.`
                    : "La mise à jour est vérifiée au lancement."}
                </p>
              </CardContent>
            </Card>
          ) : null}

          {payload?.mode === "demo" ? (
            <Button type="button" variant="secondary" onClick={() => setCursor(1)}>
              Relancer la démonstration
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
