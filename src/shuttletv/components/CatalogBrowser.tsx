import gsap from "gsap";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { prefersReducedMotion } from "../../app/ui";
import {
  ANIME_GENRES,
  fetchAnimePage,
  fetchMediaPage,
  MOVIE_GENRES,
  MOVIE_YEARS,
  SERIES_GENRES,
  SERIES_YEARS,
  type AnimeSort,
  type CinemetaSort,
} from "../catalog";
import type { AnimeItem, MediaItem, WatchlistItem } from "../types";
import { PosterCard, type CatalogCardItem } from "./MediaCard";

interface CatalogBrowserProps {
  mode: "movie" | "series" | "anime";
  animeType: "sub" | "dub";
  onChangeAnimeType: (t: "sub" | "dub") => void;
  isSaved: (id: string | number) => boolean;
  onToggleWatchlist: (payload: WatchlistItem) => void;
  onOpenMedia: (item: MediaItem) => void;
  onOpenAnime: (id: number, title: string, episodes: number) => void;
}

function buildPageButtons(current: number, knownLastPage: number | null, hasNext: boolean): (number | "...")[] {
  const pages: (number | "...")[] = [];
  if (knownLastPage !== null) {
    if (knownLastPage <= 7) {
      for (let i = 1; i <= knownLastPage; i++) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (current > 3) pages.push("...");
    const start = Math.max(2, current - 1);
    const end = Math.min(knownLastPage - 1, current + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (current < knownLastPage - 2) pages.push("...");
    pages.push(knownLastPage);
    return pages;
  }

  // Open-ended catalog (Cinemeta skip): show window around current page
  pages.push(1);
  if (current > 4) pages.push("...");
  const start = Math.max(2, current - 2);
  const end = hasNext ? current + 2 : current;
  for (let i = start; i <= end; i++) {
    if (i > 1) pages.push(i);
  }
  return pages;
}

export function CatalogBrowser({
  mode,
  animeType,
  onChangeAnimeType,
  isSaved,
  onToggleWatchlist,
  onOpenMedia,
  onOpenAnime,
}: CatalogBrowserProps) {
  const [page, setPage] = useState(1);
  const [jumpInput, setJumpInput] = useState("1");

  const [mediaSort, setMediaSort] = useState<CinemetaSort>("top");
  const [animeSort, setAnimeSort] = useState<AnimeSort>("POPULARITY_DESC");
  const [genre, setGenre] = useState<string>("All");
  const [year, setYear] = useState<string>("2025");

  const [items, setItems] = useState<CatalogCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasNextPage, setHasNextPage] = useState(true);
  const [lastPage, setLastPage] = useState<number | null>(null);
  const [totalCount, setTotalCount] = useState<number | null>(null);

  const gridRef = useRef<HTMLDivElement>(null);
  const topAnchorRef = useRef<HTMLElement>(null);

  // Reset to page 1 and default filters when switching between Movies / Series / Anime tabs
  useEffect(() => {
    setPage(1);
    setJumpInput("1");
    setGenre("All");
    setMediaSort("top");
    setAnimeSort("POPULARITY_DESC");
    setLastPage(null);
    setTotalCount(null);
  }, [mode]);

  useEffect(() => {
    setJumpInput(String(page));
  }, [page]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const run = async () => {
      if (mode === "anime") {
        const res = await fetchAnimePage({ page, sort: animeSort, genre });
        if (cancelled) return;
        setItems(res.items);
        setHasNextPage(res.hasNextPage);
        setLastPage(res.lastPage || 1);
        setTotalCount(res.total || null);
      } else {
        const res = await fetchMediaPage({
          type: mode,
          page,
          sort: mediaSort,
          genre,
          year,
        });
        if (cancelled) return;
        setItems(res.items);
        setHasNextPage(res.hasNextPage);
        setLastPage(null);
        setTotalCount(null);
      }
      setLoading(false);
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [mode, page, mediaSort, animeSort, genre, year]);

  // GSAP stagger reveal on grid posters when page loads
  useEffect(() => {
    if (loading || !gridRef.current || prefersReducedMotion()) return;
    const cards = gridRef.current.querySelectorAll(".stv-card");
    if (!cards.length) return;
    const tween = gsap.fromTo(
      cards,
      { y: 18, opacity: 0, scale: 0.96 },
      {
        y: 0,
        opacity: 1,
        scale: 1,
        duration: 0.4,
        stagger: 0.016,
        ease: "power3.out",
        clearProps: "transform",
      },
    );
    return () => {
      tween.kill();
    };
  }, [loading, items, page, mode]);

  const goToPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, lastPage ? Math.min(lastPage, nextPage) : nextPage);
      if (clamped === page) return;
      setPage(clamped);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [page, lastPage],
  );

  // Keyboard Left / Right page flipping when not typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      if (e.key === "ArrowLeft" && page > 1) {
        e.preventDefault();
        goToPage(page - 1);
      } else if (e.key === "ArrowRight" && hasNextPage) {
        e.preventDefault();
        goToPage(page + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page, hasNextPage, goToPage]);

  const handleJump = (e: FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(jumpInput, 10);
    if (!Number.isNaN(num) && num >= 1) {
      goToPage(num);
    }
  };

  const genres = mode === "anime" ? ANIME_GENRES : mode === "series" ? SERIES_GENRES : MOVIE_GENRES;
  const years = mode === "series" ? SERIES_YEARS : MOVIE_YEARS;
  const pageButtons = useMemo(() => buildPageButtons(page, lastPage, hasNextPage), [page, lastPage, hasNextPage]);

  const renderPagination = (position: "top" | "bottom") => (
    <nav className={`stv-pagination ${position}`} aria-label="Catalog pagination">
      <div className="stv-page-group">
        <button
          type="button"
          className="stv-page-btn"
          disabled={page <= 1 || loading}
          onClick={() => goToPage(1)}
          title="First page"
          aria-label="First page"
        >
          <span className="ms" style={{ fontSize: 18 }}>
            first_page
          </span>
        </button>
        <button
          type="button"
          className="stv-page-btn"
          disabled={page <= 1 || loading}
          onClick={() => goToPage(page - 1)}
          title="Previous page"
          aria-label="Previous page"
        >
          <span className="ms" style={{ fontSize: 18 }}>
            chevron_left
          </span>
          <span className="stv-page-label">Prev</span>
        </button>
      </div>

      <div className="stv-page-numbers">
        {pageButtons.map((btn, idx) =>
          btn === "..." ? (
            <span key={`ell-${idx}`} className="stv-page-ellipsis">
              …
            </span>
          ) : (
            <button
              key={btn}
              type="button"
              className={`stv-page-btn num${btn === page ? " on" : ""}`}
              disabled={loading}
              onClick={() => goToPage(btn)}
              aria-current={btn === page ? "page" : undefined}
            >
              {btn}
            </button>
          ),
        )}
      </div>

      <div className="stv-page-group">
        <button
          type="button"
          className="stv-page-btn"
          disabled={!hasNextPage || loading}
          onClick={() => goToPage(page + 1)}
          title="Next page"
          aria-label="Next page"
        >
          <span className="stv-page-label">Next</span>
          <span className="ms" style={{ fontSize: 18 }}>
            chevron_right
          </span>
        </button>

        {position === "bottom" && (
          <form className="stv-page-jump" onSubmit={handleJump}>
            <label>
              <span>Page</span>
              <input
                type="number"
                min={1}
                max={lastPage ?? undefined}
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                aria-label="Jump to page number"
              />
            </label>
            <button type="submit" className="stv-page-btn" disabled={loading}>
              Go
            </button>
          </form>
        )}
      </div>
    </nav>
  );

  const headingLabel = mode === "movie" ? "movies" : mode === "series" ? "TV series" : "anime";
  const pageStatus =
    lastPage !== null
      ? `Page ${page} of ${lastPage.toLocaleString()}${totalCount ? ` · ${totalCount.toLocaleString()} titles` : ""}`
      : `Page ${page} · ${items.length} titles shown`;

  return (
    <section ref={topAnchorRef} className="stv-shelf">
      <div className="stv-shelf-head">
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <h2>
            <em>All</em> {headingLabel}
          </h2>
          <span className="stv-page-pill">{pageStatus}</span>
        </div>

        <div className="stv-browser-sorts">
          {mode === "anime" ? (
            <>
              {(
                [
                  ["POPULARITY_DESC", "Popular"],
                  ["SCORE_DESC", "Top Rated"],
                  ["TRENDING_DESC", "Trending"],
                  ["START_DATE_DESC", "Newest"],
                ] as [AnimeSort, string][]
              ).map(([s, label]) => (
                <button
                  key={s}
                  type="button"
                  className={`filter-chip${animeSort === s ? " on" : ""}`}
                  onClick={() => {
                    setAnimeSort(s);
                    setPage(1);
                  }}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                className={`filter-chip${animeType === "sub" ? " on" : ""}`}
                onClick={() => onChangeAnimeType("sub")}
              >
                Sub
              </button>
              <button
                type="button"
                className={`filter-chip${animeType === "dub" ? " on" : ""}`}
                onClick={() => onChangeAnimeType("dub")}
              >
                Dub
              </button>
            </>
          ) : (
            <>
              {(
                [
                  ["top", "Popular"],
                  ["imdbRating", "Top Rated"],
                  ["year", "By Year"],
                ] as [CinemetaSort, string][]
              ).map(([s, label]) => (
                <button
                  key={s}
                  type="button"
                  className={`filter-chip${mediaSort === s ? " on" : ""}`}
                  onClick={() => {
                    setMediaSort(s);
                    setPage(1);
                  }}
                >
                  {label}
                </button>
              ))}
              {mediaSort === "year" && (
                <select
                  className="stv-year-select"
                  value={year}
                  onChange={(e) => {
                    setYear(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Release year"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
        </div>
      </div>

      {/* Genre Strip (shown when not browsing Cinemeta year-specific catalog) */}
      {(mode === "anime" || mediaSort !== "year") && (
        <div className="stv-genre-strip" role="region" aria-label="Filter by genre">
          {genres.map((g) => (
            <button
              key={g}
              type="button"
              className={`filter-chip${genre === g ? " on" : ""}`}
              onClick={() => {
                setGenre(g);
                setPage(1);
              }}
            >
              {g}
            </button>
          ))}
        </div>
      )}

      {renderPagination("top")}

      {loading ? (
        <div className="stv-empty">
          Loading {headingLabel} page {page}...
        </div>
      ) : items.length === 0 ? (
        <div className="stv-empty">
          No {headingLabel} found on page {page} with the selected filters.
        </div>
      ) : (
        <div ref={gridRef} className="stv-grid">
          {items.map((item) => (
            <PosterCard
              key={String(item.id)}
              item={item}
              isSaved={isSaved(item.id)}
              onToggleWatchlist={onToggleWatchlist}
              onOpenMedia={onOpenMedia}
              onOpenAnime={onOpenAnime}
            />
          ))}
        </div>
      )}

      {renderPagination("bottom")}
    </section>
  );
}
