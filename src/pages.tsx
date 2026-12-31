import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { api, type Entry, type Status } from "./bridge";
import { Checks, type Shared } from "./checks";
import type { Key } from "./text";
import { Button, GameIcon, Panel, Switch, clock, join, number } from "./ui";

export function Home(shared: Shared) {
  const { snap, t } = shared;
  const { state } = snap;
  const health = state.health !== null && state.maxHealth ? Math.round((state.health / state.maxHealth) * 100) : null;
  const facts: [Key, string | null][] = [["area", join(state.area, state.difficulty) || null], ["server", state.server], ["origin", state.origin], ["companion", state.companion], ["target", state.target]];
  return (
    <div className="grid gap-5">
      <section className="flex items-center gap-6">
        <div className="hex h-32 w-32 shrink-0 bg-gold p-[3px]">
          <GameIcon name={snap.activity.largeIcon} snap={snap} className={`hex h-full w-full bg-hull ${snap.activity.largeIcon === "unknown" ? "object-contain p-7" : "object-cover"}`} />
        </div>
        <div className="min-w-0 flex-1">
          <p className={state.inCombat ? "text-gold" : state.dead ? "text-alert" : "text-mist"}>
            {t(state.inCombat ? "inCombat" : state.dead ? "defeated" : state.characterName && snap.gameRunning ? "inGame" : "lastSeen")}
          </p>
          <h1 className="truncate font-dial text-5xl leading-tight font-semibold">{state.characterName ?? t("noCharacter")}</h1>
          <p className="text-mist">{join(snap.styleLabel, snap.disciplineLabel) || t("enterWorld")}</p>
          {health !== null ? (
            <div className="mt-3 flex items-center gap-3">
              <div className="h-1.5 w-56 bg-seam"><div className="h-full bg-blue" style={{ width: `${health}%` }} /></div>
              <span className="dial text-sm">{health}%</span><span className="sr-only">{t("health")}</span>
            </div>
          ) : null}
        </div>
      </section>
      {state.characterName ? (
        <dl className="flex flex-wrap gap-x-10 gap-y-3 border-y border-seam py-4">
          {facts.filter(([, value]) => value).map(([key, value]) => (
            <div key={key}><dt className="text-sm text-mist">{t(key)}</dt><dd className="font-semibold">{value}</dd></div>
          ))}
        </dl>
      ) : null}
      <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
        <Checks {...shared} />
        <Panel title={t("discordCard")} aside={<span className="text-sm text-mist">{t("discordPreview")}</span>}>
          <div className="flex items-center gap-4">
            <div className="relative h-16 w-16 shrink-0">
              <GameIcon name={snap.activity.largeIcon} snap={snap} className="h-16 w-16 rounded-md bg-night object-cover" />
              <GameIcon name={snap.activity.smallIcon} snap={snap} className="absolute -right-1.5 -bottom-1.5 h-7 w-7 rounded-full border-2 border-hull bg-night object-cover" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold">Holocom</p>
              <p className="truncate" title={snap.activity.details}>{snap.activity.details}</p>
              <p className="truncate text-mist" title={snap.activity.state}>{snap.activity.state}</p>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Trace({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const points = values.map((value, index) => `${(index / Math.max(1, values.length - 1)) * 600},${84 - (value / max) * 78}`);
  if (values.length < 2) return <div className="h-[84px] border-b border-seam" />;
  return (
    <svg viewBox="0 0 600 84" preserveAspectRatio="none" className="h-[84px] w-full border-b border-seam" aria-hidden="true">
      <polygon points={`0,84 ${points.join(" ")} 600,84`} fill="var(--color-blue)" opacity=".16" />
      <polyline points={points.join(" ")} fill="none" stroke="var(--color-blue)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Combat({ snap, t, fail, trace, lang }: Shared & { trace: number[]; lang: string }) {
  const [list, setList] = useState<Entry[]>([]);
  const [asking, setAsking] = useState(false);
  const { fight, inCombat, role, deaths } = snap.state;
  useEffect(() => {
    api.fights().then(setList, fail);
  }, [inCombat, fail]);
  const heal = role === "heal";
  const stats: [Key, string][] = [
    [heal ? "dps" : "hps", number(heal ? snap.dps : snap.hps)], ["duration", clock(snap.fightSeconds)], ["damage", number(fight.damage)], ["healing", number(fight.healing)],
    ["taken", number(fight.taken)], ["crit", fight.hits ? `${Math.round((fight.crits / fight.hits) * 100)}%` : "0%"], ["biggest", number(fight.biggestHit)], ["deaths", String(deaths)],
  ];
  const date = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="grid gap-5">
      <section>
        <p className={inCombat ? "text-gold" : "text-mist"}>{t(inCombat ? "fightNow" : fight.startedAt ? "fightLast" : "noFight")}</p>
        <div className="grid items-end gap-6 sm:grid-cols-[auto_1fr]">
          <p className="dial min-w-52 text-7xl leading-none">{number(heal ? snap.hps : snap.dps)}<span className="ml-2 text-2xl text-mist">{t(heal ? "hps" : "dps")}</span></p>
          <Trace values={trace} />
        </div>
      </section>
      <dl className="grid grid-cols-4 gap-px bg-seam">
        {stats.map(([key, value]) => (
          <div key={key} className="bg-hull px-4 py-3"><dt className="text-sm text-mist">{t(key)}</dt><dd className="dial text-2xl">{value}</dd></div>
        ))}
      </dl>
      <Panel
        title={t("history")}
        aside={list.length ? (
          asking ? (
            <span className="flex items-center gap-2">
              {t("confirmClear")}
              <Button onClick={() => api.clearFights().then(() => (setList([]), setAsking(false)), fail)}>{t("clear")}</Button>
              <Button onClick={() => setAsking(false)}>{t("cancel")}</Button>
            </span>
          ) : <Button onClick={() => setAsking(true)}>{t("clear")}</Button>
        ) : null}
      >
        {list.length ? (
          <table className="w-full text-left tabular-nums">
            <thead className="text-sm text-mist">
              <tr>{(["when", "area", "duration", "dps", "hps", "taken"] as Key[]).map((key, i) => <th key={key} className={`pb-2 font-normal ${i > 1 ? "text-right" : ""}`}>{t(key)}</th>)}</tr>
            </thead>
            <tbody>
              {list.map((item) => (
                <tr key={`${item.ended}-${item.damage}`} className="border-t border-seam">
                  <td className="py-2 pr-4 whitespace-nowrap">{date.format(item.ended)}</td>
                  <td className="max-w-52 truncate pr-4">{item.area}</td>
                  <td className="text-right">{clock(item.seconds)}</td>
                  <td className={`text-right ${item.role === "heal" ? "text-mist" : "font-semibold"}`}>{number(item.damage / item.seconds)}</td>
                  <td className={`text-right ${item.role === "heal" ? "font-semibold" : "text-mist"}`}>{number(item.healing / item.seconds)}</td>
                  <td className="text-right text-mist">{number(item.taken)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-mist">{t("historyEmpty")}</p>}
      </Panel>
    </div>
  );
}

export function CopyButton({ label, done, get, fail }: { label: string; done: string; get: () => string | Promise<string>; fail: (error: unknown) => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return <Button onClick={async () => { try { await navigator.clipboard.writeText(await get()); setCopied(true); } catch (error) { fail(error); } }}>{copied ? done : label}</Button>;
}

const KEYS: Record<string, string> = { " ": "Space", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right" };
/** Reads a shortcut from the keyboard. At least one of Ctrl, Alt or Shift is needed, except for F keys. */
function readShortcut(event: KeyboardEvent): string | null {
  const code = /^(Key|Digit)(.)$/.exec(event.code)?.[2];
  const key = code ?? KEYS[event.key] ?? event.key;
  if (["Control", "Shift", "Alt", "AltGraph", "Meta", "Dead", "Tab"].includes(key)) return null;
  const parts = [event.ctrlKey && "Ctrl", event.altKey && "Alt", event.shiftKey && "Shift"].filter(Boolean);
  return parts.length || /^F\d+$/.test(key) ? [...parts, key].join("+") : null;
}

function Shortcut({ config, t, save, status }: Shared & { status: Status | null }) {
  const [listening, setListening] = useState(false);
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <div><p className="font-semibold">{t("shortcut")}</p><p className="text-sm text-mist">{t("shortcutHelp")}</p></div>
        <button
          type="button"
          className={`h-10 min-w-48 rounded-sm border px-4 font-semibold ${listening ? "border-gold text-gold" : "border-seam"}`}
          onClick={() => setListening(true)}
          onBlur={() => setListening(false)}
          onKeyDown={(event) => {
            if (!listening) return;
            event.preventDefault();
            if (event.key === "Escape") return setListening(false);
            const shortcut = readShortcut(event);
            if (!shortcut) return;
            setListening(false);
            void save({ sayShortcut: shortcut });
          }}
        >
          {listening ? t("shortcutPress") : config.sayShortcut}
        </button>
      </div>
      {status?.shortcutError ? <p className="mt-2 text-alert">{t("shortcutTaken")}</p> : null}
    </div>
  );
}

export function Stream(shared: Shared & { status: Status | null }) {
  const { t, fail, status } = shared;
  const [text, setText] = useState("");
  const [shown, setShown] = useState(false);
  const url = status?.overlayUrl ?? "";
  return (
    <div className="grid gap-5">
      {status?.serverError ? <p role="alert" className="border-l-3 border-alert bg-hull px-5 py-3">{t("serverError")}</p> : null}
      <Panel title={t("overlay")}>
        <p className="mb-3 text-mist">{t("overlayHelp")}</p>
        <div className="flex gap-2">
          <input readOnly value={url} aria-label={t("overlay")} className="field" onFocus={(event) => event.target.select()} />
          <CopyButton label={t("copy")} done={t("copied")} get={() => url} fail={fail} />
        </div>
        {url && !status?.serverError ? (
          <div className="relative mt-4 aspect-video w-full max-w-xl overflow-hidden border border-seam bg-[repeating-conic-gradient(#0d2236_0_25%,#0a1b2c_0_50%)] bg-[length:24px_24px]">
            <iframe src={url} title={t("overlay")} className="pointer-events-none absolute top-0 left-0 h-[1080px] w-[1920px] origin-top-left scale-[.3]" />
          </div>
        ) : null}
        <p className="mt-3 text-sm text-mist">{t("overlayOwn")}</p>
      </Panel>
      <Panel title={t("reply")}>
        <p className="mb-3 text-mist">{t("replyHelp")}</p>
        <form
          className="mb-5 flex gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            try {
              if (!(await api.say(text))) return;
              setText("");
              setShown(true);
              setTimeout(() => setShown(false), 2500);
            } catch (error) {
              fail(error);
            }
          }}
        >
          <input value={text} maxLength={170} onChange={(event) => setText(event.target.value)} placeholder={t("replyPlaceholder")} aria-label={t("reply")} className="field" />
          <Button main type="submit">{t(shown ? "sent" : "send")}</Button>
        </form>
        <Shortcut {...shared} />
      </Panel>
    </div>
  );
}

function Folder({ label, found, chosen, field, t, save, fail }: Shared & { label: string; found: string | null; chosen: boolean; field: "gamePath" | "logDir" }) {
  const change = async () => {
    try {
      const folder = await api.pickFolder();
      if (folder) await save({ [field]: folder });
    } catch (error) {
      fail(error);
    }
  };
  return (
    <div className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p>{label}{found && !chosen ? <span className="ml-2 text-sm text-mist">{t("automatic")}</span> : null}</p>
        <p className={`truncate text-sm ${found ? "text-mist" : "text-alert"}`} title={found ?? undefined}>{found ?? t(field === "gamePath" ? "gameMissing" : "noLogFolder")}</p>
      </div>
      {chosen ? <Button onClick={() => void save({ [field]: null })}>{t("auto")}</Button> : null}
      <Button onClick={change}>{t("choose")}</Button>
    </div>
  );
}

function Password({ config, t, save, fail }: Shared) {
  const [saved, setSaved] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const read = () => api.hasPassword().then(setSaved, fail);
  useEffect(() => void read(), []);
  return (
    <Panel title={t("launcher")}>
      <p>{t("launcherHelp")}</p>
      <p className="mb-3 text-sm text-mist">{t("launcherSafety")}</p>
      {saved ? (
        <>
          <div className="flex items-center justify-between gap-4 py-2">
            {t("passwordSaved")}
            <Button onClick={() => void api.forgetPassword().then(read, fail)}>{t("forget")}</Button>
          </div>
          <Switch label={t("loginSubmit")} on={config.loginSubmit} change={(loginSubmit) => void save({ loginSubmit })} />
        </>
      ) : saved === false ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const password = text;
            setText("");
            if (password) void api.savePassword(password).then(read, fail);
          }}
        >
          <input type="password" autoComplete="off" value={text} maxLength={128} onChange={(event) => setText(event.target.value)} placeholder={t("password")} aria-label={t("password")} className="field" />
          <Button type="submit">{t("save")}</Button>
        </form>
      ) : null}
    </Panel>
  );
}

export function Settings(shared: Shared & { status: Status | null }) {
  const { snap, config, t, save, fail, status } = shared;
  const update = status?.update;
  return (
    <div className="grid gap-5">
      <Panel title="SWTOR">
        <Folder {...shared} label={t("gameFolder")} found={snap.gamePath} chosen={Boolean(config.gamePath)} field="gamePath" />
        <Folder {...shared} label={t("logFolder")} found={snap.logDir} chosen={Boolean(config.logDir)} field="logDir" />
      </Panel>
      <Password {...shared} />
      <Panel title="Holocom">
        <label className="flex items-center justify-between gap-4 py-2">
          {t("language")}
          <select value={config.language ?? ""} onChange={(event) => void save({ language: event.target.value || null })} className="field !w-48">
            <option value="">{t("system")}</option><option value="en">English</option><option value="fr">Français</option>
          </select>
        </label>
        <Switch label={t("discordCardOn")} on={config.discord} change={(discord) => void save({ discord })} />
        <Switch label={t("closeWithGame")} on={config.closeWithGame} change={(closeWithGame) => void save({ closeWithGame })} />
      </Panel>
      <Panel title={t("updates")}>
        <Row text={`${t("version")} ${snap.version}`} help={update ? join(t(`update_${update.state}`), update.version, update.state === "downloading" ? `${update.percent}%` : null) : ""}>
          {update && update.state !== "disabled" ? <Button onClick={() => void api.checkUpdate()}>{t("check")}</Button> : null}
        </Row>
      </Panel>
      <Panel title={t("help")}>
        <Row text={t("copyReport")} help={t("reportHelp")}><CopyButton label={t("copy")} done={t("copied")} get={api.diagnostics} fail={fail} /></Row>
        <div className="mt-3 flex gap-2"><Button onClick={() => void api.project()}>{t("project")}</Button><Button onClick={() => void api.quit()}>{t("quit")}</Button></div>
      </Panel>
    </div>
  );
}

function Row({ text, help, children }: { text: string; help: string; children: ReactNode }) {
  return <div className="flex items-center justify-between gap-4"><div><p>{text}</p><p className="text-sm text-mist">{help}</p></div>{children}</div>;
}

export function Welcome(shared: Shared) {
  const { t, save } = shared;
  return (
    <main className="mx-auto flex h-full max-w-2xl flex-col justify-center gap-6 p-8">
      <img src="/logo.svg" alt="Holocom" className="tune h-20 w-20" />
      <div><h1 className="font-dial text-4xl font-semibold">{t("welcome")}</h1><p className="mt-2 max-w-prose text-mist">{t("welcomeHelp")}</p></div>
      <Checks {...shared} />
      <div><Button main onClick={() => void save({ ready: true })}>{t("start")}</Button></div>
    </main>
  );
}
