"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { FACTION_LABEL, ROLE_LABEL } from "@/lib/catalog";
import { iconPath, styleIcon } from "@/lib/icons";
import { buildActivity, healthLabel } from "@/lib/presence";
import { SAMPLE_LINES } from "@/lib/sample-log";
import { applyLog, emptySession, fightSeconds, perSecond, type SessionState } from "@/lib/session";

type ApiPayload = {
  mode: "demo" | "live";
  lines?: string[];
  state?: SessionState;
  error?: string | null;
  file?: string | null;
  logDir?: string;
  discordConfigured?: boolean;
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
  const [clientId, setClientId] = useState("");
  const [configMessage, setConfigMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/state", { cache: "no-store" });
        if (!response.ok) throw new Error("Lecture de l'état impossible");
        const data = (await response.json()) as ApiPayload;
        if (!cancelled) {
          setPayload(data);
          setLoadError(null);
        }
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Erreur de chargement");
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
  const largeIcon = iconPath(styleIcon(state.style));
  const smallIcon = iconPath(state.dead ? "dead" : state.inCombat ? "combat" : state.faction ?? "idle");
  const seconds = fightSeconds(state);
  const dps = perSecond(state.fight.damage, seconds);
  const hps = perSecond(state.fight.healing, seconds);
  const waiting = payload?.mode === "live" && !state.characterName;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-8 md:py-10">
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <p className="text-xs tracking-[0.28em] text-amber-200/80 uppercase">Holocom</p>
          <h1 className="font-heading text-3xl text-balance md:text-4xl">Présence SWTOR, lue dans le journal de combat</h1>
          <p className="max-w-2xl text-sm text-muted-foreground md:text-base">
            Le jeu écrit le personnage, le serveur, la zone, le style et la discipline. La carte Discord reprend ces lignes. La faction et l&apos;histoire d&apos;origine n&apos;apparaissent qu&apos;après un signal certain.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">{payload?.mode === "live" ? "Écoute locale" : "Démonstration"}</Badge>
          <Badge variant={payload?.discord.connected ? "default" : "outline"}>{payload?.discord.detail ?? "Chargement"}</Badge>
        </div>
      </header>

      {loadError ? (
        <Card>
          <CardHeader>
            <CardTitle>Le tableau de bord ne répond pas</CardTitle>
            <CardDescription>{loadError}</CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {payload?.mode === "demo" ? (
        <Card>
          <CardHeader>
            <CardTitle>Session d&apos;exemple</CardTitle>
            <CardDescription>
              Cette page rejoue un journal fictif pour montrer la carte. Sur ton PC, Holocom lit le vrai journal de combat et met Discord à jour.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {waiting ? (
        <Card>
          <CardHeader>
            <CardTitle>En attente d&apos;une entrée en jeu</CardTitle>
            <CardDescription>
              {payload?.error ?? "Active le journal de combat, puis entre dans le monde avec un personnage."}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <section className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Card className="bg-[#1e1f22] text-[#f2f3f5] ring-white/10">
          <CardHeader>
            <CardDescription className="text-[#b5bac1]">Aperçu de la carte Discord</CardDescription>
            <CardTitle className="text-[#f2f3f5]">Joue à Holocom</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-4">
              <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-[#111214]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={largeIcon} alt={state.style ?? "Style inconnu"} className="size-20 object-cover" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={smallIcon} alt="" className="absolute -right-1 -bottom-1 size-7 rounded-full ring-2 ring-[#1e1f22]" />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm text-[#b5bac1]">Joue à Holocom</p>
                <p className="truncate font-medium" title={activity.details}>{activity.details}</p>
                <p className="truncate text-sm text-[#dbdee1]" title={activity.state}>{activity.state}</p>
                <p className="text-sm text-[#b5bac1]">{elapsed(startedAt, now)} écoulées</p>
              </div>
            </div>
            <Separator className="bg-white/10" />
            <dl className="grid gap-2 text-sm">
              <div>
                <dt className="text-[#b5bac1]">Infobulle de la grande image</dt>
                <dd>{activity.largeText}</dd>
              </div>
              <div>
                <dt className="text-[#b5bac1]">Infobulle de la petite image</dt>
                <dd>{activity.smallText}</dd>
              </div>
            </dl>
            <p className="text-xs text-[#949ba4]" suppressHydrationWarning>
              {now ? `Mis à jour à ${new Date(now).toLocaleTimeString("fr-FR")}` : "Mise à jour en cours"}
            </p>
          </CardContent>
        </Card>

        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Fiche live</CardTitle>
              <CardDescription>Tout ce que le journal permet d&apos;affirmer.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <Fact label="Personnage" value={state.characterName} />
              <Fact label="Serveur" value={state.server} />
              <Fact label="Zone" value={state.area} />
              <Fact label="Difficulté" value={state.difficulty} />
              <Fact label="Style de combat" value={state.style} />
              <Fact label="Discipline" value={state.discipline} />
              <Fact label="Rôle" value={state.role ? ROLE_LABEL[state.role] : null} />
              <Fact label="Faction" value={state.faction ? FACTION_LABEL[state.faction] : null} empty="Pas encore confirmée" />
              <Fact label="Histoire d'origine" value={state.origin} empty="Pas encore confirmée" />
              <Fact label="Compagnon" value={state.companion} />
              <Fact label="Cible" value={state.target} />
              <Fact label="Points de vie" value={healthLabel(state)} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Combat en cours ou dernier combat</CardTitle>
              <CardDescription>
                {state.inCombat ? "Combat en cours" : state.dead ? "Personnage à terre" : "Hors combat"}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <Fact label="DPS" value={formatNumber(dps)} />
              <Fact label="Soins / s" value={formatNumber(hps)} />
              <Fact label="Dégâts" value={formatNumber(state.fight.damage)} />
              <Fact label="Soins" value={formatNumber(state.fight.healing)} />
              <Fact label="Dégâts reçus" value={formatNumber(state.fight.taken)} />
              <Fact label="Plus gros coup" value={formatNumber(state.fight.biggestHit)} />
              <Fact label="Critiques" value={state.fight.hits ? `${Math.round((state.fight.crits / state.fight.hits) * 100)} %` : "—"} />
              <Fact label="Morts" value={String(state.deaths)} />
              <Fact label="Dégâts de session" value={formatNumber(state.sessionDamage)} />
            </CardContent>
          </Card>
        </div>
      </section>

      {payload?.mode === "live" ? (
        <Card>
          <CardHeader>
            <CardTitle>Discord</CardTitle>
            <CardDescription>
              {payload.discordConfigured
                ? "L'identifiant Discord est enregistré sur ce PC."
                : "Colle l'identifiant de ton application Discord. Il reste sur ce PC."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <input
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              inputMode="numeric"
              placeholder="Identifiant d'application"
              className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
            />
            <Button
              type="button"
              onClick={async () => {
                const response = await fetch("/api/config", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ discordClientId: clientId }),
                });
                const data = (await response.json()) as { error?: string };
                setConfigMessage(response.ok ? "Identifiant enregistré." : data.error ?? "Enregistrement impossible.");
              }}
            >
              Enregistrer
            </Button>
            {configMessage ? <p className="text-sm text-muted-foreground">{configMessage}</p> : null}
          </CardContent>
        </Card>
      ) : null}

      <Card className="min-w-0">
        <CardHeader className="min-w-0">
          <CardTitle>Sur ton PC</CardTitle>
          <CardDescription className="max-w-full space-y-2">
            <span className="block">Installation Windows, dans PowerShell :</span>
            <code className="block max-w-full whitespace-pre-wrap break-all rounded-md bg-muted px-2 py-1 text-xs text-foreground">
              irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex
            </code>
            <span className="block">Ensuite, dans le jeu : Préférences, Journal de combat, Activer le journal de combat dans un fichier.</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          <Button
            type="button"
            onClick={() => setCursor(1)}
            variant="secondary"
          >
            Relancer la démonstration
          </Button>
          {payload?.logDir ? <p className="text-sm text-muted-foreground">Dossier surveillé : {payload.logDir}</p> : null}
        </CardContent>
      </Card>
    </main>
  );
}

function Fact({ label, value, empty = "—" }: { label: string; value: string | null; empty?: string }) {
  return (
    <div className="rounded-lg bg-muted/40 px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium">{value || empty}</p>
    </div>
  );
}
