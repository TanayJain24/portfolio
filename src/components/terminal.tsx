"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { demoLabel, projects, type Project } from "@/content/projects";
import { education, experience, site, skills } from "@/content/site";
import { copyEmail, isTyping, linkedin, openExternal, useGo, useScrollLock } from "./overlay";
import { EASE } from "./reveal";
import { playSound, setSoundEnabled, useSound } from "./sound";

// A Quake-style terminal that drops down over the page. Press ` or ~ anywhere
// (outside a text field), or pick "Open terminal" in the ⌘K menu. Every fact
// it prints comes from content/site.ts and content/projects.ts.

const OPEN_EVENT = "open-terminal";

export function openTerminal() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

const HOST = new URL(site.url).host;

const COMMANDS: { name: string; args?: string; about: string }[] = [
  { name: "help", about: "List commands" },
  { name: "whoami", about: "Who you are, and whose site this is" },
  { name: "about", about: "A short bio" },
  { name: "ls", about: "List projects (also: projects)" },
  { name: "open", args: "<project>", about: "Open a project page" },
  { name: "cd", args: "[~|projects]", about: "Go somewhere" },
  { name: "experience", about: "Where I've worked" },
  { name: "skills", about: "Languages and tools" },
  { name: "education", about: "School, degree, coursework" },
  { name: "resume", about: "Open the résumé PDF (also: cat resume)" },
  { name: "email", about: "Copy my email (also: contact)" },
  { name: "github", about: "Open GitHub" },
  { name: "linkedin", about: "Open LinkedIn" },
  { name: "neofetch", about: "Everything at a glance" },
  { name: "theme", args: "[light|dark|system]", about: "Show or set the theme" },
  { name: "sound", args: "[on|off]", about: "Show or set interface sounds" },
  { name: "date", about: "Local time here and in " + site.location },
  { name: "echo", args: "<text>", about: "Print text" },
  { name: "history", about: "Commands you've run" },
  { name: "clear", about: "Clear the screen (also: ctrl+L)" },
  { name: "exit", about: "Close the terminal (also: esc)" },
];
const ALIASES = ["projects", "contact", "cat", "sudo"];
const NAMES = [...COMMANDS.map((c) => c.name), ...ALIASES].sort();

const ARG_COMPLETIONS: Record<string, string[]> = {
  open: [...projects.map((p) => p.slug), "resume", "github", "linkedin"],
  cd: ["~", "projects", ...projects.map((p) => p.slug)],
  theme: ["light", "dark", "system"],
  sound: ["on", "off"],
  cat: ["resume"],
  sudo: ["hire tanay"],
};

function findProject(q: string): Project | undefined {
  const s = q.trim().toLowerCase();
  if (!s) return;
  return (
    projects.find((p) => p.slug === s || p.title.toLowerCase() === s) ??
    projects.find((p) => p.slug.startsWith(s) || p.title.toLowerCase().startsWith(s)) ??
    projects.find((p) => p.title.toLowerCase().includes(s) || p.slug.includes(s))
  );
}

