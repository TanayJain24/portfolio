import { site } from "@/content/site";
import { TerminalHint } from "./terminal-hint";

export function Footer() {
  return (
    <footer className="border-t border-line px-5 py-10 sm:px-10">
      <div className="mx-auto grid max-w-[1400px] gap-6 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-10">
        <span className="label">© 2026 {site.name}. Designed and built in West Lafayette.</span>
        <span className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <TerminalHint />
          <span className="label">
            build {process.env.NEXT_PUBLIC_BUILD_SHA} · {process.env.NEXT_PUBLIC_BUILD_DATE}
          </span>
        </span>
        <ul className="flex gap-5">
          {site.socials.map((s) => (
            <li key={s.href}>
              <a href={s.href} target="_blank" rel="noreferrer" className="label hover:text-fg">
                {s.label} ↗
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
