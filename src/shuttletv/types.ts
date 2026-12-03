export type NavView = "all" | "movie" | "series" | "anime" | "search" | "list" | "chat";

export type MediaType = "movie" | "series";

export interface MediaItem {
  id: string;
  name: string;
  type: MediaType;
  description: string;
  genres: string[];
  poster: string;
  backdrop: string;
  year: string;
}

export interface AnimeItem {
  id: number;
  title?: {
    romaji?: string | null;
    english?: string | null;
  };
  coverImage?: {
    large?: string | null;
  };
  bannerImage?: string | null;
  episodes?: number | null;
  kind?: "anime";
  name?: string;
  poster?: string;
}

export interface WatchlistItem {
  id: string | number;
  name: string;
  type?: MediaType;
  kind?: "anime";
  description?: string;
  genres?: string[];
  poster: string;
  backdrop?: string;
  year?: string;
  episodes?: number;
}

export interface HeroSpotlight {
  title: string;
  meta: string;
  summary: string;
  backdrop: string;
  poster: string;
  raw: WatchlistItem;
  onPlay: () => void;
}

export interface EpisodeVideo {
  season: number;
  number: number;
  name?: string;
}
