export type GithubRepo = {
  name: string;
  url: string;
  description: string | null;
  language: string | null;
  stars: number;
  fork: boolean;
  pushedAt: string;
  topics: string[];
};

export type GithubProfileMeta = {
  login: string;
  name: string | null;
  bio: string | null;
  blog: string | null;
  location: string | null;
  publicRepos: number;
  followers: number;
  subtitle: string | null;
  aboutItems: string[];
  pinnedNames: string[];
};

export function selectGithubRepos(raw: any[], ownerLogin?: string): { featured: GithubRepo[]; rest: GithubRepo[] } {
  const ownerLower = ownerLogin?.toLowerCase();
  const mapped: GithubRepo[] = raw
    .filter((r) => r && typeof r.name === "string" && !r.archived)
    .map((r) => ({
      name: r.name,
      url: r.html_url ?? `https://github.com/${ownerLogin ?? "xrompf"}/${r.name}`,
      description: typeof r.description === "string" && r.description.trim() ? r.description.trim() : null,
      language: typeof r.language === "string" && r.language ? r.language : null,
      stars: Number(r.stargazers_count ?? 0),
      fork: Boolean(r.fork),
      pushedAt: String(r.pushed_at ?? ""),
      topics: Array.isArray(r.topics) ? r.topics.slice(0, 4) : [],
    }));

  const own = mapped.filter((r) => !r.fork && r.name.toLowerCase() !== ownerLower);
  const byImpact = [...own].sort((a, b) => {
    const scoreA = a.stars * 10 + (a.description ? 3 : 0);
    const scoreB = b.stars * 10 + (b.description ? 3 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.pushedAt.localeCompare(a.pushedAt);
  });

  const featured = byImpact.slice(0, 2);
  const featuredNames = new Set(featured.map((r) => r.name));
  const rest = mapped
    .filter((r) => !featuredNames.has(r.name))
    .sort((a, b) => {
      if (a.fork !== b.fork) return a.fork ? 1 : -1;
      if (b.stars !== a.stars) return b.stars - a.stars;
      return b.pushedAt.localeCompare(a.pushedAt);
    })
    .slice(0, 8);

  return { featured, rest };
}