// How long this tab has been open.
function uptime() {
  const s = Math.round(performance.now() / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

function commonPrefix(words: string[]) {
  let p = words[0] ?? "";
  for (const w of words) while (!w.startsWith(p)) p = p.slice(0, -1);
  return p;
}

// Commands typed this session, shared across open/close.
const history: string[] = [];
let lineId = 0;

type Line = { id: number; node: ReactNode };

function Prompt() {
  return (
    <span className="mr-[1ch] shrink-0">
      <span className="text-accent">guest@{HOST}</span>
      <span className="text-faint">:</span>
      <span className="text-fg">~</span>
      <span className="text-faint">$</span>
    </span>
  );
}

// Two-column rows, used by most listings.
function Rows({ rows, width = 14 }: { rows: [ReactNode, ReactNode][]; width?: number }) {
  return (
    <div className="grid gap-x-4 gap-y-0.5" style={{ gridTemplateColumns: `minmax(0,${width}ch) minmax(0,1fr)` }}>
      {rows.map(([k, v], i) => (
        <div key={i} className="contents">
          <span className="truncate text-muted">{k}</span>
          <span className="min-w-0">{v}</span>
        </div>
      ))}
    </div>
  );
}

const welcome = (): Line[] => [
  {
    id: lineId++,
    node: (
      <span className="text-muted">
        {site.name} — {site.role}. Type <span className="text-fg">help</span> to see what you can do,{" "}
        <span className="text-fg">esc</span> to close.
      </span>
    ),
  },
];

export function Terminal() {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>(welcome);
  const [value, setValue] = useState("");
  const [cursor, setCursor] = useState(0);
  const [focused, setFocused] = useState(false);
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { enabled: soundOn, toggle: toggleSound } = useSound();
  const { go } = useGo();
  const reduce = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const histIndex = useRef(-1);
  const draft = useRef("");
  const openRef = useRef(open);

  useScrollLock(open);

  const show = (next: boolean) => {
    if (next) {
      returnFocus.current = document.activeElement as HTMLElement | null;
      playSound("tick");
    }
    setOpen(next);
  };
  const showRef = useRef(show);
  useEffect(() => {
    showRef.current = show;
    openRef.current = open;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "`" && e.key !== "~") || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (isTyping(e.target)) return;
      e.preventDefault();
      showRef.current(!openRef.current);
    };
    const onOpen = () => showRef.current(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      // After the palette (if that's what opened us) has handed focus back.
      const id = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
      return () => cancelAnimationFrame(id);
    }
    const el = returnFocus.current;
    returnFocus.current = null;
    if (el?.isConnected && el !== document.body) el.focus({ preventScroll: true });
  }, [open]);

  // Follow the output.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, open]);

  const print = (...nodes: ReactNode[]) =>
    setLines((ls) => [...ls, ...nodes.map((node) => ({ id: lineId++, node }))]);

  const later = (ms: number, fn: () => void) => setTimeout(fn, reduce ? 0 : ms);

  const openProject = (p: Project) => {
    print(<span className="text-muted">opening /projects/{p.slug} …</span>);
    later(350, () => {
      setOpen(false);
      go(`/projects/${p.slug}`);
    });
  };

  const email = () =>
    copyEmail().then((ok) =>
      print(
        ok ? (
          <span>
            Copied <span className="text-accent">{site.email}</span> to your clipboard.
          </span>
        ) : (
          <span>
            Couldn&apos;t reach the clipboard — write to{" "}
            <a className="text-accent underline underline-offset-2" href={`mailto:${site.email}`}>
              {site.email}
            </a>
            .
          </span>
        ),
      ),
    );

  const run = (raw: string) => {
    const input = raw.trim();
    print(
      <span className="flex flex-wrap">
        <Prompt />
        <span className="whitespace-pre-wrap break-all">{raw}</span>
      </span>,
    );
    if (!input) return;
    history.push(input);
    const [cmd, ...args] = input.split(/\s+/);
    const arg = args.join(" ");
    const name = cmd.toLowerCase();

    switch (name) {
      case "help":
        print(
          <Rows
            width={24}
            rows={COMMANDS.map((c) => [
              <span key={c.name} className="text-fg">
                {c.name}
                {c.args && <span className="text-faint"> {c.args}</span>}
              </span>,
              <span key="a" className="text-muted">
                {c.about}
              </span>,
            ])}
          />,
          <span className="text-faint">tab completes commands and project names · ↑↓ walk history</span>,
        );
        break;
      case "whoami":
        print(
          "guest",
          <span className="text-muted">
            This site belongs to {site.name} — {site.role}. Try <span className="text-fg">about</span>.
          </span>,
        );
        break;
      case "about":
        site.about.forEach((p) => print(<p className="max-w-[72ch] text-fg/85">{p}</p>));
        break;
      case "ls":
      case "projects":
        print(
          <Rows
            width={24}
            rows={projects.map((p) => [
              <span key={p.slug} className="text-fg">
                {p.slug}
              </span>,
              <span key="t" className="text-muted">
                {p.title} · {p.year}
                {p.demo && <span className="text-accent"> · {demoLabel(p).toLowerCase()}</span>}
              </span>,
            ])}
          />,
          <span className="text-faint">open &lt;name&gt; to read one</span>,
        );
        break;
      case "open": {
        const target = arg.toLowerCase();
        if (!target) return print(<span>usage: open &lt;project&gt; — try <span className="text-fg">ls</span></span>);
        if (target === "resume" || target === "resume.pdf") return run("resume");
        if (target === "github" || target === "linkedin") return run(target);
        const p = findProject(target);
        if (!p) return print(<span className="text-accent">open: no such project: {arg}</span>);
        openProject(p);
        break;
      }
      case "cd": {
        const target = arg.toLowerCase();
        if (!target || target === "~" || target === "/" || target === "home") {
          print(<span className="text-muted">cd ~</span>);
          later(250, () => {
            setOpen(false);
            go("/");
          });
          break;
        }
        if (target === "projects" || target === "projects/") {
          later(250, () => {
            setOpen(false);
            go("/projects");
          });
          break;
        }
        const p = findProject(target.replace(/^projects\//, ""));
        if (!p) return print(<span className="text-accent">cd: no such directory: {arg}</span>);
        openProject(p);
        break;
      }
      case "cat":
        if (/^resume(\.pdf)?$/i.test(arg)) return run("resume");
        print(<span className="text-accent">cat: {arg || "missing file"}: No such file — try cat resume</span>);
        break;
      case "resume":
        print(<span className="text-muted">opening {site.resume} …</span>);
        openExternal(site.resume);
        break;
      case "email":
      case "contact":
        email();
        break;
      case "github":
        print(<span className="text-muted">opening {site.github} …</span>);
        openExternal(site.github);
        break;
      case "linkedin":
        if (!linkedin) return print("linkedin: not found");
        print(<span className="text-muted">opening {linkedin} …</span>);
        openExternal(linkedin);
        break;
      case "experience":
        experience.forEach((e) =>
          print(
            <Rows
              rows={[
                [
                  e.period,
                  <span key="t">
                    <span className="text-fg">{e.org}</span>
                    <span className="text-muted"> — {e.title}, {e.place}</span>
                  </span>,
                ],
              ]}
            />,
          ),
        );
        break;
      case "skills":
        print(<Rows rows={Object.entries(skills).map(([g, items]) => [g, items.join(" · ")])} />);
        break;
      case "education":
        print(
          <Rows
            rows={[
              ["School", education.school],
              ["Degree", education.degree],
              ["Minor", education.minor.replace("Minor in ", "")],
              ["Graduating", education.grad],
              ["GPA", education.gpa],
              ["Coursework", education.coursework.join(" · ")],
            ]}
          />,
        );
        break;
      case "neofetch": {
        print(
          <div className="space-y-1">
            <div>
              <span className="text-accent">guest</span>
              <span className="text-faint">@</span>
              <span className="text-accent">{HOST}</span>
            </div>
            <div className="text-faint">{"─".repeat(Math.min(HOST.length + 6, 32))}</div>
            <Rows
              width={10}
              rows={[
                ["Name", site.name],
                ["Role", site.role],
                ["School", `${education.school}, class of ${education.grad.replace(/^\D+/, "")}`],
                ["Location", site.location],
                ["Now", site.now],
                ["Status", site.status],
                ["Projects", `${projects.length} (${projects.filter((p) => p.demo).length} with demos)`],
                ["Theme", resolvedTheme ?? "system"],
                ["Sound", soundOn ? "on" : "off"],
                ["Uptime", uptime()],
              ]}
            />
            <div className="flex gap-1.5 pt-1" aria-hidden>
              {["bg-bg", "bg-surface", "bg-faint", "bg-muted", "bg-fg", "bg-accent"].map((c) => (
                <span key={c} className={`size-3.5 rounded-sm border border-line ${c}`} />
              ))}
            </div>
          </div>,
        );
        break;
      }
      case "theme": {
        const t = arg.toLowerCase();
        if (!t) return print(`theme: ${theme === "system" ? `system (${resolvedTheme})` : resolvedTheme}`);
        if (!["light", "dark", "system"].includes(t)) return print(<span className="text-accent">usage: theme [light|dark|system]</span>);
        setTheme(t);
        print(`theme: ${t}`);
        break;
      }
      case "sound": {
        const s = arg.toLowerCase();
        if (!s) return print(`sound: ${soundOn ? "on" : "off"}`);
        if (s !== "on" && s !== "off") return print(<span className="text-accent">usage: sound [on|off]</span>);
        setSoundEnabled(s === "on");
        print(`sound: ${s}`);
        break;
      }
      case "date": {
        const now = new Date();
        const there = now.toLocaleString("en-US", { timeZone: site.timezone, dateStyle: "full", timeStyle: "short" });
        print(
          now.toString(),
          <span className="text-muted">
            {site.location}: {there}
          </span>,
        );
        break;
      }
      case "echo":
        print(<span className="whitespace-pre-wrap break-words">{arg}</span>);
        break;
      case "history":
        print(
          <div>
            {history.map((h, i) => (
              <div key={i} className="flex gap-4">
                <span className="w-6 shrink-0 text-right text-faint">{i + 1}</span>
                <span className="break-all">{h}</span>
              </div>
            ))}
          </div>,
        );
        break;
      case "clear":
        setLines([]);
        break;
      case "exit":
        setOpen(false);
        break;
      case "sudo":
        if (/^hire\s+tanay(\s+jain)?$/i.test(arg)) {
          const orgs = experience.map((e) => e.org).slice(0, 3).join(", ");
          print(<span>[sudo] password for guest: <span className="text-faint">••••••••</span></span>);
          later(450, () => print(<span className="text-muted">Checking references… {orgs}. ok</span>));
          later(900, () => print(<span className="text-muted">Checking availability… {site.status}. ok</span>));
          later(1350, () => {
            print(<span className="text-fg">Permission granted.</span>);
            email().then(() => playSound("on"));
          });
          break;
        }
        print(
          <span>
            guest is not in the sudoers file. This incident will be reported.
            <span className="text-faint"> (there is one exception)</span>
          </span>,
        );
        break;
      default:
        print(
          <span>
            command not found: <span className="text-accent">{cmd}</span> — try <span className="text-fg">help</span>
          </span>,
        );
    }
  };

  const complete = () => {
    const parts = value.slice(0, cursor).split(/\s+/);
    let options: string[];
    let partial: string;
    let prefix: string;
    if (parts.length <= 1) {
      partial = parts[0] ?? "";
      prefix = "";
      options = NAMES.filter((n) => n.startsWith(partial.toLowerCase()));
    } else {
      const cmd = parts[0].toLowerCase();
      partial = parts.slice(1).join(" ");
      prefix = `${parts[0]} `;
      options = (ARG_COMPLETIONS[cmd] ?? []).filter((o) => o.startsWith(partial.toLowerCase()));
    }
    if (!options.length) return;
    const next = options.length === 1 ? `${prefix}${options[0]} ` : `${prefix}${commonPrefix(options)}`;
    if (options.length > 1 && next.length <= prefix.length + partial.length) {
      print(
        <span className="flex flex-wrap">
          <Prompt />
          {value}
        </span>,
        <span className="flex flex-wrap gap-x-5 text-muted">
          {options.map((o) => (
            <span key={o}>{o}</span>
          ))}
        </span>,
      );
      return;
    }
    setValue(next);
    setCursor(next.length);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key.length === 1 || e.key === "Backspace" || e.key === "Enter") playSound("click");
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if ((e.key === "`" || e.key === "~") && !value) {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (e.nativeEvent.isComposing) return;
      run(value);
      setValue("");
      setCursor(0);
      histIndex.current = -1;
    } else if (e.key === "Tab") {
      e.preventDefault();
      complete();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      if (!history.length) return;
      const cur = histIndex.current;
      let i: number;
      if (e.key === "ArrowUp") {
        if (cur === -1) draft.current = value;
        i = cur === -1 ? history.length - 1 : Math.max(0, cur - 1);
      } else {
        if (cur === -1) return;
        i = cur + 1 >= history.length ? -1 : cur + 1;
      }
      histIndex.current = i;
      const next = i === -1 ? draft.current : history[i];
      setValue(next);
      setCursor(next.length);
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      setLines([]);
    } else if (e.key === "c" && e.ctrlKey) {
      e.preventDefault();
      print(
        <span className="flex flex-wrap">
          <Prompt />
          {value}^C
        </span>,
      );
      setValue("");
      setCursor(0);
    }
  };

  const syncCursor = () => setCursor(inputRef.current?.selectionStart ?? value.length);

  const before = value.slice(0, cursor);
  const at = value[cursor] ?? " ";
  const after = value.slice(cursor + 1);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[75]" key="terminal">
          <motion.div
            className="absolute inset-0 bg-black/20 dark:bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Terminal"
            className="absolute inset-x-0 top-0 flex h-[min(72svh,640px)] flex-col overflow-hidden rounded-b-2xl border-b border-line bg-surface font-mono text-[13px] leading-relaxed text-fg shadow-[0_30px_80px_-30px_rgb(0_0_0/0.4)] sm:h-[min(62svh,620px)]"
            initial={{ y: "-100%" }}
            animate={{ y: 0 }}
            exit={{ y: "-100%", transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
            transition={{ duration: 0.32, ease: EASE }}
            onMouseUp={() => {
              // Click anywhere to type, unless you were selecting output text.
              if (!window.getSelection()?.toString()) inputRef.current?.focus({ preventScroll: true });
            }}
          >
            <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-2 sm:px-6">
              <span className="label truncate normal-case tracking-normal">
                guest@{HOST} — ~
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={toggleSound}
                  aria-pressed={soundOn}
                  aria-label="Interface sounds"
                  className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-fg/5 hover:text-fg"
                >
                  <SpeakerIcon on={soundOn} />
                </button>
                <button
                  onClick={() => setOpen(false)}
                  className="flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-muted transition-colors hover:bg-fg/5 hover:text-fg"
                  aria-label="Close terminal"
                >
                  esc
                </button>
              </div>
            </div>

            <div
              ref={scrollRef}
              data-lenis-prevent
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6"
              role="log"
              aria-live="polite"
            >
              <div className="space-y-1.5">
                {lines.map((l) => (
                  <div key={l.id} className="break-words">
                    {l.node}
                  </div>
                ))}
              </div>
              <label className="relative mt-1.5 flex flex-wrap">
                <Prompt />
                <span className="whitespace-pre-wrap break-all" aria-hidden>
                  {before}
                  <motion.span
                    key={`${value}:${cursor}`}
                    className={focused ? "bg-fg text-bg" : "outline outline-1 -outline-offset-1 outline-faint"}
                    animate={focused && !reduce ? { opacity: [1, 1, 0, 0] } : { opacity: 1 }}
                    transition={{ duration: 1.1, times: [0, 0.5, 0.5, 1], repeat: Infinity, ease: "linear", delay: 0.5 }}
                  >
                    {at}
                  </motion.span>
                  {after}
                </span>
                <input
                  ref={inputRef}
                  value={value}
                  onChange={(e) => {
                    setValue(e.target.value);
                    setCursor(e.target.selectionStart ?? e.target.value.length);
                  }}
                  onKeyDown={onKeyDown}
                  onKeyUp={syncCursor}
                  onSelect={syncCursor}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  aria-label="Terminal input"
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  className="absolute inset-0 w-full cursor-text bg-transparent text-base text-transparent caret-transparent opacity-0 outline-none"
                />
              </label>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M2.5 6h2.25L8 3.25v9.5L4.75 10H2.5z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      {on ? (
        <path
          d="M10.5 5.75a3.2 3.2 0 0 1 0 4.5M12.4 4a5.7 5.7 0 0 1 0 8"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      ) : (
        <path d="m10.75 6.25 3.5 3.5m0-3.5-3.5 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      )}
    </svg>
  );
}
