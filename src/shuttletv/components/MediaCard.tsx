import gsap from "gsap";
import { useRef, useState } from "react";
import { prefersReducedMotion } from "../../app/ui";
import { safeImageUrl } from "../catalog";
import type { AnimeItem, MediaItem, WatchlistItem } from "../types";

export type CatalogCardItem = MediaItem | AnimeItem | WatchlistItem;

function isAnimeEntry(item: CatalogCardItem): item is AnimeItem {
  return Boolean((item as AnimeItem).coverImage || (item as WatchlistItem).kind === "anime");
}

interface PosterCardProps {
  item: CatalogCardItem;
  isSaved: boolean;
  rank?: number;
  onToggleWatchlist: (payload: WatchlistItem) => void;
  onOpenMedia: (item: MediaItem) => void;
  onOpenAnime: (id: number, title: string, episodes: number) => void;
}

export function PosterCard({
  item,
  isSaved,
  rank,
  onToggleWatchlist,
  onOpenMedia,
  onOpenAnime,
}: PosterCardProps) {
  const anime = isAnimeEntry(item);
  const id = item.id;
  const title = anime
    ? item.title?.english || item.title?.romaji || item.name || "Anime"
    : (item as MediaItem).name || "Untitled";
  const poster = anime
    ? safeImageUrl(item.coverImage?.large || item.poster)
    : safeImageUrl((item as MediaItem).poster) || "https://images.metahub.space/poster/medium/tt0816692/img";
  const episodesCount = anime ? item.episodes || 12 : 12;
  const subText = anime
    ? `${item.episodes || "?"} Episodes · Anime`
    : `${(item as MediaItem).year || "2024"} · ${(item as MediaItem).type === "series" ? "Series" : "Movie"}`;

  const [imgFailed, setImgFailed] = useState(!poster);
  const addBtnRef = useRef<HTMLButtonElement>(null);

  const watchlistPayload: WatchlistItem = anime
    ? { id, name: title, kind: "anime", episodes: episodesCount, poster }
    : (item as MediaItem);

  const handleOpen = () => {
    if (anime) {
      onOpenAnime(Number(id), title, episodesCount);
    } else {
      onOpenMedia(item as MediaItem);
    }
  };

  return (
    <div
      className="stv-card"
      role="button"
      tabIndex={0}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest(".stv-card-add")) return;
        handleOpen();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleOpen();
        }
      }}
    >
      {typeof rank === "number" && <span className="stv-rank-pill">#{rank}</span>}
      {imgFailed ? (
        <div className="stv-fallback">
          <span className="ms fill">movie</span>
          <span>{title}</span>
        </div>
      ) : (
        <img
          src={poster}
          alt={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      )}
      <button
        ref={addBtnRef}
        type="button"
        className={`stv-card-add${isSaved ? " added" : ""}`}
        aria-label={`Save ${title} to list`}
        onClick={(e) => {
          e.stopPropagation();
          if (addBtnRef.current && !prefersReducedMotion()) {
            gsap.fromTo(
              addBtnRef.current,
              { scale: 0.72 },
              { scale: 1, duration: 0.4, ease: "back.out(2.2)" },
            );
          }
          onToggleWatchlist(watchlistPayload);
        }}
      >
        {isSaved ? "✓" : "+"}
      </button>
      <div className="stv-card-scrim">
        <div className="stv-card-title">{title}</div>
        <div className="stv-card-sub">{subText}</div>
      </div>
    </div>
  );
}

interface ShelfProps {
  items: CatalogCardItem[];
  isSaved: (id: string | number) => boolean;
  onToggleWatchlist: (payload: WatchlistItem) => void;
  onOpenMedia: (item: MediaItem) => void;
  onOpenAnime: (id: number, title: string, episodes: number) => void;
}

