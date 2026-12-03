import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(root, "dist");
const baseHtml = readFileSync(join(distDir, "index.html"), "utf8");

const BASE_ORIGIN = "https://ais-pre-ecwrb2utt5vnd6wee3sdbh-323283199285.europe-west2.run.app";

const ROUTES = [
  {
    slug: "movies",
    title: "Movies – Trending & Top Rated Films | CouchLoop",
    desc: "Explore trending and top-rated movies in HD and build your personal watchlist on CouchLoop.",
  },
  {
    slug: "series",
    title: "TV Series – Popular & Top Rated Shows | CouchLoop",
    desc: "Watch trending TV series across drama, sci-fi, crime, action, and comedy on CouchLoop.",
  },
  {
    slug: "anime",
    title: "Anime – Subbed & Dubbed Streaming | CouchLoop",
    desc: "Stream popular subtitled and English-dubbed anime series episode by episode on CouchLoop.",
  },
  {
    slug: "community-chat",
    title: "Community Chat – Live Rooms & Profiles | CouchLoop",
    desc: "Join real-time community channels, reply to threads, and connect with members on CouchLoop.",
  },
  {
    slug: "list",
    title: "My Watchlist – Saved Titles | CouchLoop",
    desc: "Access your saved movies, TV shows, and anime ready to watch anytime on CouchLoop.",
  },
  {
    slug: "search",
    title: "Search Movies, Series & Anime | CouchLoop",
    desc: "Search thousands of movies, TV series, and anime titles instantly on CouchLoop.",
  },
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

for (const route of ROUTES) {
  const canonicalUrl = `${BASE_ORIGIN}/${route.slug}`;
  let html = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(route.title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      `<meta name="description" content="${esc(route.desc)}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:title" content="${esc(route.title)}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:description" content="${esc(route.desc)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:title" content="${esc(route.title)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:description" content="${esc(route.desc)}" />`,
    );

  const extraHead = `    <link rel="canonical" href="${canonicalUrl}" />\n    <meta property="og:url" content="${canonicalUrl}" />\n  </head>`;
  html = html.replace("  </head>", extraHead);

  const routeDir = join(distDir, route.slug);
  mkdirSync(routeDir, { recursive: true });
  writeFileSync(join(routeDir, "index.html"), html, "utf8");
  writeFileSync(join(distDir, `${route.slug}.html`), html, "utf8");
}

console.log(`Generated ${ROUTES.length} separate static route pages in dist/`);
