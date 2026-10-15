"use client";

import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { projects } from "@/content/projects";
import { site } from "@/content/site";

const OPEN_EVENT = "open-command-menu";

export function openCommandMenu() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  const item =
    "flex cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-sm text-muted data-[selected=true]:bg-fg/[0.06] data-[selected=true]:text-fg";
  const group =
    "[&_[cmdk-group-heading]]:label [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3";

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Command menu"
      overlayClassName="fixed inset-0 z-[70] bg-black/30 backdrop-blur-sm"
      contentClassName="fixed left-1/2 top-[18vh] z-[71] w-[min(92vw,560px)] -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl shadow-black/20"
    >
      <Command.Input
        placeholder="Search projects, pages, links…"
        className="w-full border-b border-line bg-transparent px-5 py-4 text-[15px] outline-none placeholder:text-faint"
      />
      <Command.List className="max-h-[50vh] overflow-y-auto p-2">
        <Command.Empty className="px-3 py-6 text-center text-sm text-muted">Nothing found.</Command.Empty>
        <Command.Group heading="Projects" className={group}>
          {projects.map((p) => (
            <Command.Item
              key={p.slug}
              value={`${p.title} ${p.tags.join(" ")}`}
              onSelect={() => run(() => router.push(`/projects/${p.slug}`))}
              className={item}
            >
              <span className="text-fg">{p.title}</span>
              <span className="font-mono text-xs">{p.year}</span>
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading="Pages" className={group}>
          <Command.Item onSelect={() => run(() => router.push("/"))} className={item}>Home</Command.Item>
          <Command.Item onSelect={() => run(() => router.push("/projects"))} className={item}>All projects</Command.Item>
          <Command.Item onSelect={() => run(() => window.open(site.resume, "_blank"))} className={item}>Resume</Command.Item>
        </Command.Group>
        <Command.Group heading="Elsewhere" className={group}>
          <Command.Item
            onSelect={() => run(() => navigator.clipboard.writeText(site.email))}
            className={item}
          >
            Copy email <span className="font-mono text-xs">{site.email}</span>
          </Command.Item>
          {site.socials.map((s) => (
            <Command.Item key={s.href} onSelect={() => run(() => window.open(s.href, "_blank"))} className={item}>
              {s.label} <span aria-hidden>↗</span>
            </Command.Item>
          ))}
          <Command.Item
            onSelect={() => run(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))}
            className={item}
          >
            Toggle theme
          </Command.Item>
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
}
