import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
import { prefersReducedMotion } from "../../app/ui";
import { fetchAnimeTmdbMapping, fetchSeriesMeta, fetchTmdbId } from "../catalog";
import type { EpisodeVideo, MediaItem } from "../types";

export type PlayerSession =
  | {
      kind: "media";
      item: MediaItem;
    }
  | {
      kind: "anime";
      id: number;
      title: string;
      episodes: number;
      startEp: number;
    };

interface PlayerWorkspaceProps {
  session: PlayerSession;
  animeType: "sub" | "dub";
  onChangeAnimeType: (type: "sub" | "dub") => void;
  onClose: () => void;
}

type ServerId =
  | "megaplay"
  | "best"
  | "russian"
  | "french"
  | "vidlux"
  | "cinesrc"
  | "spanish"
  | "portugues"
  | "2embed"
  | "autoembed"
  | "vidzee"
  | "vidlink"
  | "111movies"
  | "vidfast"
  | "nontongo"
  | "peachify"
  | "vidrock"
  | "vidstorm"
  | "vembed"
  | "vidsrcmov"
  | "smashy";

interface ServerDef {
  id: ServerId;
  label: string;
  tier: "featured" | "standard";
}

const STREAM_SERVERS: ServerDef[] = [
  // Featured / clean servers
  { id: "best", label: "Best Server", tier: "featured" },
  { id: "russian", label: "Russian", tier: "featured" },
  { id: "french", label: "French", tier: "featured" },
  { id: "vidlux", label: "VidLux", tier: "featured" },
  { id: "cinesrc", label: "CineSrc", tier: "featured" },

  // Standard servers (contains ads)
  { id: "spanish", label: "Spanish", tier: "standard" },
  { id: "portugues", label: "Portugues", tier: "standard" },
  { id: "2embed", label: "2embed.cc", tier: "standard" },
  { id: "autoembed", label: "Autoembed", tier: "standard" },
  { id: "vidzee", label: "Vidzee", tier: "standard" },
  { id: "vidlink", label: "VidLink", tier: "standard" },
  { id: "111movies", label: "111Movies", tier: "standard" },
  { id: "vidfast", label: "Vidfast", tier: "standard" },
  { id: "nontongo", label: "Nontongo", tier: "standard" },
  { id: "peachify", label: "Peachify", tier: "standard" },
  { id: "vidrock", label: "Vidrock", tier: "standard" },
  { id: "vidstorm", label: "Vidstorm", tier: "standard" },
  { id: "vembed", label: "Vembed", tier: "standard" },
  { id: "vidsrcmov", label: "VidSrcMov", tier: "standard" },
  { id: "smashy", label: "Smashy", tier: "standard" },
];

