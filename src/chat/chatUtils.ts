export const SUPABASE_URL = "https://rdmvncnjmnpjqixfuzpt.supabase.co";
export const SUPABASE_KEY = "sb_publishable_rlTlh1l60XasCYbApw1QcA_zWU33wgM";
export const EMAIL_DOMAIN = "pastpapergenie.co.uk";

export interface ChatProfile {
  id: string;
  username: string;
  color?: string;
  is_admin?: boolean;
  created_at?: string;
  avatar_url?: string;
  display_name?: string;
  bio?: string;
  email?: string;
}

export interface ChatMessage {
  id: string | number;
  room: string;
  user_id: string;
  content: string;
  created_at: string;
}

export interface ChatRoom {
  id: string;
  topic: string;
}

export const COLORS: [string, string][] = [
  ["Pastel Pink", "#ee7fb5"],
  ["Classic Blue", "#2a6ec2"],
  ["Blurple", "#5865f2"],
  ["Emerald Green", "#23a55a"],
  ["Gold Yellow", "#c98a00"],
  ["Amethyst Purple", "#7b3fb8"],
  ["Teal", "#0f9d9d"],
  ["Sunset Orange", "#e8710a"],
  ["Ruby Red", "#d03b3b"],
  ["Rose Pink", "#d63384"],
];

export const DEFAULT_ROOMS: ChatRoom[] = [
  { id: "general", topic: "General discussion for all community members" },
  { id: "lounge", topic: "Casual chats and hanging out" },
  { id: "study", topic: "Exam revision, homework help and notes" },
  { id: "gaming", topic: "Browser games, tips, high scores" },
  { id: "tech", topic: "Coding, tech talk and questions" },
  { id: "media", topic: "Anime, movies, series and music" },
];

function stringHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function generateGitHubIdenticon(seed: string, size = 90): string {
  const hash = stringHash(seed || "user");
  const hue = hash % 360;
  const color = `hsl(${hue}, 65%, 46%)`;
  const bg = "#f0f3f6";
  const pad = 10;
  const cell = (size - pad * 2) / 5;
  let rects = "";
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 3; c++) {
      const bit = ((hash >> (r * 3 + c)) & 1) === 1;
      if (bit) {
        rects += `<rect x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" fill="${color}"/>`;
        if (c < 2) {
          rects += `<rect x="${pad + (4 - c) * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" fill="${color}"/>`;
        }
      }
    }
  }
  return (
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="12" fill="${bg}"/>${rects}</svg>`,
    )
  );
}

export const GENIE_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" rx="16" fill="#14263a"/><path d="M12 28L32 18L52 28L32 38L12 28Z" fill="#5fa8ee"/><polygon points="32,22 46,29 32,36 18,29" fill="#2a6ec2"/><rect x="22" y="34" width="20" height="12" rx="4" fill="#5fa8ee"/><circle cx="50" cy="36" r="3" fill="#c98a00"/><line x1="48" y1="29" x2="50" y2="36" stroke="#c98a00" stroke-width="2"/></svg>',
  );

export const PRESET_AVATARS: string[] = [
  GENIE_AVATAR,
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=faces",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop&crop=faces",
  "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=100&h=100&fit=crop&crop=faces",
  "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=100&h=100&fit=crop&crop=faces",
  "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=100&h=100&fit=crop&crop=faces",
];

export function getLocalMeta(userId: string): Partial<ChatProfile> {
  try {
    const all = JSON.parse(localStorage.getItem("ppg_profiles_meta") || "{}");
    return all[userId] || {};
  } catch {
    return {};
  }
}

export function setLocalMeta(userId: string, patch: Partial<ChatProfile>) {
  try {
    const all = JSON.parse(localStorage.getItem("ppg_profiles_meta") || "{}");
    all[userId] = Object.assign(all[userId] || {}, patch);
    localStorage.setItem("ppg_profiles_meta", JSON.stringify(all));
  } catch {}
}

export function getUserAvatar(p?: Partial<ChatProfile> | null): string {
  if (!p) return generateGitHubIdenticon("guest");
  if (p.avatar_url && p.avatar_url.trim()) return p.avatar_url.trim();
  if (p.id) {
    const meta = getLocalMeta(p.id);
    if (meta.avatar_url) return meta.avatar_url;
  }
  return generateGitHubIdenticon(p.username || p.id || "user");
}

export function getUserDisplayName(p?: Partial<ChatProfile> | null): string {
  if (!p) return "User";
  if (p.display_name && p.display_name.trim()) return p.display_name.trim();
  if (p.id) {
    const meta = getLocalMeta(p.id);
    if (meta.display_name) return meta.display_name;
  }
  return p.username || "User";
}

export function getUserBio(p?: Partial<ChatProfile> | null): string {
  if (!p) return "";
  if (p.bio) return p.bio;
  if (p.id) {
    const meta = getLocalMeta(p.id);
    return meta.bio || "";
  }
  return "";
}

export function cleanChannelName(raw: string): string {
  if (!raw) return "channel";
  return (
    raw
      .replace(
        /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu,
        "",
      )
      .replace(/[#\s]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "channel"
  );
}

export function formatMessageDate(date: Date): string {
  const now = new Date();
  const isToday = now.toDateString() === date.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = yesterday.toDateString() === date.toDateString();

  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (isToday) return `Today at ${time}`;
  if (isYesterday) return `Yesterday at ${time}`;
  return `${date.toLocaleDateString([], { month: "short", day: "numeric" })} at ${time}`;
}

export function playMentionChime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(784, ctx.currentTime);
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {}
}

export function getAuthRedirectUrl(): string {
  let origin = window.location.origin;
  if (!origin || /^(https?:\/\/localhost|https?:\/\/127\.0\.0\.1)/.test(origin)) {
    const saved = localStorage.getItem("ppg_public_origin");
    if (saved && !/localhost|127\.0\.0\.1/.test(saved)) {
      origin = saved.replace(/\/$/, "");
    } else {
      origin = "https://ais-dev-4g2c2pu73xxjkeoqrdpza3-1001155575646.europe-west2.run.app";
    }
  }
  return origin.replace(/\/$/, "");
}

export type InlineSegment =
  | { kind: "text"; text: string }
  | { kind: "codeblock"; text: string }
  | { kind: "inlinecode"; text: string }
  | { kind: "mention"; username: string; isMe: boolean }
  | { kind: "spoiler"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "strike"; text: string }
  | { kind: "link"; url: string };

export function parseMessageContent(
  raw: string,
  currentUsername?: string,
): {
  segments: InlineSegment[];
  isMentioned: boolean;
  imageUrls: string[];
  ytUrls: { url: string; id: string }[];
} {
  let isMentioned = false;
  const imageUrls: string[] = [];
  const ytUrls: { url: string; id: string }[] = [];
  const segments: InlineSegment[] = [];

  const tokenRegex =
    /(```(?:[a-z0-9_-]*)\n?[\s\S]*?```|`[^`\n]+`|@(?:[a-zA-Z0-9_]{3,20}|everyone)|\|\|.*?\|\||\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|https?:\/\/[^\s<]+)/gi;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: "text", text: raw.slice(lastIndex, match.index) });
    }
    const tok = match[0];

    if (tok.startsWith("```") && tok.endsWith("```")) {
      const inner = tok.replace(/^```(?:[a-z0-9_-]*)\n?/i, "").replace(/```$/, "");
      segments.push({ kind: "codeblock", text: inner });
    } else if (tok.startsWith("`") && tok.endsWith("`")) {
      segments.push({ kind: "inlinecode", text: tok.slice(1, -1) });
    } else if (tok.startsWith("@")) {
      const uname = tok.slice(1);
      const isMe = Boolean(currentUsername && uname.toLowerCase() === currentUsername.toLowerCase());
      if (isMe || uname.toLowerCase() === "everyone") isMentioned = true;
      segments.push({ kind: "mention", username: uname, isMe });
    } else if (tok.startsWith("||") && tok.endsWith("||")) {
      segments.push({ kind: "spoiler", text: tok.slice(2, -2) });
    } else if (tok.startsWith("**") && tok.endsWith("**")) {
      segments.push({ kind: "bold", text: tok.slice(2, -2) });
    } else if (tok.startsWith("*") && tok.endsWith("*")) {
      segments.push({ kind: "italic", text: tok.slice(1, -1) });
    } else if (tok.startsWith("~~") && tok.endsWith("~~")) {
      segments.push({ kind: "strike", text: tok.slice(2, -2) });
    } else if (/^https?:\/\//i.test(tok)) {
      const isImg = /\.(png|jpg|jpeg|gif|webp|svg)(\?.*)?$/i.test(tok);
      const ytMatch = tok.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
      if (isImg) imageUrls.push(tok);
      if (ytMatch) ytUrls.push({ url: tok, id: ytMatch[1] });
      segments.push({ kind: "link", url: tok });
    } else {
      segments.push({ kind: "text", text: tok });
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < raw.length) {
    segments.push({ kind: "text", text: raw.slice(lastIndex) });
  }

  return { segments, isMentioned, imageUrls, ytUrls };
}
