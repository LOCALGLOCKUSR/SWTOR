import net from "node:net";
import { presenceImage } from "./discord-assets";
import { buildActivity } from "./presence";
import type { SessionState } from "./session";

type DiscordStatus = { connected: boolean; detail: string };

function ipcPath(index: number): string {
  if (process.platform === "win32") return `\\\\.\\pipe\\discord-ipc-${index}`;
  const runtime = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || "/tmp";
  return `${runtime}/discord-ipc-${index}`;
}

function encode(opcode: number, payload: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  const header = Buffer.alloc(8);
  header.writeUInt32LE(opcode, 0);
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

function connectOnce(clientId: string): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    let index = 0;
    const tryNext = () => {
      if (index > 9) {
        reject(new Error("Discord is not running"));
        return;
      }
      const socket = net.createConnection(ipcPath(index));
      const current = index;
      index += 1;
      socket.once("connect", () => {
        socket.write(encode(0, { v: 1, client_id: clientId }));
        resolve(socket);
      });
      socket.once("error", () => {
        socket.destroy();
        if (current < 9) tryNext();
        else reject(new Error("Discord is not running"));
      });
    };
    tryNext();
  });
}

let socket: net.Socket | null = null;
let lastPayload = "";
let lastSentAt = 0;
const MIN_INTERVAL_MS = 4000; // Discord drops activity updates that arrive faster.
const startedAt = Math.floor(Date.now() / 1000);

export async function pushPresence(state: SessionState, clientId: string | null): Promise<DiscordStatus> {
  if (!clientId) return { connected: false, detail: "Discord application ID is missing" };

  try {
    if (!socket || socket.destroyed) {
      socket = await connectOnce(clientId);
      lastPayload = "";
      socket.on("close", () => {
        socket = null;
      });
    }
    const activity = buildActivity(state, "");
    const payload = {
      cmd: "SET_ACTIVITY",
      nonce: `${Date.now()}`,
      args: {
        pid: process.pid,
        activity: {
          details: activity.details,
          state: activity.state,
          timestamps: { start: startedAt },
          assets: {
            large_image: presenceImage(activity.largeIcon),
            large_text: activity.largeText,
            small_image: presenceImage(activity.smallIcon),
            small_text: activity.smallText,
          },
          buttons: [{ label: "Holocom on GitHub", url: "https://github.com/LOCALGLOCKUSR/SWTOR" }],
        },
      },
    };
    const serialized = JSON.stringify(payload.args.activity);
    if (serialized !== lastPayload && Date.now() - lastSentAt >= MIN_INTERVAL_MS) {
      socket.write(encode(1, payload));
      lastSentAt = Date.now();
      lastPayload = serialized;
    }
    return { connected: true, detail: "Presence sent to Discord" };
  } catch (error) {
    socket = null;
    return {
      connected: false,
      detail: error instanceof Error ? error.message : "Discord is unavailable",
    };
  }
}

export async function clearPresence(clientId: string | null): Promise<DiscordStatus> {
  if (!clientId) return { connected: false, detail: "Discord application ID is missing" };
  try {
    if (!socket || socket.destroyed) {
      socket = await connectOnce(clientId);
      socket.on("close", () => {
        socket = null;
      });
    }
    if (lastPayload) {
      socket.write(
        encode(1, {
          cmd: "SET_ACTIVITY",
          nonce: `${Date.now()}`,
          args: { pid: process.pid, activity: null },
        }),
      );
      lastPayload = "";
    }
    return { connected: true, detail: "Presence cleared" };
  } catch (error) {
    socket = null;
    return {
      connected: false,
      detail: error instanceof Error ? error.message : "Discord is unavailable",
    };
  }
}
