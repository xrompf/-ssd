export type RawLanyardActivity = {
  id?: string;
  type: number;
  name?: string;
  application_id?: string;
  details?: string;
  state?: string;
  url?: string;
  timestamps?: { start?: number; end?: number };
  assets?: {
    large_image?: string;
    large_text?: string;
    small_image?: string;
    small_text?: string;
  };
  buttons?: string[];
};

export type RpcActivity = {
  id: string;
  type: number;
  kind: string;
  name: string;
  applicationId?: string;
  details?: string;
  state?: string;
  url?: string;
  largeImage?: string;
  largeText?: string;
  smallImage?: string;
  smallText?: string;
  start?: number;
  end?: number;
  buttons?: string[];
};

export function resolveRpcAssetUrl(asset: string | undefined, applicationId?: string): string | undefined {
  if (!asset) return undefined;
  if (asset.startsWith("mp:external/")) {
    return `https://media.discordapp.net/external/${asset.slice("mp:external/".length)}`;
  }
  if (asset.startsWith("spotify:")) {
    return `https://i.scdn.co/image/${asset.slice("spotify:".length)}`;
  }
  if (asset.startsWith("https://") || asset.startsWith("http://")) {
    return asset;
  }
  if (applicationId) {
    return `https://cdn.discordapp.com/app-assets/${applicationId}/${asset}.png`;
  }
  return undefined;
}

export function activityKindLabel(type: number): string {
  switch (type) {
    case 0:
      return "playing";
    case 1:
      return "streaming";
    case 2:
      return "listening to";
    case 3:
      return "watching";
    case 5:
      return "competing in";
    default:
      return "active";
  }
}

export function parseRpcActivities(
  activities: RawLanyardActivity[] | undefined,
  listeningToSpotify = false,
): RpcActivity[] {
  if (!Array.isArray(activities)) return [];
  const out: RpcActivity[] = [];

  activities.forEach((a, i) => {
    if (!a || typeof a.name !== "string" || !a.name.trim()) return;
    if (a.type === 4) return;
    if (a.id === "spotify:1" || (listeningToSpotify && a.type === 2 && a.name === "Spotify")) return;

    const appId = a.application_id ? String(a.application_id) : undefined;
    out.push({
      id: a.id || `${a.type}-${a.name}-${i}`,
      type: a.type,
      kind: activityKindLabel(a.type),
      name: a.name,
      applicationId: appId,
      details: a.details?.trim() || undefined,
      state: a.state?.trim() || undefined,
      url: a.url,
      largeImage: resolveRpcAssetUrl(a.assets?.large_image, appId),
      largeText: a.assets?.large_text?.trim() || undefined,
      smallImage: resolveRpcAssetUrl(a.assets?.small_image, appId),
      smallText: a.assets?.small_text?.trim() || undefined,
      start: typeof a.timestamps?.start === "number" ? a.timestamps.start : undefined,
      end: typeof a.timestamps?.end === "number" ? a.timestamps.end : undefined,
      buttons: Array.isArray(a.buttons) ? a.buttons.filter((b): b is string => typeof b === "string" && b.trim().length > 0) : undefined,
    });
  });

  return out;
}
