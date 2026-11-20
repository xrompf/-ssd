export const DISCORD_ID = "1044645799746883615";
export const GITHUB = "xrompf";
export const COUNTER = "https://counter.x8r.dev";

// xrompf's GitHub account id so avatar resolves directly and survives renames
export const GITHUB_ID = 148499988;
export const avatar = (size = 256) => `https://avatars.githubusercontent.com/u/${GITHUB_ID}?s=${size}`;

export const FALLBACK_REPOS = [
  {
    name: "PastPaperGenie",
    html_url: "https://github.com/xrompf/PastPaperGenie",
    description: "Web platform with anime browser and tools.",
    language: "HTML",
    stargazers_count: 7,
    fork: false,
    pushed_at: "2026-04-01T00:00:00Z",
    topics: ["anime", "web"],
  },
  {
    name: "caelestia-infinite-desktop",
    html_url: "https://github.com/xrompf/caelestia-infinite-desktop",
    description: "hyprland-infinite-desktop-v2 ported to caelestia hyprland by me.",
    language: "Python",
    stargazers_count: 4,
    fork: false,
    pushed_at: "2026-03-01T00:00:00Z",
    topics: ["hyprland", "caelestia"],
  },
  {
    name: "xrompf-dots",
    html_url: "https://github.com/xrompf/xrompf-dots",
    description: "Personal linux rice configuration and dotfiles.",
    language: "Shell",
    stargazers_count: 4,
    fork: false,
    pushed_at: "2026-02-01T00:00:00Z",
    topics: ["dotfiles", "linux"],
  },
  {
    name: "Pastpapergenie-v3",
    html_url: "https://github.com/xrompf/Pastpapergenie-v3",
    description: "Clean modern web proxy with games, apps and features.",
    language: "HTML",
    stargazers_count: 4,
    fork: false,
    pushed_at: "2026-01-15T00:00:00Z",
    topics: [],
  },
  {
    name: "xrompf.github.io",
    html_url: "https://github.com/xrompf/xrompf.github.io",
    description: "Personal website hosted on GitHub Pages.",
    language: "HTML",
    stargazers_count: 4,
    fork: false,
    pushed_at: "2026-01-01T00:00:00Z",
    topics: [],
  },
];

export type Social = { key: "youtube" | "tiktok" | "discord" | "github"; label: string; href: string };

export const SOCIALS: Social[] = [
  { key: "youtube", label: "youtube", href: "https://youtube.com/@xrompf" },
  { key: "tiktok", label: "tiktok", href: "https://tiktok.com/@xrompf" },
  { key: "discord", label: "discord", href: `https://discord.com/users/${DISCORD_ID}` },
  { key: "github", label: "github", href: `https://github.com/${GITHUB}` },
];

export type ButtonItem = { src: string; alt: string; href?: string; live?: boolean };

export const BUTTONS: ButtonItem[] = [
  { src: "/img/button.gif", alt: "xrompf", live: true },
  { src: "/img/buttons/geeked.png", alt: "geeked.wtf", href: "https://geeked.wtf/" },
  { src: "/img/buttons/github.png", alt: "GitHub", href: "https://github.com/xrompf" },
  { src: "/img/buttons/discord.png", alt: "Discord", href: `https://discord.com/users/${DISCORD_ID}` },
  { src: "/img/buttons/spotify.png", alt: "Spotify", href: "https://spotify.com/" },
  { src: "/img/buttons/steam.png", alt: "Steam", href: "https://store.steampowered.com/" },
  { src: "/img/buttons/vscode.png", alt: "VS Code", href: "https://code.visualstudio.com/" },
  { src: "/img/buttons/ublock.png", alt: "uBlock Origin", href: "https://ublockorigin.com/" },
  { src: "/img/buttons/endeavour.png", alt: "EndeavourOS", href: "https://endeavouros.com/" },
  { src: "/img/buttons/minecraft.png", alt: "Minecraft", href: "https://minecraft.net/" },
  { src: "/img/buttons/gd.png", alt: "Geometry Dash", href: "https://store.steampowered.com/app/322170/Geometry_Dash/" },
  { src: "/img/buttons/hollowknight.png", alt: "Hollow Knight", href: "https://store.steampowered.com/app/367520/Hollow_Knight/" },
  { src: "/img/buttons/slqnt.png", alt: "slqnt", href: "https://slqnt.dev" },
  { src: "/img/buttons/rogo.png", alt: "rogo.best", href: "https://rogo.best/" },
  { src: "/img/buttons/spark.png", alt: "spark", href: "https://github.com/problematicdesire" },
  { src: "/img/buttons/proudparrot.png", alt: "proudparrot2", href: "https://github.com/proudparrot2" },
  { src: "/img/buttons/technonyte.png", alt: "technonyte" },
  { src: "/img/buttons/starlight.jpg", alt: "starlight" },
  { src: "/img/buttons/react.png", alt: "React", href: "https://react.dev" },
  { src: "/img/buttons/helium.png", alt: "Helium", href: "https://helium.computer/" },
  { src: "/img/buttons/linux.png", alt: "GNU/Linux", href: "https://www.linux.org/" },
];
