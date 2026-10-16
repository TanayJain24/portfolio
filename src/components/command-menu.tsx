"use client";

import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "next-themes";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { demoLabel, projects } from "@/content/projects";
import { site } from "@/content/site";
import { fuzzy } from "./fuzzy";
import { copyEmail, openExternal, useGo, useScrollLock } from "./overlay";
import { EASE } from "./reveal";
import { playSound, useSound } from "./sound";
import { openTerminal } from "./terminal";

const OPEN_EVENT = "open-command-menu";
const RECENT_KEY = "palette:recent";

export function openCommandMenu() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

type Group = "Recent" | "Navigate" | "Demos" | "Actions";

type Item = {
  id: string;
  group: Exclude<Group, "Recent">;
  label: string;
  hint?: string;
  keywords?: string;
  // Keep the menu open after running (to show a confirmation or new state).
  stay?: boolean;
  run: () => void;
};

// The home page's sections, in page order.
const sections = [
  { id: "network", label: "Architecture", keywords: "network map argmax home" },
  { id: "work", label: "Selected work", keywords: "projects featured shipped" },
  { id: "about", label: "About", keywords: "bio me" },
  { id: "experience", label: "Experience", keywords: "jobs internships resume" },
  { id: "contact", label: "Contact", keywords: "email hire reach" },
];

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeRecent(ids: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(ids));
  } catch {}
}

