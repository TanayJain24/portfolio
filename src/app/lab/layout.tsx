import type { Metadata } from "next";
import Link from "next/link";

// Temporary design lab for the work section. Not linked from the site.
export const metadata: Metadata = { title: "Work section — variants", robots: { index: false, follow: false } };

const variants = [
  { href: "/lab/a", label: "A · Playground" },
  { href: "/lab/b", label: "B · Split" },
  { href: "/lab/c", label: "C · Chapters" },
  { href: "/#work", label: "Current" },
];

export default function LabLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pt-32">
      {children}
      <nav className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        <ul className="flex gap-1 rounded-full border border-line bg-surface/80 p-1.5 font-mono text-xs shadow-lg backdrop-blur-xl">
          {variants.map((v) => (
            <li key={v.href}>
              <Link href={v.href} className="block whitespace-nowrap rounded-full px-3 py-2 text-muted transition-colors hover:bg-fg hover:text-bg">
                {v.label.split(" · ")[0]}
                <span className="hidden sm:inline">{v.label.includes(" · ") ? ` · ${v.label.split(" · ")[1]}` : ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
