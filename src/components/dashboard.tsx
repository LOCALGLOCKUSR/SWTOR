"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { DISCIPLINES, FACTION_LABEL, ROLE_LABEL } from "@/lib/catalog";
import { FACTION_LOGOS, STYLE_LOGOS, disciplineIcon, iconPath, slugify, styleIcon } from "@/lib/icons";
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
  gamePath?: string | null;
  gameRunning?: boolean;
  discordRunning?: boolean;
  discordConfigured?: boolean;
  discordShared?: boolean;
  discordClientId?: string | null;
  version?: string;
  discordAssets?: {
    folder: string;
    exported: number;
    total: number;
    uploaded: number;
    preparing: boolean;
    error: string | null;
  };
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
  const [gamePath, setGamePath] = useState("");
  const [folderMessage, setFolderMessage] = useState<string | null>(null);
  const [gameIcons, setGameIcons] = useState<boolean | null>(null);
  const [update, setUpdate] = useState<{ current: string; latest: string | null; updateAvailable: boolean } | null>(null);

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
    let cancelled = false;
    void iconsFromGame().then((ready) => {
      if (!cancelled) setGameIcons(ready);
    });
    return () => {
      cancelled = true;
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
  const largeName = disciplineIcon(state.discipline, state.style);
  const smallName = state.dead ? "dead" : state.faction ?? state.role ?? "idle";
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
          {payload?.version ? <Badge variant="outline">Version {payload.version}</Badge> : null}
          {update?.updateAvailable ? <Badge>Mise à jour {update.latest} au prochain lancement</Badge> : null}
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
                <GameIcon key={largeName} name={largeName} alt={state.discipline ?? state.style ?? "Style inconnu"} className="size-20 object-contain" />
                <GameIcon key={smallName} name={smallName} alt="" className="absolute -right-1 -bottom-1 size-7 rounded-full bg-[#111214] object-contain ring-2 ring-[#1e1f22]" />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm text-[#b5bac1]">Joue à Holocom</p>
                <p className="truncate font-medium" title={activity.details}>{activity.details}</p>
                <p className="truncate text-sm text-[#dbdee1]" title={activity.state}>{activity.state}</p>
                <p className="text-sm text-[#b5bac1]">{elapsed(startedAt, now)} écoulées</p>
              </div>
            </div>
            {payload?.mode === "live" ? (
              <p className="text-xs text-[#b5bac1]">
                {payload.discordShared || (payload.discordAssets && payload.discordAssets.uploaded >= payload.discordAssets.total)
                  ? "Discord affiche les logos de l’application Holocom."
                  : "Discord affiche pour l’instant les emblèmes Holocom. Les logos du jeu apparaissent après leur ajout unique à l’application Discord Holocom."}
              </p>
            ) : null}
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
              <Fact label="Style de combat" value={state.style} icon={state.style ? styleIcon(state.style) : null} />
              <Fact label="Discipline" value={state.discipline} icon={state.discipline ? largeName : null} />
              <Fact label="Rôle" value={state.role ? ROLE_LABEL[state.role] : null} icon={state.role} />
              <Fact label="Faction" value={state.faction ? FACTION_LABEL[state.faction] : null} empty="Pas encore confirmée" icon={state.faction} />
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
            <CardTitle>Configuration</CardTitle>
            <CardDescription>
              Holocom se lance avec le jeu et se ferme quand SWTOR se ferme. Il ne démarre pas avec Windows.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Dans SWTOR, active le journal de combat dans un fichier.</li>
              <li>Lance le jeu avec le raccourci Jouer a SWTOR.</li>
              <li>Discord doit être ouvert.</li>
            </ol>
            {payload.discordShared ? (
              <p className="text-sm text-muted-foreground">Tout le monde utilise la même présence Discord Holocom. Aucun identifiant à coller.</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {payload.discordConfigured
                  ? "L’identifiant Discord déjà enregistré sur ce PC est réutilisé."
                  : "Colle une fois l’Application ID de Holocom, puis enregistre. Les autres joueurs pourront utiliser le même identifiant."}
              </p>
            )}
            {payload.discordShared ? null : (
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                  inputMode="numeric"
                  placeholder="Identifiant d'application Discord"
                  className="h-9 min-w-0 flex-1 rounded-md border border-input bg-transparent px-3 text-sm"
                />
                <Button
                  type="button"
                  onClick={async () => {
                    const response = await fetch("/api/config", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify(gamePath.trim() ? { discordClientId: clientId, gamePath } : { discordClientId: clientId }),
                    });
                    const data = (await response.json()) as { error?: string };
                    setConfigMessage(response.ok ? "Configuration enregistrée." : data.error ?? "Enregistrement impossible.");
                  }}
                >
                  Enregistrer
                </Button>
              </div>
            )}
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                value={gamePath}
                onChange={(event) => setGamePath(event.target.value)}
                placeholder={payload.gamePath ?? "Chemin de swtor.exe"}
                className="h-9 min-w-0 flex-1 rounded-md border border-input bg-transparent px-3 text-sm"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={async () => {
                  if (gamePath.trim()) {
                    const saved = await fetch("/api/config", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ gamePath }),
                    });
                    if (!saved.ok) {
                      const data = (await saved.json()) as { error?: string };
                      setConfigMessage(data.error ?? "Chemin du jeu impossible à enregistrer.");
                      return;
                    }
                  }
                  const response = await fetch("/api/launch", { method: "POST" });
                  const data = (await response.json()) as { error?: string };
                  setConfigMessage(response.ok ? "SWTOR est lancé." : data.error ?? "Lancement impossible.");
                }}
              >
                Lancer SWTOR
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={async () => {
                  const response = await fetch("/api/config", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ gamePath }),
                  });
                  const data = (await response.json()) as { error?: string };
                  setConfigMessage(response.ok ? "Chemin du jeu enregistré." : data.error ?? "Enregistrement impossible.");
                }}
              >
                Enregistrer le chemin
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Jeu {payload.gameRunning ? "lancé" : "fermé"} · Discord {payload.discordRunning ? "ouvert" : "fermé"}
              {payload.discordShared ? " · présence Holocom commune" : payload.discordConfigured ? " · identifiant enregistré" : ""}
            </p>
            {configMessage ? <p className="text-sm text-muted-foreground">{configMessage}</p> : null}
            <div className="space-y-2 rounded-lg bg-muted/40 p-3">
              <p className="text-sm font-medium">Logos du jeu sur Discord</p>
              <p className="text-sm text-muted-foreground">
                {payload.discordShared
                  ? "Les logos de faction, de style et de discipline sont déjà sur l’application Discord Holocom. Tout le monde voit les mêmes images."
                  : "Discord ne peut pas lire les fichiers de ton PC. Holocom prépare les logos extraits de SWTOR. Une fois ajoutés à l’application Discord utilisée par Holocom, la carte peut les afficher."}
              </p>
              {payload.discordShared ? null : (
                <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                  <li>Ouvre le dossier préparé par Holocom.</li>
                  <li>
                    Dans le portail développeur, ouvre Rich Presence, puis Art Assets, et clique sur Add Image(s).
                  </li>
                  <li>Sélectionne tous les PNG du dossier, puis enregistre. Les noms de fichiers deviennent les clés.</li>
                </ol>
              )}
              {payload.discordShared ? null : (
                <p className="text-sm text-muted-foreground">
                  {payload.discordAssets?.error
                    ? payload.discordAssets.error
                    : payload.discordAssets?.preparing
                      ? "Préparation des logos du jeu…"
                      : `${payload.discordAssets?.exported ?? 0} / ${payload.discordAssets?.total ?? 0} images prêtes · ${payload.discordAssets?.uploaded ?? 0} reconnues par Discord`}
                </p>
              )}
              {payload.discordShared ? null : (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={async () => {
                      const response = await fetch("/api/discord-assets", { method: "POST" });
                      const data = (await response.json()) as {
                        error?: string;
                        folder?: string;
                        exported?: number;
                        total?: number;
                      };
                      if (!response.ok) {
                        setFolderMessage(data.error ?? "Ouverture impossible.");
                        return;
                      }
                      if ((data.exported ?? 0) > 0) {
                        setFolderMessage(`${data.exported} / ${data.total} images sont dans ${data.folder}`);
                        return;
                      }
                      setFolderMessage(`Aucun logo n'est encore prêt dans ${data.folder}`);
                    }}
                  >
                    Ouvrir le dossier des logos
                  </Button>
                  {payload.discordClientId ? (
                    <a
                      href={`https://discord.com/developers/applications/${payload.discordClientId}/rich-presence/assets`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center justify-center rounded-md border border-input px-3 text-sm"
                    >
                      Ouvrir Art Assets
                    </a>
                  ) : null}
                </div>
              )}
              {folderMessage && !payload.discordShared ? <p className="text-sm text-muted-foreground">{folderMessage}</p> : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Logos</CardTitle>
          <CardDescription>
            {gameIcons
              ? "Icônes lues dans ton installation de SWTOR : factions, styles de combat, disciplines et rôles."
              : "Sur ton PC, Holocom lit ces icônes dans ton installation de SWTOR. Ici, le jeu est absent, donc les emblèmes Holocom restent affichés."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap gap-3">
            {FACTION_LOGOS.map((logo) => (
              <figure key={logo.slug} className="w-20 text-center">
                <GameIcon key={logo.slug} name={logo.slug} alt={logo.name} className="size-20 rounded-lg object-contain" />
                <figcaption className="mt-1 text-xs">{logo.name}</figcaption>
              </figure>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
            {STYLE_LOGOS.map((logo) => (
              <figure key={logo.slug} className="text-center">
                <GameIcon key={logo.slug} name={logo.slug} alt={logo.name} className="aspect-square w-full rounded-lg object-contain" />
                <figcaption className="mt-1 text-[11px] leading-tight">{logo.name}</figcaption>
              </figure>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
            {DISCIPLINES.map((discipline) => {
              const slug = `discipline-${slugify(discipline.name)}`;
              return (
                <figure key={slug} className="text-center">
                  <GameIcon key={slug} name={slug} alt={discipline.name} className="aspect-square w-full rounded-lg object-contain" />
                  <figcaption className="mt-1 text-[11px] leading-tight">{discipline.name}</figcaption>
                </figure>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardHeader className="min-w-0">
          <CardTitle>Sur ton PC</CardTitle>
          <CardDescription className="max-w-full space-y-2">
            <span className="block">
              {payload?.mode === "live"
                ? "Holocom se met à jour au prochain lancement. Pour une première installation, télécharge Holocom-Setup.exe depuis la dernière release GitHub."
                : "Installation Windows : télécharge Holocom-Setup.exe, ou lance cette commande dans PowerShell."}
            </span>
            {payload?.mode === "live" ? (
              <a
                href="https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest"
                target="_blank"
                rel="noreferrer"
                className="block max-w-full break-all rounded-md bg-muted px-2 py-1 text-xs text-foreground underline"
              >
                Ouvrir la dernière release
              </a>
            ) : (
              <code className="block max-w-full whitespace-pre-wrap break-all rounded-md bg-muted px-2 py-1 text-xs text-foreground">
                irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex
              </code>
            )}
            <span className="block">Dans le jeu : Préférences, Journal de combat, Activer le journal de combat dans un fichier.</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          {payload?.mode === "demo" ? (
            <Button
              type="button"
              onClick={() => setCursor(1)}
              variant="secondary"
            >
              Relancer la démonstration
            </Button>
          ) : null}
          {payload?.logDir ? <p className="text-sm text-muted-foreground">Dossier surveillé : {payload.logDir}</p> : null}
          {update?.latest ? (
            <p className="text-sm text-muted-foreground">
              Version installée {update.current}
              {update.updateAvailable ? ` · ${update.latest} disponible au prochain lancement` : " · à jour"}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </main>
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
      if (!ready) return;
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
    <div className="flex items-center gap-3 rounded-lg bg-muted/40 px-3 py-2">
      {icon ? <GameIcon key={icon} name={icon} alt="" className="size-10 rounded-md object-contain" /> : null}
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-medium">{value || empty}</p>
      </div>
    </div>
  );
}