export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const { resolvedTheme, setTheme } = useTheme();
  const { enabled: soundOn, toggle: toggleSound } = useSound();
  const { go, goToDemo } = useGo();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const listId = useId();

  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useScrollLock(open);

  const show = (next: boolean) => {
    if (next) {
      returnFocus.current = document.activeElement as HTMLElement | null;
      setQuery("");
      setActive(0);
      setCopied(false);
      setRecent(readRecent());
      playSound("tick");
    }
    setOpen(next);
  };
  // Handlers below are registered once; keep them pointed at the latest `show`.
  const showRef = useRef(show);
  useEffect(() => {
    showRef.current = show;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.altKey) {
        e.preventDefault();
        showRef.current(!openRef.current);
      }
    };
    const onOpen = () => showRef.current(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  // Give focus back to whatever had it, unless something else (the terminal)
  // has claimed it in the meantime.
  useEffect(() => {
    if (open) return;
    const el = returnFocus.current;
    returnFocus.current = null;
    // The input lingers through the exit animation, so it may still have focus.
    const a = document.activeElement;
    if (el?.isConnected && (!a || a === document.body || a === inputRef.current)) {
      el.focus({ preventScroll: true });
    }
  }, [open]);

  const dark = resolvedTheme === "dark";

  const items = useMemo<Item[]>(() => {
    const nav: Item[] = [
      { id: "home", group: "Navigate", label: "Home", hint: "/", run: () => go("/") },
      ...sections.map<Item>((s) => ({
        id: `section:${s.id}`,
        group: "Navigate",
        label: s.label,
        hint: `#${s.id}`,
        keywords: s.keywords,
        run: () => go(`/#${s.id}`),
      })),
      { id: "projects", group: "Navigate", label: "All projects", hint: "/projects", keywords: "index work", run: () => go("/projects") },
      ...projects.map<Item>((p) => ({
        id: `project:${p.slug}`,
        group: "Navigate",
        label: p.title,
        hint: p.year,
        keywords: `${p.slug} ${p.tags.join(" ")} ${p.kind} ${p.stack.join(" ")}`,
        run: () => go(`/projects/${p.slug}`),
      })),
    ];
    const demos: Item[] = projects
      .filter((p) => p.demo)
      .map((p) => ({
        id: `demo:${p.slug}`,
        group: "Demos",
        label: p.title,
        hint: demoLabel(p),
        keywords: `${p.slug} play run demo live`,
        run: () => goToDemo(p.slug),
      }));
    const actions: Item[] = [
      {
        id: "copy-email",
        group: "Actions",
        label: "Copy email",
        hint: copied ? "Copied" : site.email,
        keywords: "contact mail clipboard",
        stay: true,
        run: () => {
          copyEmail().then((ok) => {
            if (!ok) return void (window.location.href = `mailto:${site.email}`);
            setCopied(true);
            setTimeout(() => setOpen(false), 900);
          });
        },
      },
      { id: "resume", group: "Actions", label: "Open résumé", hint: "PDF", keywords: "resume cv", run: () => openExternal(site.resume) },
      ...site.socials.map<Item>((s) => ({
        id: `social:${s.label.toLowerCase()}`,
        group: "Actions",
        label: s.label,
        hint: "↗",
        keywords: "profile social",
        run: () => openExternal(s.href),
      })),
      {
        id: "theme",
        group: "Actions",
        label: `Switch to ${dark ? "light" : "dark"} mode`,
        hint: "Theme",
        keywords: "theme dark light appearance toggle",
        run: () => setTheme(dark ? "light" : "dark"),
      },
      {
        id: "sound",
        group: "Actions",
        label: `Turn sound ${soundOn ? "off" : "on"}`,
        hint: soundOn ? "On" : "Off",
        keywords: "sound audio mute toggle",
        stay: true,
        run: toggleSound,
      },
      { id: "terminal", group: "Actions", label: "Open terminal", hint: "~", keywords: "shell console cli", run: () => openTerminal() },
    ];
    return [...nav, ...demos, ...actions];
  }, [copied, dark, go, goToDemo, setTheme, soundOn, toggleSound]);

  // Filter, then order groups by their best match so the top hit is first.
  const sectionsShown = useMemo(() => {
    const q = query.trim();
    if (!q) {
      const byId = new Map(items.map((i) => [i.id, i]));
      const rec = recent.map((id) => byId.get(id)).filter((i): i is Item => !!i);
      const groups: { group: Group; rows: { item: Item; indices: number[] }[] }[] = [];
      if (rec.length) groups.push({ group: "Recent", rows: rec.map((item) => ({ item, indices: [] })) });
      for (const g of ["Navigate", "Demos", "Actions"] as const) {
        groups.push({ group: g, rows: items.filter((i) => i.group === g).map((item) => ({ item, indices: [] })) });
      }
      return groups;
    }
    const scored = items
      .map((item) => {
        const label = fuzzy(q, item.label);
        const extra = item.keywords ? fuzzy(q, `${item.keywords} ${item.hint ?? ""}`) : null;
        const score = Math.max(label ? label.score + 10 : -Infinity, extra ? extra.score : -Infinity);
        return { item, indices: label?.indices ?? [], score };
      })
      .filter((r) => r.score > -Infinity);
    const groups = (["Navigate", "Demos", "Actions"] as const)
      .map((g) => {
        const rows = scored.filter((r) => r.item.group === g).sort((a, b) => b.score - a.score);
        return { group: g as Group, rows, best: rows[0]?.score ?? -Infinity };
      })
      .filter((g) => g.rows.length)
      .sort((a, b) => b.best - a.best);
    return groups;
  }, [items, query, recent]);

  const flat = sectionsShown.flatMap((g) => g.rows.map((r) => ({ ...r, group: g.group })));
  const current = Math.min(active, flat.length - 1);
  const optionId = (i: number) => `${listId}-opt-${i}`;

  // Keep the active row in view.
  useEffect(() => {
    if (!open) return;
    document.getElementById(optionId(current))?.scrollIntoView({ block: "nearest" });
  });

  const select = (i: number) => {
    const row = flat[i];
    if (!row) return;
    const id = row.item.id;
    const next = [id, ...recent.filter((r) => r !== id)].slice(0, 4);
    setRecent(next);
    writeRecent(next);
    if (row.item.stay) return row.item.run();
    // Everything else runs once the menu is closing, so in-page scrolling
    // isn't fighting the scroll lock.
    setOpen(false);
    requestAnimationFrame(() => row.item.run());
  };

  const groupStarts = sectionsShown.reduce<number[]>((acc, g, i) => {
    acc.push(i === 0 ? 0 : acc[i - 1] + sectionsShown[i - 1].rows.length);
    return acc;
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || (e.key === "n" && e.ctrlKey)) {
      e.preventDefault();
      setActive(flat.length ? (current + 1) % flat.length : 0);
    } else if (e.key === "ArrowUp" || (e.key === "p" && e.ctrlKey)) {
      e.preventDefault();
      setActive(flat.length ? (current - 1 + flat.length) % flat.length : 0);
    } else if (e.key === "Home" && !query) {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End" && !query) {
      e.preventDefault();
      setActive(flat.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!e.nativeEvent.isComposing) select(current);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "Tab") {
      // Focus stays in the input (the menu traps it); Tab hops between groups.
      e.preventDefault();
      if (!groupStarts.length) return;
      const g = groupStarts.findLastIndex((s) => s <= current);
      const n = groupStarts.length;
      setActive(groupStarts[(g + (e.shiftKey ? -1 : 1) + n) % n]);
    }
  };

  const activeRow = flat[current];

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[12svh] sm:pt-[16svh]" key="palette">
          <motion.div
            className="absolute inset-0 bg-black/25 backdrop-blur-[2px] dark:bg-black/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Command menu"
            className="relative flex max-h-[min(72svh,560px)] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_80px_-20px_rgb(0_0_0/0.35)]"
            initial={{ opacity: 0, scale: 0.96, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -4, transition: { duration: 0.14, ease: EASE } }}
            transition={{ duration: 0.2, ease: EASE }}
            onBlur={(e) => {
              // Focus trap: anything leaving the dialog comes back to the input
              // (but not while it's animating out and something else takes over).
              if (openRef.current && !e.currentTarget.contains(e.relatedTarget as Node | null) && e.relatedTarget) inputRef.current?.focus();
            }}
          >
            <div className="flex items-center gap-3 border-b border-line px-5">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" className="shrink-0 text-faint" aria-hidden>
                <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.5" />
                <path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <input
                ref={inputRef}
                autoFocus
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={activeRow ? optionId(current) : undefined}
                aria-label="Search pages, demos and actions"
                placeholder="Search pages, demos, actions…"
                spellCheck={false}
                autoComplete="off"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
                className="min-w-0 flex-1 bg-transparent py-4 text-base outline-none placeholder:text-faint sm:text-[15px]"
              />
              <kbd className="hidden shrink-0 rounded-md border border-line px-1.5 py-0.5 font-mono text-[11px] text-faint sm:block">esc</kbd>
            </div>

            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label="Results"
              data-lenis-prevent
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
            >
              {flat.length === 0 && (
                <p className="px-3 py-10 text-center text-sm text-muted">
                  No results for &ldquo;{query}&rdquo;. Try a project name, &ldquo;email&rdquo; or &ldquo;theme&rdquo;.
                </p>
              )}
              {sectionsShown.map((g, gi) => (
                <div role="group" aria-labelledby={`${listId}-g-${g.group}`} key={g.group}>
                  <div id={`${listId}-g-${g.group}`} className="label px-3 pb-1.5 pt-3" role="presentation">
                    {g.group}
                  </div>
                  {g.rows.map((r, ri) => {
                    const i = groupStarts[gi] + ri;
                    const selected = i === current;
                    return (
                      <div
                        key={`${g.group}-${r.item.id}`}
                        id={optionId(i)}
                        role="option"
                        aria-selected={selected}
                        onMouseMove={() => i !== current && setActive(i)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => select(i)}
                        className={`flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-xl px-3 py-2.5 text-[15px] transition-colors duration-100 sm:min-h-0 ${
                          selected ? "bg-fg/[0.06] text-fg" : "text-fg/80"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          {selected && <span className="h-4 w-0.5 shrink-0 rounded-full bg-accent" aria-hidden />}
                          <span className="truncate">
                            <Highlight text={r.item.label} indices={r.indices} />
                          </span>
                        </span>
                        {r.item.hint && (
                          <span
                            className={`shrink-0 truncate font-mono text-xs ${
                              r.item.id === "copy-email" && copied ? "text-accent" : "text-faint"
                            } max-w-[45%]`}
                          >
                            {r.item.hint}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="hidden items-center gap-4 border-t border-line px-5 py-2.5 font-mono text-[11px] text-faint sm:flex">
              <span>↑↓ move</span>
              <span>↵ open</span>
              <span>tab next group</span>
              <span className="ml-auto" aria-live="polite">
                {copied ? `Copied ${site.email}` : ""}
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function Highlight({ text, indices }: { text: string; indices: number[] }) {
  if (!indices.length) return <>{text}</>;
  const set = new Set(indices);
  const parts: { s: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const hit = set.has(i);
    const last = parts[parts.length - 1];
    if (last && last.hit === hit) last.s += text[i];
    else parts.push({ s: text[i], hit });
  }
  return (
    <>
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="bg-transparent font-medium text-accent">
            {p.s}
          </mark>
        ) : (
          <Fragment key={i}>{p.s}</Fragment>
        ),
      )}
    </>
  );
}
