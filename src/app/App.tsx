import { hexFromArgb, sourceColorFromImage } from "@material/material-color-utilities";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { palette, type SchemeName, type ShapeName } from "../render";
import {
  fetchCatalogData,
  formatMovieItem,
  MOVIE_FALLBACKS,
  searchCatalog,
  TV_RECOMMENDATION_FALLBACKS,
} from "../shuttletv/catalog";
import { CatalogBrowser } from "../shuttletv/components/CatalogBrowser";
import { HeroBillboard } from "../shuttletv/components/HeroBillboard";
import { LandscapeShowCard, PosterCard, PosterShelf, Top10Shelf } from "../shuttletv/components/MediaCard";
import { PlayerWorkspace, type PlayerSession } from "../shuttletv/components/PlayerWorkspace";
import type { AnimeItem, HeroSpotlight, MediaItem, NavView, WatchlistItem } from "../shuttletv/types";
import { CommunityChat } from "../chat/CommunityChat";
import { DICTS, type Dict } from "./i18n";
import { MornyeFooter } from "./MornyeViews";
import { Button, Glyph, IconButton, Morph, prefersReducedMotion, Section, useCycle } from "./ui";

gsap.registerPlugin(ScrollTrigger);

const SEEDS = ["#FF5CA8", "#B36CFF", "#5C7CFF", "#2BB3C0", "#3DAA6B", "#C9A800", "#FF8A3D", "#E5484D"];

type Theme = "system" | "light" | "dark";
const CYCLE: ShapeName[] = ["cookie", "clover", "sunny", "flower", "gem", "soft", "cookie12"];
const TV_GENRES = ["All", "Drama", "Sci-Fi", "Crime", "Action", "Comedy"] as const;
const WATCHLIST_KEY = "shuttletv_watchlist_v1";

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}

