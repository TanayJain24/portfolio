import Link from "next/link";
import type { Project } from "@/content/projects";
import { SharedTitle } from "../shared-element";

// Big typographic rows instead of cards; the title slides over on hover.
export function WorkList({ projects, start = 1 }: { projects: Project[]; start?: number }) {
  return (
    <ul className="border-t border-line">
      {projects.map((p, i) => (
        <li key={p.slug} className="border-b border-line">
          <Link
            href={`/projects/${p.slug}`}
            prefetch
            className="group grid grid-cols-[2.5rem_1fr_auto] items-baseline gap-x-4 py-6 sm:grid-cols-[4rem_1fr_auto] sm:py-8"
          >
            <span className="font-mono text-sm text-faint">{String(start + i).padStart(2, "0")}</span>
            <span>
              <span className="block text-[clamp(2rem,5.5vw,4.75rem)] font-medium leading-[0.95] tracking-[-0.045em] transition-[transform,color] duration-500 ease-[var(--ease-out)] group-hover:translate-x-3 group-hover:text-accent">
                <SharedTitle slug={p.slug}>
                  <span className="inline-block">{p.title}</span>
                </SharedTitle>
              </span>
              <span className="mt-3 block max-w-xl text-muted">{p.summary}</span>
            </span>
            <span className="label hidden text-right sm:block">
              {p.kind}
              <br />
              {p.year}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