function buildServerUrl(
  server: ServerId,
  opts: {
    isTv: boolean;
    tmdbId: number | null;
    imdbId: string | null;
    rawId: string;
    season: number;
    episode: number;
    animeId?: number;
    animeEp?: number;
    animeType?: "sub" | "dub";
  },
): string {
  const { isTv, tmdbId, imdbId, rawId, season, episode, animeId, animeEp, animeType } = opts;
  const s = encodeURIComponent(season);
  const e = encodeURIComponent(episode);
  const ePad = String(episode).padStart(2, "0");
  const t = tmdbId ? encodeURIComponent(tmdbId) : "";
  const im = imdbId ? encodeURIComponent(imdbId) : "";
  const preferred = t || im || encodeURIComponent(rawId);

  switch (server) {
    case "megaplay":
      return animeId
        ? `https://megaplay.buzz/stream/ani/${encodeURIComponent(animeId)}/${encodeURIComponent(animeEp || 1)}/${encodeURIComponent(animeType || "sub")}`
        : "";
    case "best":
      if (!t) return "";
      return isTv
        ? `https://ishowstream.cc/embed/tv/${t}/${s}/${e}?branding=CouchLoop&back=false`
        : `https://ishowstream.cc/embed/movie/${t}?branding=CouchLoop&back=false`;
    case "russian":
      if (!im) return "";
      return isTv
        ? `https://api.delivembd.ws/embed/imdb/${im}?season=${s}&episode=${e}`
        : `https://api.delivembd.ws/embed/imdb/${im}`;
    case "french":
      if (!t && !im) return "";
      return isTv
        ? `https://frembed.hair/api/serie.php?id=${t || im}&sa=${s}&epi=${e}`
        : `https://frembed.hair/api/film.php?id=${t || im}`;
    case "vidlux":
      if (!t) return "";
      return isTv
        ? `https://vidlux.site/embed/tv/${t}/${s}/${e}`
        : `https://vidlux.site/embed/movie/${t}`;
    case "cinesrc":
      if (!t) return "";
      return isTv
        ? `https://cinesrc.st/embed/tv/${t}?s=${s}&e=${e}`
        : `https://cinesrc.st/embed/movie/${t}`;
    case "spanish":
      if (!im) return "";
      return isTv
        ? `https://embed69.org/f/${im}-${s}x${ePad}`
        : `https://embed69.org/f/${im}`;
    case "portugues":
      if (!t) return "";
      return isTv
        ? `https://superflixapi.lat/serie/${t}/${s}/${e}`
        : `https://superflixapi.lat/filme/${t}`;
    case "2embed":
      if (!t && !im) return "";
      return isTv
        ? `https://www.2embed.cc/embedtv/${t || im}&s=${s}&e=${e}`
        : `https://www.2embed.cc/embed/${t || im}`;
    case "autoembed":
      if (t) {
        return isTv
          ? `https://autoembed.me/tv/tmdb/${t}-${s}-${e}`
          : `https://autoembed.me/movie/tmdb/${t}`;
      }
      if (im) {
        return isTv
          ? `https://autoembed.me/tv/imdb/${im}-${s}-${e}`
          : `https://autoembed.me/movie/imdb/${im}`;
      }
      return "";
    case "vidzee":
      if (!t) return "";
      return isTv
        ? `https://player.vidzee.wtf/embed/tv/${t}/${s}/${e}`
        : `https://player.vidzee.wtf/embed/movie/${t}`;
    case "vidlink":
      if (!preferred) return "";
      return isTv
        ? `https://vidlink.pro/tv/${preferred}/${s}/${e}`
        : `https://vidlink.pro/movie/${preferred}`;
    case "111movies":
      if (!t) return "";
      return isTv
        ? `https://111movies.net/tv/${t}/${s}/${e}`
        : `https://111movies.net/movie/${t}`;
    case "vidfast":
      if (!t) return "";
      return isTv
        ? `https://vidfast.pro/tv/${t}/${s}/${e}`
        : `https://vidfast.pro/movie/${t}`;
    case "nontongo":
      if (!t) return "";
      return isTv
        ? `https://www.nontongo.win/embed/tv/${t}/${s}/${e}`
        : `https://www.nontongo.win/embed/movie/${t}`;
    case "peachify":
      if (!t) return "";
      return isTv
        ? `https://peachify.net/embed/tv/${t}/${s}/${e}`
        : `https://peachify.net/embed/movie/${t}`;
    case "vidrock":
      if (!t) return "";
      return isTv
        ? `https://vidrock.net/tv/${t}/${s}/${e}`
        : `https://vidrock.net/movie/${t}`;
    case "vidstorm":
      if (!t) return "";
      return isTv
        ? `https://vidstorm.to/tv/${t}/${s}/${e}`
        : `https://vidstorm.to/movie/${t}`;
    case "vembed":
      if (t) {
        return isTv
          ? `https://vsembed.ru/embed/tv?tmdb=${t}&season=${s}&episode=${e}`
          : `https://vsembed.ru/embed/movie?tmdb=${t}`;
      }
      if (im) {
        return isTv
          ? `https://vsembed.ru/embed/tv?imdb=${im}&season=${s}&episode=${e}`
          : `https://vsembed.ru/embed/movie?imdb=${im}`;
      }
      return "";
    case "vidsrcmov":
      if (!t && !im) return "";
      return isTv
        ? `https://vidsrc.mov/embed/tv/${t || im}/${s}/${e}`
        : `https://vidsrc.mov/embed/movie/${t || im}`;
    case "smashy":
      if (!preferred) return "";
      return isTv
        ? `https://player.smashystream.com/tv/${preferred}?s=${s}&e=${e}`
        : `https://player.smashystream.com/movie/${preferred}`;
  }
}

