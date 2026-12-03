import { useEffect, useState } from "react";
import { avatar, COUNTER, FALLBACK_REPOS } from "../data";
import { paletteFromPixels } from "../../../scripts/button/palette.mjs";
import {
  mergeDiscordProfiles,
  parseDstnProfile,
  parseJapiUser,
  type DiscordProfile,
} from "./discord";
import { selectGithubRepos, type GithubProfileMeta, type GithubRepo } from "./github";
import type { Spotify } from "./lanyard";

export type { DiscordProfile };

export function useNow(every = 1000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

// counts this visit once per tab session so refreshes don't inflate it
export function useViewCount(): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    let counted = false;
    try {
      counted = sessionStorage.getItem("xrompf:counted") === "1";
      sessionStorage.setItem("xrompf:counted", "1");
    } catch {}
    fetch(`${COUNTER}/${counted ? "" : "up"}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => alive && typeof j?.count === "number" && setCount(j.count))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return count;
}

export function isLight(hexColor: string): boolean {
  const n = parseInt(hexColor.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
}

const profileCache = new Map<string, Promise<DiscordProfile | null>>();

async function pfpTheme(): Promise<[string, string] | null> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = avatar(64);
  try {
    await img.decode();
  } catch {
    return null;
  }
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 64, 64);
  return paletteFromPixels(ctx.getImageData(0, 0, 64, 64).data, 64);
}

export function useDiscordProfile(id: string): DiscordProfile | null {
  const [profile, setProfile] = useState<DiscordProfile | null>(null);
  useEffect(() => {
    let alive = true;
    let req = profileCache.get(id);
    if (!req) {
      req = (async () => {
        const [japiRes, dstnRes] = await Promise.all([
          fetch(`https://japi.rest/discord/v1/user/${id}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((j) => parseJapiUser(id, j))
            .catch(() => null),
          fetch(`https://dcdn.dstn.to/profile/${id}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((j) => parseDstnProfile(id, j))
            .catch(() => null),
        ]);
        const merged = mergeDiscordProfiles(dstnRes, japiRes);
        if (!merged) return null;
        if (!merged.theme) {
          merged.theme = await pfpTheme();
        }
        return merged;
      })();
      profileCache.set(id, req);
    }
    req.then((p) => alive && setProfile(p));
    return () => {
      alive = false;
    };
  }, [id]);
  return profile;
}

const GH_TTL = 15 * 60 * 1000;

function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { t: number; v: T };
    return Date.now() - parsed.t < GH_TTL ? parsed.v : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify({ t: Date.now(), v }));
  } catch {}
}

const ghReposCache = new Map<string, Promise<any[]>>();
const ghMetaCache = new Map<string, Promise<GithubProfileMeta | null>>();

export function useGithubRepos(login: string): { featured: GithubRepo[]; rest: GithubRepo[]; loading: boolean } {
  const [repos, setRepos] = useState<any[]>(() => readCache<any[]>(`xrompf:repos:${login}`) ?? FALLBACK_REPOS);
  const [loading, setLoading] = useState<boolean>(() => !readCache(`xrompf:repos:${login}`));

  useEffect(() => {
    let alive = true;
    const cached = readCache<any[]>(`xrompf:repos:${login}`);
    if (cached) {
      setRepos(cached);
      setLoading(false);
      return;
    }
    let req = ghReposCache.get(login);
    if (!req) {
      req = fetch(`https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&sort=pushed`, {
        headers: { Accept: "application/vnd.github+json" },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((list): any[] => {
          if (!Array.isArray(list)) return FALLBACK_REPOS;
          writeCache(`xrompf:repos:${login}`, list);
          return list;
        })
        .catch(() => FALLBACK_REPOS);
      ghReposCache.set(login, req);
    }
    req.then((list) => {
      if (!alive) return;
      setRepos(list);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [login]);

  const { featured, rest } = selectGithubRepos(repos, login);
  return { featured, rest, loading };
}

export function useGithubProfile(login: string): GithubProfileMeta | null {
  const [meta, setMeta] = useState<GithubProfileMeta | null>(() => readCache<GithubProfileMeta>(`xrompf:gh:${login}`));

  useEffect(() => {
    let alive = true;
    const cached = readCache<GithubProfileMeta>(`xrompf:gh:${login}`);
    if (cached) {
      setMeta(cached);
      return;
    }
    let req = ghMetaCache.get(login);
    if (!req) {
      req = Promise.all([
        fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, {
          headers: { Accept: "application/vnd.github+json" },
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(`https://raw.githubusercontent.com/${encodeURIComponent(login)}/${encodeURIComponent(login)}/HEAD/profile.json`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]).then(([u, p]) => {
        if (!u && !p) return null;
        const result: GithubProfileMeta = {
          login,
          name: u?.name ?? null,
          bio: typeof u?.bio === "string" && u.bio.trim() ? u.bio.trim() : null,
          blog: typeof u?.blog === "string" && u.blog.trim() ? u.blog.trim() : null,
          location: typeof u?.location === "string" && u.location.trim() ? u.location.trim() : null,
          publicRepos: Number(u?.public_repos ?? 0),
          followers: Number(u?.followers ?? 0),
          subtitle: typeof p?.hero?.subtitle === "string" ? p.hero.subtitle : null,
          aboutItems: Array.isArray(p?.about?.items)
            ? p.about.items.map((x: any) => x?.label).filter((x: unknown): x is string => typeof x === "string" && !!x.trim())
            : [],
          pinnedNames: Array.isArray(p?.projects?.repos)
            ? p.projects.repos.filter((x: unknown): x is string => typeof x === "string")
            : [],
        };
        writeCache(`xrompf:gh:${login}`, result);
        return result;
      });
      ghMetaCache.set(login, req);
    }
    req.then((m) => alive && setMeta(m));
    return () => {
      alive = false;
    };
  }, [login]);

  return meta;
}

