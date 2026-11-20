import { Code2, ExternalLink, FolderGit2, Star } from "lucide-react";
import { GITHUB } from "./data";
import { useGithubRepos } from "./lib/hooks";

export default function Projects() {
  const { featured, rest } = useGithubRepos(GITHUB);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        {featured.map((r) => (
          <a key={r.name} href={r.url} target="_blank" rel="noreferrer" className="panel group flex items-center gap-3 p-3.5 transition hover:-translate-y-0.5">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-inset text-fg">
              <FolderGit2 className="size-4 text-[var(--primary)]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold">{r.name}</p>
              <p className="flex items-center gap-1.5 truncate text-xs text-dim">
                {r.stars > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-soft">
                    <Star className="size-3" />
                    {r.stars}
                  </span>
                )}
                <span className="truncate">
                  {r.description ?? (r.language ? `${r.language} repository` : `github.com/${GITHUB}/${r.name}`)}
                </span>
              </p>
            </div>
            <span className="sq size-8 shrink-0 group-hover:-translate-y-[15%] group-hover:scale-110 group-hover:bg-fg/10">
              <ExternalLink className="size-3.5" />
            </span>
          </a>
        ))}
      </div>

      <div className="panel p-5">
        <p className="label">github repositories</p>
        <ul className="mt-2 divide-y divide-line">
          {rest.map((r) => (
            <li key={r.name} className="flex items-center gap-3 py-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-inset font-mono text-xs font-bold uppercase text-[var(--primary)]">
                {(r.language ?? "git").slice(0, 2)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-semibold">
                  <span className="truncate">{r.name}</span>
                  {r.language && <span className="font-mono text-xs font-normal text-dim">{r.language}</span>}
                  {r.fork && <span className="rounded bg-fg/[0.07] px-1.5 py-0.5 text-[10px] font-medium text-dim">fork</span>}
                  {r.stars > 0 && (
                    <span className="inline-flex items-center gap-0.5 font-mono text-xs font-normal text-dim">
                      <Star className="size-3" />
                      {r.stars}
                    </span>
                  )}
                </p>
                <p className="truncate text-sm text-dim">
                  {r.description ?? (r.topics.length ? r.topics.slice(0, 3).join(" · ") : `github.com/${GITHUB}/${r.name}`)}
                </p>
              </div>
              <a href={r.url} target="_blank" rel="noreferrer" aria-label={`${r.name} source`} title="source" className="sq size-9">
                <Code2 className="size-4" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
