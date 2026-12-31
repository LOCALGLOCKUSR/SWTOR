import type { ReactNode } from "react";
import { api, type Config, type Snapshot } from "./bridge";
import type { Key } from "./text";
import { Button } from "./ui";

export type Shared = { snap: Snapshot; config: Config; t: (key: Key) => string; save: (change: Partial<Config>) => Promise<boolean>; fail: (error: unknown) => void };

/** The three things Holocom needs, each with the way to fix it. */
export function Checks({ snap, config, t, save, fail }: Shared) {
  const pick = (field: "gamePath" | "logDir") => async () => {
    try {
      const folder = await api.pickFolder();
      if (folder) await save({ [field]: folder });
    } catch (error) {
      fail(error);
    }
  };
  const logs: Key = snap.state.linesRead ? "logOk" : snap.error === "noLog" ? "noLog" : snap.logDir ? "logReady" : "noLogFolder";
  const logsFine = logs === "logOk" || logs === "logReady";
  return (
    <ul className="divide-y divide-seam bg-hull">
      <Check ok={Boolean(snap.gamePath)} label={t("gameCheck")} text={t(snap.gameRunning ? "gameOpen" : snap.gamePath ? "gameFound" : "gameMissing")}>
        {snap.gamePath ? null : <Button onClick={pick("gamePath")}>{t("choose")}</Button>}
      </Check>
      <Check ok={logsFine} label={t("logCheck")} text={t(logs)} help={logsFine ? undefined : t("logHelp")}>
        {logs === "noLogFolder" ? <Button onClick={pick("logDir")}>{t("choose")}</Button> : null}
      </Check>
      <Check
        ok={config.discord && snap.discordRunning}
        label={t("discordCheck")}
        text={t(!config.discord ? "discordOff" : snap.discord.connected ? "discordSent" : snap.discordRunning ? "discordOpen" : "discordClosed")}
      >
        {config.discord ? null : <Button onClick={() => void save({ discord: true })}>{t("turnOn")}</Button>}
      </Check>
    </ul>
  );
}

function Check({ ok, label, text, help, children }: { ok: boolean; label: string; text: string; help?: string; children?: ReactNode }) {
  return (
    <li className="flex min-h-16 items-center gap-4 px-5 py-3">
      <span className={`hex h-5 w-5 shrink-0 ${ok ? "bg-blue" : "bg-alert"}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p><span className="text-mist">{label}</span> <span className="ml-2">{text}</span></p>
        {help ? <p className="text-sm text-mist">{help}</p> : null}
      </div>
      {children}
    </li>
  );
}