export type LyricLine = { t: number; text: string };

function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  const re = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  for (const raw of lrc.split("\n")) {
    const text = raw.replace(re, "").trim();
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw))) {
      const frac = m[3] ? parseInt(m[3].padEnd(3, "0"), 10) / 1000 : 0;
      out.push({ t: parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac, text });
    }
  }
  return out.filter((l) => l.text).sort((a, b) => a.t - b.t);
}

export function useLyrics(sp: Spotify | null): LyricLine[] {
  const [lines, setLines] = useState<{ id: string; lines: LyricLine[] }>({ id: "", lines: [] });
  const id = sp?.trackId ?? "";
  useEffect(() => {
    if (!sp) return;
    let alive = true;
    const artist = sp.artist.split(";")[0].trim();
    const secs = Math.max(1, Math.round((sp.end - sp.start) / 1000));
    const exact = new URLSearchParams({ artist_name: artist, track_name: sp.song, album_name: sp.album, duration: String(secs) });
    const loose = new URLSearchParams({ artist_name: artist, track_name: sp.song });

    (async () => {
      const hit = await fetch(`https://lrclib.net/api/get?${exact}`).then((r) => (r.ok ? r.json() : null));
      let synced: string | null = hit?.syncedLyrics ?? null;
      if (!synced) {
        const found: { duration: number; syncedLyrics: string | null }[] = await fetch(`https://lrclib.net/api/search?${loose}`).then((r) => (r.ok ? r.json() : []));
        synced =
          found
            .filter((f) => f.syncedLyrics && Math.abs(f.duration - secs) <= 3)
            .sort((a, b) => Math.abs(a.duration - secs) - Math.abs(b.duration - secs))[0]?.syncedLyrics ?? null;
      }
      if (alive) setLines({ id: sp.trackId, lines: synced ? parseLrc(synced) : [] });
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [id]);
  return lines.id === id ? lines.lines : [];
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
