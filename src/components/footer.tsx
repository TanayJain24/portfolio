import { site } from "@/content/site";

export function Footer() {
  return (
    <footer className="border-t border-line px-5 py-10 sm:px-10">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4">
        <span className="label">
          © {site.name} — built from scratch with Next.js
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
