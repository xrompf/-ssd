import { useEffect, useRef } from "react";
import content from "./mornye-content.json";

export function MornyeFooter({ onNavigate }: { onNavigate: (path: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>("a");
      if (!a) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("http") || href.startsWith("mailto:")) return;
      if (href.startsWith("/")) {
        e.preventDefault();
        onNavigate(href);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    };
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
  }, [onNavigate]);

  return (
    <div ref={ref}>
      <svg width="0" height="0" style={{ position: "absolute", pointerEvents: "none" }} aria-hidden="true">
        <defs>
          <symbol id="sf-logo" viewBox="0 0 100 100">
            <path fill="currentColor" d={content.shapes.cookie9} />
          </symbol>
        </defs>
      </svg>
      <div dangerouslySetInnerHTML={{ __html: content.footer }} />
    </div>
  );
}
