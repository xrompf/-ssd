import gsap from "gsap";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { radii, radiiPath, SHAPE_NAMES } from "../render/kit";
import type { Item, ShapeName } from "../render";
import { hasIcon, loadAllIcons, store } from "./data";
import type { Dict } from "./i18n";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

// Glyph
export function Glyph({ name, size = 24, className }: { name: string; size?: number; className?: string }) {
  if (name.startsWith("brand:")) {
    const b = store.brand[name.slice(6)];
    return (
      <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        {b && <path d={b.d} fill="currentColor" transform="translate(2.4 2.4) scale(.8)" />}
      </svg>
    );
  }
  return (
    <svg className={className} width={size} height={size} viewBox="0 -960 960 960" aria-hidden="true">
      <path d={store.symbol[name] ?? ""} fill="currentColor" />
    </svg>
  );
}

// GSAP-powered Morphing Shape
export function Morph({ shape, size = 40, className, spin }: { shape: ShapeName; size?: number; className?: string; spin?: boolean }) {
  const cur = useRef(radii(shape));
  const [d, setD] = useState(() => radiiPath(cur.current, 50, 50, 44));

  useEffect(() => {
    const from = cur.current.slice();
    const to = radii(shape);
    if (prefersReducedMotion()) {
      cur.current = to;
      setD(radiiPath(to, 50, 50, 44));
      return;
    }
    const proxy = { t: 0 };
    const tween = gsap.to(proxy, {
      t: 1,
      duration: 0.72,
      ease: "elastic.out(1, 0.72)",
      onUpdate: () => {
        cur.current = from.map((r, i) => r + (to[i] - r) * proxy.t);
        setD(radiiPath(cur.current, 50, 50, 44));
      },
    });
    return () => {
      tween.kill();
    };
  }, [shape]);

  return (
    <svg className={`${className ?? ""}${spin ? " spinning" : ""}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d={d} fill="currentColor" />
    </svg>
  );
}

export function useCycle<T>(items: T[], ms: number, on = true) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), ms);
    return () => clearInterval(t);
  }, [items.length, ms, on]);
  return items[i];
}

// Buttons with GSAP spring hover & press
export function Button({
  children,
  icon,
  kind = "filled",
  onClick,
  disabled,
  title,
  href,
}: {
  children?: ReactNode;
  icon?: string;
  kind?: "filled" | "tonal" | "text" | "outlined";
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  href?: string;
}) {
  const elRef = useRef<HTMLElement>(null);

  const onEnter = () => {
    if (disabled || !elRef.current || prefersReducedMotion()) return;
    gsap.to(elRef.current, { scale: 1.03, duration: 0.25, ease: "back.out(2)" });
  };
  const onLeave = () => {
    if (!elRef.current || prefersReducedMotion()) return;
    gsap.to(elRef.current, { scale: 1, duration: 0.25, ease: "power2.out" });
  };
  const onDown = () => {
    if (disabled || !elRef.current || prefersReducedMotion()) return;
    gsap.to(elRef.current, { scale: 0.93, duration: 0.14, ease: "power2.out" });
  };
  const onUp = () => {
    if (disabled || !elRef.current || prefersReducedMotion()) return;
    gsap.to(elRef.current, { scale: 1.03, duration: 0.28, ease: "back.out(2.2)" });
  };

  const content = (
    <>
      {icon && <Glyph name={icon} size={20} />}
      {children && <span>{children}</span>}
    </>
  );

  const cls = `btn ${kind}${children ? "" : " icon-only"}`;

  if (href) {
    return (
      <a
        ref={elRef as React.RefObject<HTMLAnchorElement>}
        className={cls}
        href={href}
        target="_blank"
        rel="noreferrer"
        title={title}
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
        onPointerDown={onDown}
        onPointerUp={onUp}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      ref={elRef as React.RefObject<HTMLButtonElement>}
      type="button"
      className={cls}
      onClick={onClick}
      disabled={disabled}
      title={title}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onPointerDown={onDown}
      onPointerUp={onUp}
    >
      {content}
    </button>
  );
}

export function IconButton({
  icon,
  onClick,
  title,
  active,
}: {
  icon: string;
  onClick?: () => void;
  title: string;
  active?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);

  return (
    <button
      ref={ref}
      type="button"
      className={`icon-btn${active ? " active" : ""}`}
      onClick={onClick}
      title={title}
      aria-label={title}
      onMouseEnter={() => {
        if (!ref.current || prefersReducedMotion()) return;
        gsap.to(ref.current, { scale: 1.08, duration: 0.24, ease: "back.out(2)" });
      }}
      onMouseLeave={() => {
        if (!ref.current || prefersReducedMotion()) return;
        gsap.to(ref.current, { scale: 1, duration: 0.24, ease: "power2.out" });
      }}
      onPointerDown={() => {
        if (!ref.current || prefersReducedMotion()) return;
        gsap.to(ref.current, { scale: 0.86, duration: 0.12, ease: "power2.out" });
      }}
      onPointerUp={() => {
        if (!ref.current || prefersReducedMotion()) return;
        gsap.to(ref.current, { scale: 1.08, duration: 0.28, ease: "back.out(2)" });
      }}
    >
      <Glyph name={icon} size={22} />
    </button>
  );
}

// Fields
export function Field({
  label,
  value,
  onChange,
  placeholder,
  multiline,
  maxLength,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
}) {
  return (
    <label className="field">
      {label && <span className="field-label">{label}</span>}
      {multiline ? (
        <textarea value={value} placeholder={placeholder} rows={2} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input value={value} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

export function Switch({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const thumbRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!thumbRef.current || prefersReducedMotion()) return;
    gsap.fromTo(
      thumbRef.current,
      { scale: 0.78 },
      { scale: 1, duration: 0.34, ease: "back.out(2.2)" },
    );
  }, [value]);

  return (
    <button type="button" className="switch-row" onClick={() => onChange(!value)} role="switch" aria-checked={value}>
      <span>{label}</span>
      <span className={`switch${value ? " on" : ""}`}>
        <span ref={thumbRef} className="thumb">
          {value && <Glyph name="check" size={16} />}
        </span>
      </span>
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLSpanElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const activeBtn = btnRefs.current[value];
    const bg = bgRef.current;
    if (!activeBtn || !bg) return;
    const x = activeBtn.offsetLeft - 4;
    const w = activeBtn.offsetWidth;
    if (prefersReducedMotion()) {
      gsap.set(bg, { x, width: w });
    } else {
      gsap.to(bg, { x, width: w, duration: 0.36, ease: "back.out(1.4)" });
    }
  }, [value, options.length]);

  return (
    <div ref={wrapRef} className="segmented" role="radiogroup" style={{ position: "relative" }}>
      <span
        ref={bgRef}
        className="seg-bg"
        style={{ top: 4, bottom: 4, left: 4, right: "auto" }}
        aria-hidden="true"
      />
      {options.map(([v, label]) => (
        <button
          key={v}
          ref={(el) => {
            btnRefs.current[v] = el;
          }}
          type="button"
          role="radio"
          aria-checked={v === value}
          className={v === value ? "on" : ""}
          onClick={() => onChange(v)}
        >
          <span className="seg-label">{label}</span>
        </button>
      ))}
    </div>
  );
}

export function ShapePicker({
  value,
  onChange,
  allowAuto,
  autoLabel,
}: {
  value?: ShapeName;
  onChange: (v?: ShapeName) => void;
  allowAuto?: boolean;
  autoLabel?: string;
}) {
  return (
    <div className="shapes">
      {allowAuto && (
        <button type="button" className={`shape-opt auto${!value ? " on" : ""}`} onClick={() => onChange(undefined)}>
          {autoLabel}
        </button>
      )}
      {SHAPE_NAMES.map((s) => (
        <button
          key={s}
          type="button"
          title={s}
          className={`shape-opt${value === s ? " on" : ""}`}
          onClick={() => onChange(s)}
          onMouseEnter={(e) => {
            if (!prefersReducedMotion()) gsap.to(e.currentTarget, { rotate: 28, duration: 0.35, ease: "back.out(2)" });
          }}
          onMouseLeave={(e) => {
            if (!prefersReducedMotion()) gsap.to(e.currentTarget, { rotate: 0, duration: 0.35, ease: "power2.out" });
          }}
        >
          <Morph shape={s} size={28} />
        </button>
      ))}
    </div>
  );
}

// Icons
export function IconSelect({
  value,
  onChange,
  t,
  prefer,
}: {
  value?: string;
  onChange: (v: string) => void;
  t: Dict;
  prefer?: "symbols" | "brands";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="icon-select" onClick={() => setOpen(true)} title={t.icon}>
        {value ? <Glyph name={value} size={22} /> : <span className="auto-mark">A</span>}
      </button>
      {open && (
        <IconPicker
          t={t}
          prefer={value?.startsWith("brand:") ? "brands" : (prefer ?? "symbols")}
          onClose={() => setOpen(false)}
          onPick={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function IconPicker({
  onPick,
  onClose,
  t,
  prefer,
}: {
  onPick: (v: string) => void;
  onClose: () => void;
  t: Dict;
  prefer: "symbols" | "brands";
}) {
  const [tab, setTab] = useState(prefer);
  const [q, setQ] = useState("");
  const [ready, setReady] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadAllIcons().then(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!dialogRef.current || prefersReducedMotion()) return;
    gsap.fromTo(
      dialogRef.current,
      { opacity: 0, scale: 0.92, y: 20 },
      { opacity: 1, scale: 1, y: 0, duration: 0.34, ease: "back.out(1.4)" },
    );
  }, []);

  const list = useMemo(() => {
    const query = q.trim().toLowerCase().replace(/\s+/g, "_");
    if (tab === "brands") {
      return Object.entries(store.brand)
        .filter(([k, v]) => !query || k.includes(query.replace(/_/g, "")) || v.t.toLowerCase().includes(q.trim().toLowerCase()))
        .slice(0, 180)
        .map(([k, v]) => ["brand:" + k, v.t] as const);
    }
    return Object.keys(store.symbol)
      .filter((k) => !k.endsWith("#fill") && (!query || k.includes(query)))
      .slice(0, 180)
      .map((k) => [k, k.replace(/_/g, " ")] as const);
  }, [tab, q, ready]);

  return (
    <div className="scrim" onClick={onClose}>
      <div ref={dialogRef} className="dialog picker" onClick={(e) => e.stopPropagation()}>
        <div className="picker-head">
          <label className="search">
            <Glyph name="search" size={20} />
            <input autoFocus value={q} placeholder={t.search} onChange={(e) => setQ(e.target.value)} />
          </label>
          <IconButton icon="close" title={t.close} onClick={onClose} />
        </div>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            ["symbols", t.symbols],
            ["brands", t.brands],
          ]}
        />
        <div className="picker-grid">
          {!ready && list.length < 20 && (
            <div className="picker-empty">
              <Morph shape="cookie12" size={32} spin /> {t.loadingIcons}
            </div>
          )}
          {ready && !list.length && <div className="picker-empty">{t.noIcons}</div>}
          {list.map(([name, title]) => (
            <button key={name} type="button" className="picker-cell" title={title} onClick={() => onPick(name)}>
              {hasIcon(name) && <Glyph name={name} size={26} />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Lists
let keySeq = 0;

function useKeys(n: number) {
  const ref = useRef<string[]>([]);
  while (ref.current.length < n) ref.current.push(`k${keySeq++}`);
  ref.current.length = n;
  return ref;
}

export function ItemList({
  items,
  onChange,
  t,
  max = 8,
  prefer,
  fresh,
}: {
  items: Item[];
  onChange: (v: Item[]) => void;
  t: Dict;
  max?: number;
  prefer?: "symbols" | "brands";
  fresh: Item;
}) {
  const keys = useKeys(items.length);
  return (
    <div className="item-list">
      <div className="rows">
        {keys.current.map((k, i) => (
          <Row
            key={k}
            item={items[i]}
            t={t}
            prefer={prefer}
            onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))}
            onRemove={() => {
              keys.current = keys.current.filter((x) => x !== k);
              onChange(items.filter((_, j) => j !== i));
            }}
          />
        ))}
      </div>
      {items.length < max && (
        <Button kind="tonal" icon="add" onClick={() => onChange([...items, fresh])}>
          {t.add}
        </Button>
      )}
    </div>
  );
}

function Row({
  item,
  onChange,
  onRemove,
  t,
  prefer,
}: {
  item: Item;
  onChange: (v: Item) => void;
  onRemove: () => void;
  t: Dict;
  prefer?: "symbols" | "brands";
}) {
  return (
    <div className="row">
      <IconSelect value={item.icon} onChange={(icon) => onChange({ ...item, icon })} t={t} prefer={prefer} />
      <input className="row-input" value={item.label} onChange={(e) => onChange({ ...item, label: e.target.value })} />
      <IconButton icon="close" title={t.remove} onClick={onRemove} />
    </div>
  );
}

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="sheet-section">
      {title && <h3>{title}</h3>}
      {children}
    </section>
  );
}
