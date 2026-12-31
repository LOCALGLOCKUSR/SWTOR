import "@fontsource/barlow/400.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow-semi-condensed/600.css";
import "./index.css";
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, listen, type Config, type Snapshot, type Status } from "./bridge";
import { Combat, Home, Settings, Stream, Welcome } from "./pages";
import { errorKey, language, translate, type Key } from "./text";
import { Button, number } from "./ui";

function useSnapshot() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  useEffect(() => {
    void api.snapshot().then(setSnap);
    return listen<Snapshot>("state", setSnap);
  }, []);
  return snap;
}

function useConfig() {
  const [config, setConfig] = useState<Config | null>(null);
  useEffect(() => {
    void api.config().then(setConfig);
    return listen<Config>("config", setConfig);
  }, []);
  return [config, setConfig] as const;
}

const PAGES = ["home", "combat", "stream", "settings"] as const;
type Page = (typeof PAGES)[number];

function App() {
  const snap = useSnapshot();
  const [config, setConfig] = useConfig();
  const [page, setPage] = useState<Page>("home");
  const [status, setStatus] = useState<Status | null>(null);
  const [notice, setNotice] = useState<{ key: Key; bad: boolean } | null>(null);
  const [trace, setTrace] = useState<number[]>([]);
  const fight = useRef<string | null>(null);
  const lang = language(config?.language);
  const t = useMemo(() => translate(lang), [lang]);
  const fail = useCallback((error: unknown) => setNotice({ key: errorKey(error), bad: true }), []);

  useEffect(() => {
    document.documentElement.lang = lang;
    void api.trayTexts((["trayOpen", "play", "trayReply", "quit"] as Key[]).map(t));
  }, [lang, t]);
  useEffect(() => {
    const read = () => void api.status().then(setStatus, () => {});
    read();
    const timer = setInterval(read, 2000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => listen<string>("notice", fail), [fail]);
  // One point per update while a fight lasts, at most two minutes.
  useEffect(() => {
    if (!snap?.state.inCombat) return;
    const value = snap.state.role === "heal" ? snap.hps : snap.dps;
    const again = fight.current === snap.state.fight.startedAt;
    fight.current = snap.state.fight.startedAt;
    setTrace((old) => (again ? [...old.slice(-239), value] : [value]));
  }, [snap]);

  if (!snap || !config) return null;
  const save = async (change: Partial<Config>) => {
    try {
      setConfig(await api.setConfig({ ...config, ...change }));
      return true;
    } catch (error) {
      fail(error);
      return false;
    }
  };
  const shared = { snap, config, t, save, fail };
  const message = notice ? <p role="status" className={`fixed right-6 bottom-6 z-10 max-w-md border-l-3 bg-hull px-5 py-3 ${notice.bad ? "border-alert" : "border-blue"}`}>{t(notice.key)}</p> : null;
  if (!config.ready) return <>{<Welcome {...shared} />}{message}</>;

  return (
    <div className="grid h-full grid-cols-[200px_1fr]">
      <nav className="flex flex-col border-r border-seam py-6">
        <div className="mb-8 flex items-center gap-3 px-5"><img src="/logo.svg" alt="" className="tune h-10 w-10" /><span className="font-dial text-2xl font-semibold">Holocom</span></div>
        {PAGES.map((item) => (
          <button
            key={item}
            type="button"
            aria-current={page === item ? "page" : undefined}
            onClick={() => setPage(item)}
            className={`border-l-3 px-5 py-2.5 text-left text-base ${page === item ? "border-gold bg-hull font-semibold" : "border-transparent text-mist hover:text-ice"}`}
          >
            {t(item)}
          </button>
        ))}
        <div className="mt-auto grid gap-2 px-5">
          <Button onClick={() => void api.mini(true)}>{t("mini")}</Button>
          {snap.gameRunning ? null : <Button main onClick={() => api.launch().then(() => setNotice({ key: "opening", bad: false }), fail)}>{t("play")}</Button>}
        </div>
      </nav>
      <main className="overflow-y-auto p-7">
        <div className="mx-auto max-w-4xl">
          {page === "home" ? <Home {...shared} /> : null}
          {page === "combat" ? <Combat {...shared} trace={trace} lang={lang} /> : null}
          {page === "stream" ? <Stream {...shared} status={status} /> : null}
          {page === "settings" ? <Settings {...shared} status={status} /> : null}
        </div>
      </main>
      {message}
    </div>
  );
}

function Mini() {
  const snap = useSnapshot();
  const [config] = useConfig();
  if (!snap) return null;
  const t = translate(language(config?.language));
  const heal = snap.state.role === "heal";
  return (
    <div data-tauri-drag-region className="flex h-full items-center gap-3 border border-seam px-3">
      <img src="/logo.svg" alt="" className="pointer-events-none h-8 w-8" />
      <div className="pointer-events-none min-w-0 flex-1">
        <p className="truncate font-semibold">{snap.state.characterName ?? t("noCharacter")}</p>
        <p className={`truncate text-xs ${snap.state.inCombat ? "text-gold" : "text-mist"}`}>{t(snap.state.inCombat ? "inCombat" : snap.gameRunning ? "inGame" : "lastSeen")}</p>
      </div>
      <p className="dial pointer-events-none text-2xl">{number(heal ? snap.hps : snap.dps)}<span className="ml-1 text-xs text-mist">{t(heal ? "hps" : "dps")}</span></p>
      <button type="button" aria-label={t("close")} title="Holocom" onClick={() => void api.mini(false)} className="h-8 w-8 text-lg text-mist hover:text-ice">↗</button>
    </div>
  );
}

function Say() {
  const [config] = useConfig();
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const t = translate(language(config?.language));
  useEffect(() => listen("say-open", () => (setFailed(false), input.current?.focus())), []);
  return (
    <form
      className="flex h-full flex-col justify-center gap-1 border-2 border-blue px-4"
      onKeyDown={(event) => { if (event.key === "Escape") { setText(""); void api.closeSay(); } }}
      onSubmit={async (event) => {
        event.preventDefault();
        try {
          if (text.trim()) await api.say(text);
          else await api.closeSay();
          setText("");
        } catch {
          setFailed(true);
        }
      }}
    >
      <input ref={input} autoFocus value={text} maxLength={170} onChange={(event) => setText(event.target.value)} placeholder={t("replyPlaceholder")} aria-label={t("reply")} className="w-full bg-transparent text-xl outline-none placeholder:text-mist/70" />
      <p className={`text-xs ${failed ? "text-alert" : "text-mist"}`}>{t(failed ? "failed" : "sayHint")}</p>
    </form>
  );
}

const view = location.hash === "#mini" ? <Mini /> : location.hash === "#say" ? <Say /> : <App />;
createRoot(document.getElementById("root")!).render(<StrictMode>{view}</StrictMode>);
