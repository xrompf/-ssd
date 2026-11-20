export type DiscordBadge = { label: string; icon: string };

export type DiscordTag = { text: string; badge: string };

export type DiscordProfile = {
  id: string;
  username: string | null;
  displayName: string | null;
  avatar: string | null;
  banner: string | null;
  bannerColor: string | null;
  decoration: string | null;
  theme: [string, string] | null;
  pronouns: string;
  bio: string;
  tag: DiscordTag | null;
  badges: DiscordBadge[];
};

// Discord user public_flags bitmask -> official badge icon hashes
export const FLAG_BADGES: [number, string, string][] = [
  [1 << 0, "Discord Staff", "5e74e9b61934fc1f67c65515d1f7e60d"],
  [1 << 1, "Partnered Server Owner", "3f9748e53446a137a052f3454e2de41e"],
  [1 << 2, "HypeSquad Events", "bf01d1073931f921909045f3a39fd264"],
  [1 << 3, "Bug Hunter Level 1", "2717692c7dca7289b35297368a940dd0"],
  [1 << 6, "HypeSquad Bravery", "8a88d63823d8a71cd5e390baa45efa02"],
  [1 << 7, "HypeSquad Brilliance", "011940fd013da3f7fb926e4a1cd2e618"],
  [1 << 8, "HypeSquad Balance", "3aa41de486fa12454c3761e8e223442e"],
  [1 << 9, "Early Supporter", "7060786766c9c840eb3019e725d2b358"],
  [1 << 14, "Bug Hunter Level 2", "848f79194d4be5ff5f81505cbd0ce1e6"],
  [1 << 17, "Early Verified Bot Developer", "6df5892e0f35b051f8b61eace34f4937"],
  [1 << 18, "Moderator Programs Alumni", "fee1624003e2fee35cb398e125dc479b"],
  [1 << 22, "Active Developer", "6bdc42827a38498929a4920da12695d9"],
];

export function parseDiscordFlags(flags: number): DiscordBadge[] {
  if (!Number.isFinite(flags) || flags <= 0) return [];
  return FLAG_BADGES.filter(([bit]) => (flags & bit) !== 0).map(([, label, hash]) => ({
    label,
    icon: `https://cdn.discordapp.com/badge-icons/${hash}.png`,
  }));
}

const hex = (n: number) => `#${(n >>> 0).toString(16).padStart(6, "0")}`;

function cdnAvatar(id: string, hash?: string | null): string | null {
  if (!hash) return null;
  return `https://cdn.discordapp.com/avatars/${id}/${hash}.${hash.startsWith("a_") ? "gif" : "png"}?size=256`;
}

function cdnBanner(id: string, hash?: string | null): string | null {
  if (!hash) return null;
  return `https://cdn.discordapp.com/banners/${id}/${hash}.${hash.startsWith("a_") ? "gif" : "png"}?size=600`;
}

function cdnGuildTag(guild?: { tag?: string; badge?: string; identity_guild_id?: string; identity_enabled?: boolean } | null): DiscordTag | null {
  if (!guild?.tag || !guild.identity_enabled || !guild.identity_guild_id || !guild.badge) return null;
  return {
    text: guild.tag,
    badge: `https://cdn.discordapp.com/guild-tag-badges/${guild.identity_guild_id}/${guild.badge}.png?size=32`,
  };
}

export function parseJapiUser(id: string, payload: any): DiscordProfile | null {
  const u = payload?.data;
  if (!u || !u.id || u.code === 10013) return null;
  const dec = u.avatar_decoration_data?.asset
    ? `https://cdn.discordapp.com/avatar-decoration-presets/${u.avatar_decoration_data.asset}.png?size=240&passthrough=true`
    : null;
  const bannerColor =
    typeof u.banner_color === "string" && u.banner_color
      ? u.banner_color
      : typeof u.accent_color === "number"
        ? hex(u.accent_color)
        : null;
  return {
    id,
    username: u.username ?? null,
    displayName: u.global_name ?? u.username ?? null,
    avatar: u.avatar ? cdnAvatar(id, u.avatar) : (u.avatarURL ?? null),
    banner: u.banner ? cdnBanner(id, u.banner) : (u.bannerURL ?? null),
    bannerColor,
    decoration: dec,
    theme: null,
    pronouns: typeof u.pronouns === "string" ? u.pronouns.trim() : "",
    bio: typeof u.bio === "string" ? u.bio.trim() : "",
    tag: cdnGuildTag(u.primary_guild ?? u.clan),
    badges: parseDiscordFlags(Number(u.public_flags ?? u.flags ?? 0)),
  };
}

export function parseDstnProfile(id: string, payload: any): DiscordProfile | null {
  const u = payload?.user;
  if (!u) return null;
  const up = payload.user_profile ?? {};
  const bannerHash: string | undefined = up.banner ?? u.banner;
  const tc: number[] | undefined = up.theme_colors;
  const badges: DiscordBadge[] = Array.isArray(payload.badges)
    ? payload.badges.map((b: { description?: string; id?: string; icon: string }) => ({
        label: b.description ?? b.id ?? "Badge",
        icon: `https://cdn.discordapp.com/badge-icons/${b.icon}.png`,
      }))
    : parseDiscordFlags(Number(u.public_flags ?? 0));

  return {
    id,
    username: u.username ?? null,
    displayName: u.global_name ?? u.username ?? null,
    avatar: cdnAvatar(id, u.avatar),
    banner: cdnBanner(id, bannerHash),
    bannerColor: typeof up.accent_color === "number" ? hex(up.accent_color) : typeof u.accent_color === "number" ? hex(u.accent_color) : null,
    decoration: u.avatar_decoration_data?.asset
      ? `https://cdn.discordapp.com/avatar-decoration-presets/${u.avatar_decoration_data.asset}.png?size=240&passthrough=true`
      : null,
    theme: Array.isArray(tc) && tc.length === 2 ? [hex(tc[0]), hex(tc[1])] : null,
    pronouns: typeof up.pronouns === "string" ? up.pronouns.trim() : "",
    bio: typeof up.bio === "string" ? up.bio.trim() : "",
    tag: cdnGuildTag(u.primary_guild),
    badges,
  };
}

export function dedupeBadges(...lists: (DiscordBadge[] | undefined)[]): DiscordBadge[] {
  const seen = new Set<string>();
  const out: DiscordBadge[] = [];
  for (const list of lists) {
    for (const b of list ?? []) {
      const key = `${b.label.toLowerCase()}|${b.icon}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(b);
      }
    }
  }
  return out;
}

export function mergeDiscordProfiles(primary: DiscordProfile | null, secondary: DiscordProfile | null): DiscordProfile | null {
  if (!primary) return secondary;
  if (!secondary) return primary;
  return {
    id: primary.id || secondary.id,
    username: primary.username ?? secondary.username,
    displayName: primary.displayName ?? secondary.displayName,
    avatar: primary.avatar ?? secondary.avatar,
    banner: primary.banner ?? secondary.banner,
    bannerColor: primary.bannerColor ?? secondary.bannerColor,
    decoration: primary.decoration ?? secondary.decoration,
    theme: primary.theme ?? secondary.theme,
    pronouns: primary.pronouns || secondary.pronouns,
    bio: primary.bio || secondary.bio,
    tag: primary.tag ?? secondary.tag,
    badges: dedupeBadges(primary.badges, secondary.badges),
  };
}
