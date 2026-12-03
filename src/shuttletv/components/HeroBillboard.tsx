import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../../app/ui";
import { safeImageUrl } from "../catalog";
import type { HeroSpotlight } from "../types";

interface HeroBillboardProps {
  pool: HeroSpotlight[];
  spotlightIndex: number;
  onSelectIndex: (index: number) => void;
  isSaved: (id: string | number) => boolean;
  onToggleWatchlist: (item: HeroSpotlight["raw"]) => void;
}

export function HeroBillboard({
  pool,
  spotlightIndex,
  onSelectIndex,
  isSaved,
  onToggleWatchlist,
}: HeroBillboardProps) {
  const item = pool.length > 0 ? pool[spotlightIndex % pool.length] : null;
  const [imgSrc, setImgSrc] = useState("");
  const [imgHidden, setImgHidden] = useState(false);

  const rootRef = useRef<HTMLElement>(null);
  const bgRef = useRef<HTMLImageElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!item) return;
    setImgSrc(safeImageUrl(item.backdrop || item.poster));
    setImgHidden(false);
  }, [item]);

  useEffect(() => {
    if (!item || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      if (bgRef.current) {
        gsap.fromTo(
          bgRef.current,
          { scale: 1.07, opacity: 0.35 },
          { scale: 1, opacity: 1, duration: 0.9, ease: "power3.out" },
        );
      }
      if (bodyRef.current) {
        gsap.fromTo(
          bodyRef.current.children,
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.54, stagger: 0.055, ease: "power3.out", clearProps: "transform" },
        );
      }
    }, rootRef);

    return () => ctx.revert();
  }, [spotlightIndex, item?.title]);

  if (!item) return null;

  const saved = isSaved(item.raw.id);

  return (
    <section ref={rootRef} className="stv-featured" aria-label="Featured pick">
      {!imgHidden && imgSrc && (
        <img
          ref={bgRef}
          className="stv-featured-bg"
          src={imgSrc}
          alt={item.title}
          referrerPolicy="no-referrer"
          onError={() => {
            const fallbackPoster = safeImageUrl(item.poster);
            if (fallbackPoster && imgSrc !== fallbackPoster) {
              setImgSrc(fallbackPoster);
            } else {
              setImgHidden(true);
            }
          }}
        />
      )}
      <div className="stv-featured-scrim" />
      <div ref={bodyRef} className="stv-featured-body">
        <span className="kicker">Featured spotlight</span>
        <h1 className="stv-featured-title">{item.title}</h1>
        <div className="stv-featured-meta">{item.meta}</div>
        <p className="stv-featured-desc">
          {item.summary || "Stream in HD across multiple servers with instant episode switching."}
        </p>
        <div className="stv-featured-actions">
          <button type="button" className="btn filled" onClick={item.onPlay}>
            <span className="ms fill">play_arrow</span>
            <span>Watch now</span>
          </button>
          <button
            type="button"
            className="btn tonal"
            onClick={() => onSelectIndex((spotlightIndex + 1) % pool.length)}
          >
            <span className="ms">skip_next</span>
            <span>Next pick</span>
          </button>
          <button
            type="button"
            className="btn outlined icon-only"
            aria-label={saved ? "Remove from list" : "Save to list"}
            onClick={() => onToggleWatchlist(item.raw)}
          >
            <span className="ms">{saved ? "check" : "add"}</span>
          </button>
        </div>
        <div className="stv-featured-dots">
          {pool.map((_, i) => (
            <button
              key={i}
              type="button"
              className={`stv-featured-dot${i === spotlightIndex % pool.length ? " active" : ""}`}
              aria-label={`Spotlight ${i + 1}`}
              onClick={() => onSelectIndex(i)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
