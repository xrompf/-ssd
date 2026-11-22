import { useSyncExternalStore } from "react";
import { DISCORD_ID } from "../data";
import { parseDiscordFlags, type DiscordBadge, type DiscordTag } from "./discord";
import { parseRpcActivities, type RawLanyardActivity, type RpcActivity } from "./rpc";

export type Status = "online" | "idle" | "dnd" | "offline";

export type Spotify = {
  song: string;
  artist: string;
  album: string;
  art: string;
  trackId: string;
  start: number;
  end: number;
};

export type Presence = {
  ready: boolean;
  username: string;
  displayName: string;
  avatar: string | null;
  status: Status;
  bio: string | null;
  custom: { text: string; emoji?: string } | null;
  spotify: Spotify | null;
  activities: RpcActivity[];
  platforms: string[];
  decoration: string | null;
  nameColors: string[];
  tag: DiscordTag | null;
  badges: DiscordBadge[];
};

type RawActivity = RawLanyardActivity & {
  emoji?: { name?: string; id?: string; animated?: boolean };
};

function parse(d: any): Presence {
  const acts: RawActivity[] = d.activities ?? [];
  const custom = acts.find((a) => a.type === 4);
  const sp = d.listening_to_spotify && d.spotify ? d.spotify : null;
  const u = d.discord_user;
  const g = u?.primary_guild;
  return {
    ready: true,
    username: d.discord_user?.username ?? "xrompf",
    displayName: d.discord_user?.global_name ?? d.discord_user?.username ?? "xrompf",
    avatar: u?.avatar
      ? `https://cdn.discordapp.com/avatars/${DISCORD_ID}/${u.avatar}.${String(u.avatar).startsWith("a_") ? "gif" : "png"}?size=256`
      : null,
    status: d.discord_status ?? "offline",
    bio: typeof d.kv?.bio === "string" ? d.kv.bio.trim() || null : null,
    custom: custom?.state
      ? { text: custom.state, emoji: custom.emoji?.id ? undefined : custom.emoji?.name }
      : null,
    spotify: sp
      ? {
          song: sp.song,
          artist: sp.artist,
          album: sp.album,
          art: sp.album_art_url,
          trackId: sp.track_id,
          start: sp.timestamps?.start ?? 0,
          end: sp.timestamps?.end ?? 0,
        }
      : null,
    activities: parseRpcActivities(acts, Boolean(sp)),
    platforms: (["desktop", "web", "mobile"] as const).filter((p) => d[`active_on_discord_${p}`]),
    decoration: u?.avatar_decoration_data?.asset
      ? `https://cdn.discordapp.com/avatar-decoration-presets/${u.avatar_decoration_data.asset}.png?size=240&passthrough=true`
      : null,
    nameColors: (u?.display_name_styles?.colors ?? []).map((c: number) => `#${c.toString(16).padStart(6, "0")}`),
    tag: g?.tag && g.identity_enabled
      ? { text: g.tag, badge: `https://cdn.discordapp.com/guild-tag-badges/${g.identity_guild_id}/${g.badge}.png?size=32` }
      : null,
    badges: parseDiscordFlags(Number(u?.public_flags ?? 0)),
  };
}

let state: Presence = {
  ready: false,
  username: "xrompf",
  displayName: "xrompf",
  avatar: null,
  status: "offline",
  bio: null,
  custom: null,
  spotify: null,
  activities: [],
  platforms: [],
  decoration: null,
  nameColors: [],
  tag: null,
  badges: [],
};
const listeners = new Set<() => void>();
const emit = (next: Presence) => {
  state = next;
  listeners.forEach((l) => l());
};

let started = false;
function start() {
  if (started) return;
  started = true;

  let retry = 1000;
  const connect = () => {
    const ws = new WebSocket("wss://api.lanyard.rest/socket");
    let beat: ReturnType<typeof setInterval> | undefined;
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.op === 1) {
        retry = 1000;
        ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: DISCORD_ID } }));
        beat = setInterval(() => ws.send(JSON.stringify({ op: 3 })), msg.d.heartbeat_interval);
      } else if (msg.op === 0 && (msg.t === "INIT_STATE" || msg.t === "PRESENCE_UPDATE")) {
        emit(parse(msg.d));
      }
    };
    ws.onclose = () => {
      clearInterval(beat);
      setTimeout(connect, retry);
      retry = Math.min(retry * 2, 30000);
    };
  };
  connect();
}

export function useLanyard(): Presence {
  return useSyncExternalStore(
    (cb) => {
      start();
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}