function useDark(theme: Theme) {
  const [sys, setSys] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const m = matchMedia("(prefers-color-scheme: dark)");
    const on = () => setSys(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return theme === "system" ? sys : theme === "dark";
}

function useWide() {
  const [wide, setWide] = useState(() => innerWidth >= 1100);
  useEffect(() => {
    const on = () => setWide(innerWidth >= 1100);
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  return wide;
}

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());

const VIEW_PATHS: Record<NavView, string> = {
  all: "/",
  movie: "/movies",
  series: "/series",
  anime: "/anime",
  search: "/search",
  list: "/list",
  chat: "/community-chat",
};

const QUICK_SEARCH_TERMS = ["Dune", "Breaking Bad", "Interstellar", "Attack on Titan", "Oppenheimer", "Solo Leveling"];

function parseLocationRoute(): { view: NavView; query: string } {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(window.location.search);
  const q = params.get("q")?.trim() || "";

  if (path === "/movies") return { view: "movie", query: "" };
  if (path === "/series") return { view: "series", query: "" };
  if (path === "/anime") return { view: "anime", query: "" };
  if (path === "/community-chat" || path === "/chat") return { view: "chat", query: "" };
  if (path === "/watchlist" || path === "/list") return { view: "list", query: "" };
  if (path === "/search") return { view: "search", query: q };
  if (q) return { view: "search", query: q };
  return { view: "all", query: "" };
}

function dedupeById<T extends { id: string | number }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = String(item.id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export default function App() {
  const t: Dict = DICTS.en;

  // Material 3 Expressive Theme State
  const [seed, setSeed] = useState<string>(() => read<string>("ep:seed", "#FF5CA8"));
  const [scheme, setScheme] = useState<SchemeName>(() => {
    const saved = read<string>("ep:scheme", "monochrome");
    return Object.prototype.hasOwnProperty.call(t.schemes, saved) ? (saved as SchemeName) : "monochrome";
  });
  const [theme, setTheme] = useState<Theme>(() => read<Theme>("ep:theme", "system"));
  const dark = useDark(theme);
  const wide = useWide();
  const [styleOpen, setStyleOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Movies, Series & Anime Catalog State (synced with URL path)
  const [initialRoute] = useState(() => parseLocationRoute());
  const [currentView, setCurrentView] = useState<NavView>(initialRoute.view);
  const [searchInput, setSearchInput] = useState(initialRoute.query);
  const [activeSearchQuery, setActiveSearchQuery] = useState(initialRoute.query);
  const [searching, setSearching] = useState(Boolean(initialRoute.query));
  const [searchMovieTv, setSearchMovieTv] = useState<MediaItem[]>([]);
  const [searchAnime, setSearchAnime] = useState<AnimeItem[]>([]);

  const [movies, setMovies] = useState<MediaItem[]>(() => MOVIE_FALLBACKS.map((m) => formatMovieItem(m, "movie")));
  const [topRatedMovies, setTopRatedMovies] = useState<MediaItem[]>(() =>
    MOVIE_FALLBACKS.map((m) => formatMovieItem(m, "movie")).reverse(),
  );
  const [series, setSeries] = useState<MediaItem[]>(() =>
    TV_RECOMMENDATION_FALLBACKS.map((s) => formatMovieItem(s, "series")),
  );
  const [topRatedSeries, setTopRatedSeries] = useState<MediaItem[]>(() =>
    TV_RECOMMENDATION_FALLBACKS.map((s) => formatMovieItem(s, "series")).reverse(),
  );
  const [anime, setAnime] = useState<AnimeItem[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);

  const [tvGenreFilter, setTvGenreFilter] = useState<string>("All");
  const [animeType, setAnimeType] = useState<"sub" | "dub">("sub");
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [playerSession, setPlayerSession] = useState<PlayerSession | null>(null);

  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() => read<WatchlistItem[]>(WATCHLIST_KEY, []));
  const searchPageInputRef = useRef<HTMLInputElement>(null);

  // GSAP refs
  const navPillRef = useRef<HTMLElement>(null);
  const navBgRef = useRef<HTMLSpanElement>(null);
  const navItemRefs = useRef<Partial<Record<NavView, HTMLElement | null>>>({});
  const contentWrapRef = useRef<HTMLDivElement>(null);
  const toastRef = useRef<HTMLDivElement>(null);

  useEffect(() => write("ep:seed", seed), [seed]);
  useEffect(() => write("ep:scheme", scheme), [scheme]);
  useEffect(() => write("ep:theme", theme), [theme]);
  useEffect(() => write(WATCHLIST_KEY, watchlist), [watchlist]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  // GSAP toast entrance
  useEffect(() => {
    if (!toast || !toastRef.current || prefersReducedMotion()) return;
    const tween = gsap.fromTo(
      toastRef.current,
      { y: 64, opacity: 0, scale: 0.94 },
      { y: 0, opacity: 1, scale: 1, duration: 0.4, ease: "back.out(1.6)" },
    );
    return () => {
      tween.kill();
    };
  }, [toast]);

  const p = useMemo(() => palette(seed, scheme, dark), [seed, scheme, dark]);
  useEffect(() => {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(p)) root.style.setProperty(`--${kebab(k)}`, v);
    root.style.colorScheme = dark ? "dark" : "light";
    root.dataset.theme = dark ? "dark" : "light";
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", p.surface || seed);
  }, [p, dark, seed]);

  // Dynamic SEO metadata & canonical URL resolution
  useEffect(() => {
    let pageTitle = "CouchLoop – Stream Movies, Series, Anime & Community Chat";
    let pageDesc =
      "Discover trending movies, TV series, and anime in HD, save your watchlist, and connect in real-time rooms with CouchLoop Community Chat.";

    if (playerSession) {
      const playingTitle = playerSession.kind === "media" ? playerSession.item.name : playerSession.title;
      pageTitle = `${playingTitle} – Watch on CouchLoop`;
      pageDesc = `Stream ${playingTitle} in HD with instant episode and server switching on CouchLoop.`;
    } else if (currentView === "search") {
      pageTitle = activeSearchQuery
        ? `Search: ${activeSearchQuery} – CouchLoop`
        : "Search Movies, Series & Anime | CouchLoop";
      pageDesc = activeSearchQuery
        ? `Browse movies, TV series, and anime matching "${activeSearchQuery}" on CouchLoop.`
        : "Search thousands of movies, TV series, and anime titles instantly on CouchLoop.";
    } else if (currentView === "movie") {
      pageTitle = "Movies – Trending & Top Rated Films | CouchLoop";
      pageDesc = "Explore trending and top-rated movies in HD and build your personal watchlist on CouchLoop.";
    } else if (currentView === "series") {
      pageTitle = "TV Series – Popular & Top Rated Shows | CouchLoop";
      pageDesc = "Watch trending TV series across drama, sci-fi, crime, action, and comedy on CouchLoop.";
    } else if (currentView === "anime") {
      pageTitle = "Anime – Subbed & Dubbed Streaming | CouchLoop";
      pageDesc = "Stream popular subtitled and English-dubbed anime series episode by episode on CouchLoop.";
    } else if (currentView === "list") {
      pageTitle = "My Watchlist – Saved Titles | CouchLoop";
      pageDesc = "Access your saved movies, TV shows, and anime ready to watch anytime on CouchLoop.";
    } else if (currentView === "chat") {
      pageTitle = "Community Chat – Live Rooms & Profiles | CouchLoop";
      pageDesc = "Join real-time community channels, reply to threads, and connect with members on CouchLoop.";
    }

    document.title = pageTitle;

    const canonicalUrl = `${window.location.origin}${VIEW_PATHS[currentView]}`;
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    const setMeta = (attr: "name" | "property", key: string, content: string) => {
      let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };

    setMeta("name", "description", pageDesc);
    setMeta("property", "og:url", canonicalUrl);
    setMeta("property", "og:title", pageTitle);
    setMeta("property", "og:description", pageDesc);
    setMeta("name", "twitter:title", pageTitle);
    setMeta("name", "twitter:description", pageDesc);
  }, [currentView, activeSearchQuery, playerSession]);

  useEffect(() => {
    let alive = true;
    fetchCatalogData().then((data) => {
      if (!alive) return;
      setMovies(data.movies);
      setTopRatedMovies(data.topRatedMovies);
      setSeries(data.series);
      setTopRatedSeries(data.topRatedSeries);
      setAnime(data.anime);
      setCatalogLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // GSAP sliding navbar active pill indicator
  const showActiveNav = !playerSession && currentView !== "search";
  useEffect(() => {
    const bg = navBgRef.current;
    if (!bg) return;
    const btn = showActiveNav ? navItemRefs.current[currentView] : null;
    if (!btn) {
      gsap.to(bg, { opacity: 0, duration: 0.2, ease: "power2.out" });
      return;
    }
    const x = btn.offsetLeft - 4;
    const width = btn.offsetWidth;
    if (prefersReducedMotion()) {
      gsap.set(bg, { x, width, opacity: 1 });
    } else {
      gsap.to(bg, {
        x,
        width,
        opacity: 1,
        duration: 0.42,
        ease: "back.out(1.4)",
      });
    }
  }, [currentView, showActiveNav, watchlist.length, wide]);

  // GSAP ScrollTrigger & staggered view animations for catalog shelves and cards
  useEffect(() => {
    if (!contentWrapRef.current || playerSession || currentView === "chat" || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      const shelves = gsap.utils.toArray<HTMLElement>(".stv-shelf", contentWrapRef.current!);
      shelves.forEach((shelf, idx) => {
        const head = shelf.querySelector(".stv-shelf-head");
        const cards = shelf.querySelectorAll(".stv-card, .stv-landscape-card");
        if (idx === 0) {
          if (head) {
            gsap.fromTo(
              head,
              { y: 14, opacity: 0 },
              { y: 0, opacity: 1, duration: 0.42, ease: "power3.out", clearProps: "transform" },
            );
          }
          if (cards.length > 0) {
            gsap.fromTo(
              cards,
              { y: 20, opacity: 0, scale: 0.96 },
              {
                y: 0,
                opacity: 1,
                scale: 1,
                duration: 0.48,
                stagger: 0.03,
                ease: "power3.out",
                clearProps: "transform",
              },
            );
          }
        } else {
          gsap.fromTo(
            shelf,
            { y: 26, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.52,
              ease: "power3.out",
              clearProps: "transform",
              scrollTrigger: {
                trigger: shelf,
                start: "top 88%",
                once: true,
              },
            },
          );
        }
      });
    }, contentWrapRef);

    return () => ctx.revert();
  }, [currentView, activeSearchQuery, playerSession, searching, catalogLoaded]);

  const executeSearch = useCallback(async (rawQuery: string, pushUrl = true) => {
    const q = rawQuery.trim();
    setPlayerSession(null);
    setCurrentView("search");
    setSearchInput(q);
    setActiveSearchQuery(q);

    const targetUrl = q ? `/search?q=${encodeURIComponent(q)}` : "/search";
    if (pushUrl && `${window.location.pathname}${window.location.search}` !== targetUrl) {
      window.history.pushState(null, "", targetUrl);
    }

    if (!q) {
      setSearchMovieTv([]);
      setSearchAnime([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    try {
      const { movieTvResults, animeResults } = await searchCatalog(q);
      setSearchMovieTv(movieTvResults);
      setSearchAnime(animeResults);
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (initialRoute.query) {
      executeSearch(initialRoute.query, false);
    }
  }, [initialRoute.query, executeSearch]);

  const switchView = useCallback((next: NavView) => {
    setPlayerSession(null);
    if (next !== "search") {
      setActiveSearchQuery("");
    }
    setCurrentView(next);
    const targetPath = VIEW_PATHS[next];
    if (window.location.pathname !== targetPath || window.location.search) {
      window.history.pushState(null, "", targetPath);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const navigateByPath = useCallback(
    (path: string) => {
      const clean = path.split("?")[0].replace(/\/+$/, "") || "/";
      if (clean === "/movies") switchView("movie");
      else if (clean === "/series") switchView("series");
      else if (clean === "/anime") switchView("anime");
      else if (clean === "/community-chat" || clean === "/chat") switchView("chat");
      else if (clean === "/search") switchView("search");
      else if (clean === "/watchlist" || clean === "/list") switchView("list");
      else switchView("all");
    },
    [switchView],
  );

  useEffect(() => {
    const onPopState = () => {
      const next = parseLocationRoute();
      setPlayerSession(null);
      setCurrentView(next.view);
      if (next.view === "search" && next.query) {
        executeSearch(next.query, false);
      } else {
        setActiveSearchQuery("");
        setSearchInput("");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [executeSearch]);

  useEffect(() => {
    if (currentView === "search") {
      const id = setTimeout(() => searchPageInputRef.current?.focus(), 80);
      return () => clearTimeout(id);
    }
  }, [currentView]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName ?? "";
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(targetEl?.isContentEditable);

      if (e.key === "Escape") {
        setStyleOpen(false);
        return;
      }

      if (typing) return;

      if (e.key === "/" || e.key.toLowerCase() === "k") {
        e.preventDefault();
        switchView("search");
        return;
      }

      if (e.key === "1") switchView("all");
      else if (e.key === "2") switchView("movie");
      else if (e.key === "3") switchView("series");
      else if (e.key === "4") switchView("anime");
      else if (e.key === "5") switchView("list");
      else if (e.key === "6") switchView("chat");
      else if (e.key === "7") switchView("search");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [switchView]);

  const savedIds = useMemo(() => new Set(watchlist.map((w) => String(w.id))), [watchlist]);
  const isSaved = useCallback((id: string | number) => savedIds.has(String(id)), [savedIds]);

  const toggleWatchlist = useCallback((item: WatchlistItem) => {
    setWatchlist((prev) => {
      const key = String(item.id);
      const exists = prev.some((w) => String(w.id) === key);
      if (exists) {
        setToast(`Removed "${item.name}" from your list`);
        return prev.filter((w) => String(w.id) !== key);
      }
      setToast(`Added "${item.name}" to your list`);
      return [item, ...prev];
    });
  }, []);

  const openMediaPlayer = useCallback((item: MediaItem) => {
    setPlayerSession({ kind: "media", item });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openAnimePlayer = useCallback((id: number, title: string, episodes: number) => {
    setPlayerSession({ kind: "anime", id, title, episodes: episodes || 12, startEp: 1 });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const runSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) {
      switchView("search");
      return;
    }
    await executeSearch(q, true);
  };

  const heroPool = useMemo<HeroSpotlight[]>(() => {
    const pool: HeroSpotlight[] = [];
    movies.slice(0, 4).forEach((m) => {
      pool.push({
        title: m.name,
        meta: `${m.year || "2024"} · Movie · ${(m.genres || []).slice(0, 2).join(" / ") || "HD"}`,
        summary: m.description,
        backdrop: m.backdrop,
        poster: m.poster,
        raw: m,
        onPlay: () => openMediaPlayer(m),
      });
    });
    series.slice(0, 2).forEach((s) => {
      pool.push({
        title: s.name,
        meta: `${s.year || "2024"} · Series · ${(s.genres || []).slice(0, 2).join(" / ") || "HD"}`,
        summary: s.description,
        backdrop: s.backdrop,
        poster: s.poster,
        raw: s,
        onPlay: () => openMediaPlayer(s),
      });
    });
    anime.slice(0, 2).forEach((a) => {
      const title = a.title?.english || a.title?.romaji || "Anime";
      const eps = a.episodes || 12;
      const poster = a.coverImage?.large || "";
      pool.push({
        title,
        meta: `${eps} Episodes · Anime · MegaPlay`,
        summary: "Watch subtitled or dubbed anime streams instantly via MegaPlay.",
        backdrop: a.bannerImage || poster,
        poster,
        raw: { id: a.id, name: title, kind: "anime", episodes: eps, poster },
        onPlay: () => openAnimePlayer(a.id, title, eps),
      });
    });
    return pool;
  }, [movies, series, anime, openMediaPlayer, openAnimePlayer]);

  useEffect(() => {
    if (heroPool.length <= 1) return;
    const id = setInterval(() => {
      setSpotlightIndex((i) => (i + 1) % heroPool.length);
    }, 8500);
    return () => clearInterval(id);
  }, [heroPool.length]);

  const tvRecsPool = useMemo(() => {
    const base = [...series, ...TV_RECOMMENDATION_FALLBACKS.map((s) => formatMovieItem(s, "series"))];
    const unique = dedupeById(base);
    if (tvGenreFilter === "All") return unique.slice(0, 4);
    const filtered = unique.filter((s) =>
      (s.genres || []).some((g) => g.toLowerCase().includes(tvGenreFilter.toLowerCase())),
    );
    return (filtered.length > 0 ? filtered : unique).slice(0, 4);
  }, [series, tvGenreFilter]);

  const fromImage = async (f: File) => {
    const url = URL.createObjectURL(f);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const argb = await sourceColorFromImage(img);
      setSeed(hexFromArgb(argb).toUpperCase());
    } catch {
      setToast(t.failed);
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const navItems: { id: NavView; label: string; badge?: number }[] = [
    { id: "all", label: "Home" },
    { id: "movie", label: "Movies" },
    { id: "series", label: "Series" },
    { id: "anime", label: "Anime" },
    { id: "list", label: "List", badge: watchlist.length },
    { id: "chat", label: "Community Chat" },
  ];

  const isHomeCatalog = !playerSession && currentView === "all";

  return (
    <div className="app">
      <Backdrop />

      <header className="topbar">
        <a
          href="/"
          className="logo"
          style={{ textDecoration: "none" }}
          onClick={(e) => {
            e.preventDefault();
            switchView("all");
          }}
        >
          <Logo />
        </a>

        <nav ref={navPillRef} className="nav-pill" aria-label="Main navigation">
          <span
            ref={navBgRef}
            className="nav-item-bg"
            style={{ top: 4, bottom: 4, left: 4, right: "auto", opacity: 0, pointerEvents: "none" }}
            aria-hidden="true"
          />
          {navItems.map((item) => {
            const active = showActiveNav && currentView === item.id;
            return (
              <a
                key={item.id}
                ref={(el) => {
                  navItemRefs.current[item.id] = el;
                }}
                href={VIEW_PATHS[item.id]}
                className={`nav-item${active ? " on" : ""}`}
                onClick={(e) => {
                  e.preventDefault();
                  switchView(item.id);
                }}
              >
                <span className="nav-item-label" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span>{item.label}</span>
                  {typeof item.badge === "number" && <span className="stv-nav-badge">{item.badge}</span>}
                </span>
              </a>
            );
          })}
        </nav>

        <div className="actions">
          <IconButton
            icon="search"
            title="Search catalog (/)"
            onClick={() => switchView("search")}
            active={!playerSession && currentView === "search"}
          />
          <IconButton icon="palette" title={t.style} onClick={() => setStyleOpen((v) => !v)} active={styleOpen} />
          <IconButton
            icon={theme === "dark" ? "dark_mode" : theme === "light" ? "light_mode" : "contrast"}
            title={`${t.theme}: ${t[theme]}`}
            onClick={() =>
              setTheme(theme === "system" ? (dark ? "light" : "dark") : theme === "dark" ? "light" : "system")
            }
          />
        </div>
      </header>

      <div className="mornye-body">
        <main id="top" className="stv-shell">
          <div ref={contentWrapRef} className="wrap">
            {playerSession ? (
              <PlayerWorkspace
                session={playerSession}
                animeType={animeType}
                onChangeAnimeType={setAnimeType}
                onClose={() => setPlayerSession(null)}
              />
            ) : isHomeCatalog ? (
              <>
                <HeroBillboard
                  pool={heroPool}
                  spotlightIndex={spotlightIndex}
                  onSelectIndex={setSpotlightIndex}
                  isSaved={isSaved}
                  onToggleWatchlist={toggleWatchlist}
                />

                <section className="stv-shelf">
                  <div className="stv-shelf-head">
                    <h2>
                      <em>Trending</em> movies
                    </h2>
                    <button type="button" className="stv-shelf-link" onClick={() => switchView("movie")}>
                      <span>View all</span>
                      <span className="ms" style={{ fontSize: 18 }}>
                        chevron_right
                      </span>
                    </button>
                  </div>
                  <PosterShelf
                    items={movies}
                    isSaved={isSaved}
                    onToggleWatchlist={toggleWatchlist}
                    onOpenMedia={openMediaPlayer}
                    onOpenAnime={openAnimePlayer}
                  />
                </section>

                <section className="stv-shelf">
                  <div className="stv-shelf-head">
                    <h2>
                      <em>TV show</em> recommendations
                    </h2>
                    <button type="button" className="stv-shelf-link" onClick={() => switchView("series")}>
                      <span>View all</span>
                      <span className="ms" style={{ fontSize: 18 }}>
                        chevron_right
                      </span>
                    </button>
                  </div>
                  <div className="stv-chips-row">
                    {TV_GENRES.map((genre) => (
                      <button
                        key={genre}
                        type="button"
                        className={`filter-chip${tvGenreFilter === genre ? " on" : ""}`}
                        onClick={() => setTvGenreFilter(genre)}
                      >
                        {genre}
                      </button>
                    ))}
                  </div>
                  <div className="stv-landscape-grid">
                    {tvRecsPool.map((show) => (
                      <LandscapeShowCard key={show.id} show={show} onOpenMedia={openMediaPlayer} />
                    ))}
                  </div>
                </section>

                <section className="stv-shelf">
                  <div className="stv-shelf-head">
                    <h2>
                      <em>Top 10</em> movies
                    </h2>
                  </div>
                  <Top10Shelf
                    items={movies}
                    isSaved={isSaved}
                    onToggleWatchlist={toggleWatchlist}
                    onOpenMedia={openMediaPlayer}
                    onOpenAnime={openAnimePlayer}
                  />
                </section>

                <section className="stv-shelf">
                  <div className="stv-shelf-head">
                    <h2>
                      <em>Trending</em> series
                    </h2>
                    <button type="button" className="stv-shelf-link" onClick={() => switchView("series")}>
                      <span>View all</span>
                      <span className="ms" style={{ fontSize: 18 }}>
                        chevron_right
                      </span>
                    </button>
                  </div>
                  <PosterShelf
                    items={series}
                    isSaved={isSaved}
                    onToggleWatchlist={toggleWatchlist}
                    onOpenMedia={openMediaPlayer}
                    onOpenAnime={openAnimePlayer}
                  />
                </section>

                <section className="stv-shelf">
                  <div className="stv-shelf-head">
                    <h2>
                      <em>Top 10</em> shows
                    </h2>
                  </div>
                  <Top10Shelf
                    items={series}
                    isSaved={isSaved}
                    onToggleWatchlist={toggleWatchlist}
                    onOpenMedia={openMediaPlayer}
                    onOpenAnime={openAnimePlayer}
                  />
                </section>

                <section className="stv-shelf">
                  <div className="stv-shelf-head">
                    <h2>
                      <em>Recommended</em> anime
                    </h2>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className={`filter-chip${animeType === "sub" ? " on" : ""}`}
                        onClick={() => setAnimeType("sub")}
                      >
                        Subtitled (Sub)
                      </button>
                      <button
                        type="button"
                        className={`filter-chip${animeType === "dub" ? " on" : ""}`}
                        onClick={() => setAnimeType("dub")}
                      >
                        English (Dub)
                      </button>
                      <button type="button" className="stv-shelf-link" onClick={() => switchView("anime")}>
                        <span>View all</span>
                        <span className="ms" style={{ fontSize: 18 }}>
                          chevron_right
                        </span>
                      </button>
                    </div>
                  </div>
                  {anime.length > 0 ? (
                    <PosterShelf
                      items={anime}
                      isSaved={isSaved}
                      onToggleWatchlist={toggleWatchlist}
                      onOpenMedia={openMediaPlayer}
                      onOpenAnime={openAnimePlayer}
                    />
                  ) : (
                    <div className="stv-empty">
                      {catalogLoaded ? "Anime feed temporarily unavailable." : "Loading anime catalog..."}
                    </div>
                  )}
                </section>

                {anime.length > 0 && (
                  <section className="stv-shelf">
                    <div className="stv-shelf-head">
                      <h2>
                        <em>Top 10</em> anime
                      </h2>
                    </div>
                    <Top10Shelf
                      items={anime}
                      isSaved={isSaved}
                      onToggleWatchlist={toggleWatchlist}
                      onOpenMedia={openMediaPlayer}
                      onOpenAnime={openAnimePlayer}
                    />
                  </section>
                )}

                <section className="stv-shelf">
                  <div className="stv-shelf-head">
                    <h2>
                      <em>Top rated</em> movies
                    </h2>
                  </div>
                  <PosterShelf
                    items={topRatedMovies}
                    isSaved={isSaved}
                    onToggleWatchlist={toggleWatchlist}
                    onOpenMedia={openMediaPlayer}
                    onOpenAnime={openAnimePlayer}
                  />
                </section>

                <section className="stv-shelf">
                  <div className="stv-shelf-head">
                    <h2>
                      <em>Top rated</em> series
                    </h2>
                  </div>
                  <PosterShelf
                    items={topRatedSeries}
                    isSaved={isSaved}
                    onToggleWatchlist={toggleWatchlist}
                    onOpenMedia={openMediaPlayer}
                    onOpenAnime={openAnimePlayer}
                  />
                </section>
              </>
            ) : currentView === "search" ? (
              <section className="stv-shelf">
                <div className="stv-shelf-head">
                  <h2>
                    {activeSearchQuery ? (
                      <>
                        Results for <em>“{activeSearchQuery}”</em>
                      </>
                    ) : (
                      <>
                        <em>Search</em> catalog
                      </>
                    )}
                  </h2>
                  {activeSearchQuery && (
                    <button
                      type="button"
                      className="btn tonal"
                      onClick={() => executeSearch("", true)}
                    >
                      <span className="ms">close</span>
                      <span>Clear search</span>
                    </button>
                  )}
                </div>

                <div className="stv-search-page-card">
                  <form className="stv-search-page-form" onSubmit={runSearch}>
                    <Glyph name="search" size={20} />
                    <input
                      ref={searchPageInputRef}
                      type="search"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search movies, series, anime..."
                      aria-label="Search movies, series, and anime"
                    />
                    <button type="submit" className="btn filled">
                      Search
                    </button>
                  </form>

                  <div className="stv-search-quick">
                    <span className="stv-search-quick-label">Try searching:</span>
                    {QUICK_SEARCH_TERMS.map((term) => (
                      <button
                        key={term}
                        type="button"
                        className={`filter-chip${activeSearchQuery.toLowerCase() === term.toLowerCase() ? " on" : ""}`}
                        onClick={() => executeSearch(term, true)}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>

                {searching ? (
                  <div className="stv-empty">Searching movies, series, and anime...</div>
                ) : !activeSearchQuery ? (
                  <div className="stv-empty">
                    Enter a title above to search across all movies, TV series, and anime.
                  </div>
                ) : searchMovieTv.length === 0 && searchAnime.length === 0 ? (
                  <div className="stv-empty">No results found for “{activeSearchQuery}”.</div>
                ) : (
                  <div className="stv-grid">
                    {searchMovieTv.map((item) => (
                      <PosterCard
                        key={`${item.type}-${item.id}`}
                        item={item}
                        isSaved={isSaved(item.id)}
                        onToggleWatchlist={toggleWatchlist}
                        onOpenMedia={openMediaPlayer}
                        onOpenAnime={openAnimePlayer}
                      />
                    ))}
                    {searchAnime.map((item) => (
                      <PosterCard
                        key={`anime-${item.id}`}
                        item={item}
                        isSaved={isSaved(item.id)}
                        onToggleWatchlist={toggleWatchlist}
                        onOpenMedia={openMediaPlayer}
                        onOpenAnime={openAnimePlayer}
                      />
                    ))}
                  </div>
                )}
              </section>
            ) : currentView === "movie" || currentView === "series" || currentView === "anime" ? (
              <CatalogBrowser
                mode={currentView}
                animeType={animeType}
                onChangeAnimeType={setAnimeType}
                isSaved={isSaved}
                onToggleWatchlist={toggleWatchlist}
                onOpenMedia={openMediaPlayer}
                onOpenAnime={openAnimePlayer}
              />
            ) : currentView === "chat" ? (
              <CommunityChat onToast={setToast} />
            ) : (
              <section className="stv-shelf">
                <div className="stv-shelf-head">
                  <h2>
                    <em>My</em> watchlist
                  </h2>
                </div>
                {watchlist.length > 0 ? (
                  <div className="stv-grid">
                    {watchlist.map((item) => (
                      <PosterCard
                        key={String(item.id)}
                        item={item}
                        isSaved={isSaved(item.id)}
                        onToggleWatchlist={toggleWatchlist}
                        onOpenMedia={openMediaPlayer}
                        onOpenAnime={openAnimePlayer}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="stv-empty">
                    Your watchlist is empty. Click <strong>+</strong> on any poster to save titles for later.
                  </div>
                )}
              </section>
            )}
          </div>
        </main>

        <MornyeFooter onNavigate={navigateByPath} />
      </div>

      {styleOpen && (
        <Sheet key="style-sheet" wide={wide} title={t.style} onClose={() => setStyleOpen(false)} t={t}>
          <Section title={t.seed}>
            <div className="swatches">
              {SEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`swatch${seed.toUpperCase() === s ? " on" : ""}`}
                  style={{ background: s }}
                  onClick={() => setSeed(s)}
                  onMouseEnter={(e) => {
                    if (!prefersReducedMotion()) gsap.to(e.currentTarget, { scale: 1.1, duration: 0.22, ease: "back.out(2)" });
                  }}
                  onMouseLeave={(e) => {
                    if (!prefersReducedMotion()) gsap.to(e.currentTarget, { scale: 1, duration: 0.22, ease: "power2.out" });
                  }}
                  aria-label={s}
                >
                  {seed.toUpperCase() === s && <Glyph name="check" size={20} />}
                </button>
              ))}
              <label
                className={`swatch custom${!SEEDS.includes(seed.toUpperCase()) ? " on" : ""}`}
                title={t.custom}
                style={{ background: seed }}
              >
                <Glyph name="palette" size={20} />
                <input type="color" value={seed} onChange={(e) => setSeed(e.target.value.toUpperCase())} />
              </label>
            </div>
            <label className="from-avatar file">
              <Glyph name="add_photo_alternate" size={22} />
              {t.fromImage}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) fromImage(f);
                  e.target.value = "";
                }}
              />
            </label>
          </Section>

          <Section title={t.scheme}>
            <div className="chips-wrap">
              {(Object.keys(t.schemes) as SchemeName[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`filter-chip${scheme === s ? " on" : ""}`}
                  onClick={() => setScheme(s)}
                >
                  {scheme === s && <Glyph name="check" size={18} />}
                  {t.schemes[s]}
                </button>
              ))}
            </div>
          </Section>

          <Section>
            <Button
              kind="text"
              icon="restart_alt"
              onClick={() => {
                setSeed("#FF5CA8");
                setScheme("monochrome");
                setTheme("system");
              }}
            >
              {t.reset}
            </Button>
          </Section>
        </Sheet>
      )}

      {toast && (
        <div ref={toastRef} className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

function Logo() {
  const shape = useCycle(CYCLE, 2600);
  const markRef = useRef<HTMLSpanElement>(null);

  return (
    <>
      <span
        ref={markRef}
        className="logo-mark"
        onMouseEnter={() => {
          if (!markRef.current || prefersReducedMotion()) return;
          gsap.to(markRef.current, { rotation: "+=90", scale: 1.12, duration: 0.45, ease: "back.out(1.8)" });
        }}
        onMouseLeave={() => {
          if (!markRef.current || prefersReducedMotion()) return;
          gsap.to(markRef.current, { scale: 1, duration: 0.35, ease: "power2.out" });
        }}
      >
        <Morph shape={shape} size={34} />
      </span>
      <span className="logo-text">CouchLoop</span>
    </>
  );
}

function Backdrop() {
  const a = useCycle(CYCLE, 5200);
  const b = useCycle([...CYCLE].reverse(), 6100);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!wrapRef.current || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.to(".bd-a", {
        y: 28,
        x: -18,
        duration: 7,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
      gsap.to(".bd-b", {
        y: -24,
        x: 20,
        duration: 8.5,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }, wrapRef);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={wrapRef} className="backdrop" aria-hidden="true">
      <Morph shape={a} size={620} className="bd bd-a" />
      <Morph shape={b} size={420} className="bd bd-b" />
    </div>
  );
}

function Sheet({
  title,
  children,
  onClose,
  wide,
  t,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide: boolean;
  t: Dict;
}) {
  const asideRef = useRef<HTMLElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    if (scrimRef.current) {
      gsap.fromTo(scrimRef.current, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: "power2.out" });
    }
    if (asideRef.current) {
      const from = wide ? { x: 480, opacity: 0.4 } : { y: 360, opacity: 0.5 };
      gsap.fromTo(
        asideRef.current,
        from,
        { x: 0, y: 0, opacity: 1, duration: 0.42, ease: "power3.out" },
      );
    }
  }, [wide]);

  return (
    <>
      {!wide && <div ref={scrimRef} className="scrim sheet-scrim" onClick={onClose} />}
      <aside ref={asideRef} className={`sheet${wide ? " side" : " bottom"}`}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <IconButton icon="close" title={t.close} onClick={onClose} />
        </div>
        <div className="sheet-body">{children}</div>
      </aside>
    </>
  );
}