export function PlayerWorkspace({
  session,
  animeType,
  onChangeAnimeType,
  onClose,
}: PlayerWorkspaceProps) {
  const [movieServer, setMovieServer] = useState<ServerId>("best");
  const [animeServer, setAnimeServer] = useState<ServerId>("megaplay");
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [seriesVideos, setSeriesVideos] = useState<EpisodeVideo[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);

  const [tmdbId, setTmdbId] = useState<number | null>(null);
  const [animeImdbId, setAnimeImdbId] = useState<string | null>(null);
  const [animeIsMovie, setAnimeIsMovie] = useState(false);
  const [resolvingIds, setResolvingIds] = useState(false);

  const [animeEp, setAnimeEp] = useState(session.kind === "anime" ? session.startEp : 1);
  const panelRef = useRef<HTMLElement>(null);
  const epListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!panelRef.current || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        panelRef.current,
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.45, ease: "power3.out", clearProps: "transform" },
      );
    }, panelRef);
    return () => ctx.revert();
  }, [session]);

  useEffect(() => {
    if (!epListRef.current || loadingEpisodes || prefersReducedMotion()) return;
    const btns = epListRef.current.querySelectorAll(".stv-ep-btn");
    if (!btns.length) return;
    const tween = gsap.fromTo(
      btns,
      { y: 10, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.3, stagger: 0.015, ease: "power2.out", clearProps: "transform" },
    );
    return () => {
      tween.kill();
    };
  }, [season, loadingEpisodes, session]);

  useEffect(() => {
    let alive = true;
    setTmdbId(null);
    setAnimeImdbId(null);
    setAnimeIsMovie(false);

    if (session.kind === "media") {
      setSeason(1);
      setEpisode(1);
      if (session.item.type === "series") {
        setLoadingEpisodes(true);
        setResolvingIds(true);
        setSeriesVideos([]);
        fetchSeriesMeta(session.item.id).then(({ videos, tmdbId: resolved }) => {
          if (!alive) return;
          setSeriesVideos(videos);
          setTmdbId(resolved);
          setLoadingEpisodes(false);
          setResolvingIds(false);
        });
      } else {
        setSeriesVideos([]);
        setLoadingEpisodes(false);
        setResolvingIds(true);
        fetchTmdbId("movie", session.item.id).then((resolved) => {
          if (!alive) return;
          setTmdbId(resolved);
          setResolvingIds(false);
        });
      }
    } else {
      setAnimeEp(session.startEp || 1);
      setResolvingIds(true);
      fetchAnimeTmdbMapping(session.id).then((mapping) => {
        if (!alive) return;
        setTmdbId(mapping.tmdbId);
        setAnimeImdbId(mapping.imdbId);
        setAnimeIsMovie(mapping.isMovie);
        setResolvingIds(false);
      });
    }

    return () => {
      alive = false;
    };
  }, [session]);

  const seasons = useMemo(() => {
    const s = Array.from(new Set(seriesVideos.map((v) => v.season).filter((n) => n > 0))).sort((a, b) => a - b);
    return s.length > 0 ? s : [1];
  }, [seriesVideos]);

  const episodesForSeason = useMemo(() => {
    const eps = seriesVideos.filter((v) => v.season === season);
    if (eps.length > 0) return eps;
    return Array.from({ length: 12 }, (_, i) => ({
      season,
      number: i + 1,
      name: `Episode ${i + 1}`,
    }));
  }, [seriesVideos, season]);

  const activeServer = session.kind === "media" ? movieServer : animeServer;
  const activeServerLabel =
    activeServer === "megaplay"
      ? `MegaPlay (${animeType === "sub" ? "Sub" : "Dub"})`
      : STREAM_SERVERS.find((s) => s.id === activeServer)?.label || activeServer;

  const isMedia = session.kind === "media";
  const mediaImdb = isMedia && /^tt\d+/i.test(session.item.id) ? session.item.id : null;
  const title = isMedia
    ? session.item.type === "series"
      ? `${session.item.name} (S${season}:E${episode})`
      : session.item.name
    : session.title;

  const streamUrl = buildServerUrl(activeServer, {
    isTv: isMedia ? session.item.type === "series" : !animeIsMovie,
    tmdbId,
    imdbId: isMedia ? mediaImdb : animeImdbId,
    rawId: isMedia ? session.item.id : String(session.id),
    season: isMedia ? season : 1,
    episode: isMedia ? episode : animeEp,
    animeId: isMedia ? undefined : session.id,
    animeEp: isMedia ? undefined : animeEp,
    animeType,
  });

  const featuredServers = STREAM_SERVERS.filter((s) => s.tier === "featured");
  const standardServers = STREAM_SERVERS.filter((s) => s.tier === "standard");
  const setActiveServer = isMedia ? setMovieServer : setAnimeServer;

  const animeLimit = session.kind === "anime" ? Math.min(session.episodes || 12, 1500) : 0;

  return (
    <section ref={panelRef} className="stv-player-panel" aria-label="Video player">
      <div className="stv-player-head">
        <h2>{title}</h2>
        <button type="button" className="btn tonal" onClick={onClose}>
          <span className="ms">arrow_back</span>
          <span>Back to Catalog</span>
        </button>
      </div>

      <div className="stv-server-groups">
        <div className="stv-server-row">
          <span className="stv-server-label">Choose stream server</span>
          {!isMedia && (
            <>
              <button
                type="button"
                className={`filter-chip${animeServer === "megaplay" && animeType === "sub" ? " on" : ""}`}
                onClick={() => {
                  setAnimeServer("megaplay");
                  onChangeAnimeType("sub");
                }}
              >
                MegaPlay (Sub)
              </button>
              <button
                type="button"
                className={`filter-chip${animeServer === "megaplay" && animeType === "dub" ? " on" : ""}`}
                onClick={() => {
                  setAnimeServer("megaplay");
                  onChangeAnimeType("dub");
                }}
              >
                MegaPlay (Dub)
              </button>
            </>
          )}
          {featuredServers.map((srv) => (
            <button
              key={srv.id}
              type="button"
              className={`filter-chip${activeServer === srv.id ? " on" : ""}`}
              onClick={() => setActiveServer(srv.id)}
            >
              {srv.label}
            </button>
          ))}
        </div>

        <div className="stv-server-row">
          <span className="stv-server-warn">⚠️ Standard servers (contains ads)</span>
          {standardServers.map((srv) => (
            <button
              key={srv.id}
              type="button"
              className={`filter-chip${activeServer === srv.id ? " on" : ""}`}
              onClick={() => setActiveServer(srv.id)}
            >
              {srv.label}
            </button>
          ))}
        </div>
      </div>

      <div className="stv-video-frame">
        {!streamUrl ? (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "grid",
              placeItems: "center",
              padding: 24,
              color: "#fff",
              textAlign: "center",
              fontSize: 14,
            }}
          >
            {resolvingIds
              ? `Resolving stream IDs for ${activeServerLabel}...`
              : `${activeServerLabel} is unavailable for this title. Please select another server above.`}
          </div>
        ) : (
          <iframe
            key={`${activeServer}:${streamUrl}`}
            src={streamUrl}
            title={title}
            allowFullScreen
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy={activeServer === "smashy" ? "no-referrer" : undefined}
          />
        )}
      </div>

      {session.kind === "media" && session.item.type === "series" && (
        <div className="stv-episodes">
          <div className="stv-episodes-top">
            <span>Select Episode</span>
            <span className="stv-episodes-count">Season {season}</span>
          </div>

          <div className="stv-seasons">
            {loadingEpisodes ? (
              <span style={{ fontSize: 12.5, color: "var(--on-surface-variant)" }}>Loading seasons...</span>
            ) : (
              seasons.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`filter-chip${s === season ? " on" : ""}`}
                  onClick={() => setSeason(s)}
                >
                  Season {s}
                </button>
              ))
            )}
          </div>

          <div ref={epListRef} className="stv-ep-list">
            {!loadingEpisodes &&
              episodesForSeason.map((ep) => (
                <button
                  key={`${ep.season}-${ep.number}`}
                  type="button"
                  className={`stv-ep-btn${ep.number === episode ? " active" : ""}`}
                  onClick={() => setEpisode(ep.number)}
                >
                  EP {ep.number}: {ep.name || `Episode ${ep.number}`}
                </button>
              ))}
          </div>
        </div>
      )}

      {session.kind === "anime" && (
        <div className="stv-episodes">
          <div className="stv-episodes-top">
            <span>Select Episode</span>
            <span className="stv-episodes-count">{session.episodes || 12} Episodes</span>
          </div>

          <div ref={epListRef} className="stv-ep-list">
            {Array.from({ length: animeLimit }, (_, idx) => idx + 1).map((epNum) => (
              <button
                key={epNum}
                type="button"
                className={`stv-ep-btn${epNum === animeEp ? " active" : ""}`}
                onClick={() => setAnimeEp(epNum)}
              >
                EP {epNum}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