function animateShelfScroll(el: HTMLDivElement | null, dir: -1 | 1) {
  if (!el) return;
  const delta = dir * Math.max(el.clientWidth * 0.8, 320);
  const target = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, el.scrollLeft + delta));
  if (prefersReducedMotion()) {
    el.scrollLeft = target;
    return;
  }
  gsap.to(el, {
    scrollLeft: target,
    duration: 0.56,
    ease: "power3.out",
    overwrite: "auto",
  });
}

export function PosterShelf({
  items,
  isSaved,
  onToggleWatchlist,
  onOpenMedia,
  onOpenAnime,
}: ShelfProps) {
  const trackRef = useRef<HTMLDivElement>(null);

  return (
    <div className="stv-carousel">
      <button
        type="button"
        className="stv-arrow left"
        aria-label="Scroll left"
        onClick={() => animateShelfScroll(trackRef.current, -1)}
      >
        <span className="ms">chevron_left</span>
      </button>
      <div ref={trackRef} className="stv-track">
        {items.map((item) => (
          <div key={String(item.id)} className="stv-slot">
            <PosterCard
              item={item}
              isSaved={isSaved(item.id)}
              onToggleWatchlist={onToggleWatchlist}
              onOpenMedia={onOpenMedia}
              onOpenAnime={onOpenAnime}
            />
          </div>
        ))}
      </div>
      <button
        type="button"
        className="stv-arrow right"
        aria-label="Scroll right"
        onClick={() => animateShelfScroll(trackRef.current, 1)}
      >
        <span className="ms">chevron_right</span>
      </button>
    </div>
  );
}

export function Top10Shelf({
  items,
  isSaved,
  onToggleWatchlist,
  onOpenMedia,
  onOpenAnime,
}: ShelfProps) {
  const trackRef = useRef<HTMLDivElement>(null);

  return (
    <div className="stv-carousel">
      <button
        type="button"
        className="stv-arrow left"
        aria-label="Scroll top 10 left"
        onClick={() => animateShelfScroll(trackRef.current, -1)}
      >
        <span className="ms">chevron_left</span>
      </button>
      <div ref={trackRef} className="stv-track">
        {items.slice(0, 10).map((item, idx) => (
          <div key={String(item.id)} className="stv-slot">
            <PosterCard
              item={item}
              rank={idx + 1}
              isSaved={isSaved(item.id)}
              onToggleWatchlist={onToggleWatchlist}
              onOpenMedia={onOpenMedia}
              onOpenAnime={onOpenAnime}
            />
          </div>
        ))}
      </div>
      <button
        type="button"
        className="stv-arrow right"
        aria-label="Scroll top 10 right"
        onClick={() => animateShelfScroll(trackRef.current, 1)}
      >
        <span className="ms">chevron_right</span>
      </button>
    </div>
  );
}

export function LandscapeShowCard({
  show,
  onOpenMedia,
}: {
  show: MediaItem;
  onOpenMedia: (item: MediaItem) => void;
}) {
  const [src, setSrc] = useState(() => safeImageUrl(show.backdrop || show.poster));
  const [failed, setFailed] = useState(!src);

  return (
    <button type="button" className="stv-landscape-card" onClick={() => onOpenMedia(show)}>
      {failed ? (
        <div className="stv-fallback">
          <span className="ms fill">tv</span>
          <span>{show.name}</span>
        </div>
      ) : (
        <img
          src={src}
          alt={show.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => {
            const posterFallback = safeImageUrl(show.poster);
            if (posterFallback && src !== posterFallback) {
              setSrc(posterFallback);
            } else {
              setFailed(true);
            }
          }}
        />
      )}
      <div className="stv-landscape-scrim">
        <div className="stv-landscape-bottom">
          <div style={{ minWidth: 0 }}>
            <div className="stv-landscape-title">{show.name}</div>
            <div className="stv-landscape-sub">S1 · E1 · {show.year || "2024"}</div>
          </div>
          <span className="stv-landscape-tag">Series</span>
        </div>
      </div>
    </button>
  );
}
