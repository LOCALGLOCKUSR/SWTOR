import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { iconUrl, type Snapshot } from "./bridge";

export const number = (value: number) => Math.round(value).toLocaleString(document.documentElement.lang || "en");
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
export const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");

export function Button({ main, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { main?: boolean }) {
  const look = main ? "bg-gold text-night hover:bg-[#efc66b]" : "border border-seam text-ice hover:border-blue";
  return <button type="button" {...rest} className={`h-10 shrink-0 rounded-sm px-4 font-semibold whitespace-nowrap disabled:opacity-50 ${look} ${className}`} />;
}

export function GameIcon({ name, snap, className }: { name: string; snap: Snapshot; className: string }) {
  const [src, setSrc] = useState(`/icons/${name}.png`);
  useEffect(() => {
    let live = true;
    void iconUrl(name, snap.gamePath).then((url) => live && setSrc(url));
    return () => void (live = false);
  }, [name, snap.gamePath]);
  return <img src={src} alt="" className={className} onError={() => setSrc("/icons/unknown.png")} />;
}

export function Panel({ title, aside, children, className = "" }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`bg-hull p-5 ${className}`}>
      {title ? (
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Switch({ label, on, change }: { label: string; on: boolean; change: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => change(!on)} className="flex w-full items-center justify-between gap-4 py-2 text-left">
      {label}
      <span className={`flex h-6 w-11 shrink-0 items-center rounded-sm p-1 ${on ? "justify-end bg-blue" : "justify-start bg-seam"}`}>
        <span className="h-4 w-4 rounded-[1px] bg-ice" />
      </span>
    </button>
  );
}
