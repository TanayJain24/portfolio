import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProject, projects } from "@/content/projects";
import { ProjectVisual } from "@/components/project-visual";
import { Reveal } from "@/components/reveal";

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) return {};
  return { title: project.title, description: project.summary };
}

export default async function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) notFound();

  const index = projects.indexOf(project);
  const next = projects[(index + 1) % projects.length];

  const sections = [
    { label: "The problem", body: project.problem },
    { label: "What I built", body: project.build },
    { label: "The hard part", body: project.hardPart },
    { label: "Outcome", body: project.outcome },
  ];

  const links = [
    project.links.live && { label: "Live site", href: project.links.live },
    project.links.github && { label: "Source", href: project.links.github },
    project.links.video && { label: "Demo video", href: project.links.video },
  ].filter(Boolean) as { label: string; href: string }[];

  return (
    <article className="pb-[10vh] pt-36">
      <header className="mx-auto max-w-[1400px] px-5 sm:px-10">
        <Reveal>
          <Link href="/projects" className="label hover:text-fg">
            ← All projects
          </Link>
          <h1 className="mt-8 text-[clamp(4rem,12vw,11rem)] font-medium leading-[0.88] tracking-[-0.055em]">
            {project.title}
          </h1>
          <p className="mt-6 max-w-2xl text-xl leading-snug text-muted sm:text-2xl">{project.summary}</p>
        </Reveal>

        <Reveal delay={0.1}>
          <dl className="mt-14 grid grid-cols-2 gap-6 border-t border-line pt-6 md:grid-cols-4">
            <Meta label="Year" value={project.year} />
            <Meta label="Role" value={project.role} />
            <Meta label="Stack" value={project.stack.join(", ")} />
            <div>
              <dt className="label">Links</dt>
              <dd className="mt-2 flex flex-col gap-1">
                {links.length ? (
                  links.map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="w-fit underline-offset-4 hover:underline">
                      {l.label} ↗
                    </a>
                  ))
                ) : (
                  <span className="text-muted">—</span>
                )}
              </dd>
            </div>
          </dl>
        </Reveal>
      </header>

      <Reveal delay={0.15} className="mx-auto mt-16 max-w-[1500px] px-3 sm:px-6">
        <div className="aspect-[16/9] overflow-hidden rounded-[28px] sm:rounded-[36px]" style={{ backgroundColor: project.tint }}>
          <ProjectVisual project={project} priority />
        </div>
      </Reveal>

      {project.stats && (
        <div className="mx-auto mt-20 flex max-w-[1400px] flex-wrap gap-x-20 gap-y-8 px-5 sm:px-10">
          {project.stats.map((s) => (
            <Reveal key={s.label}>
              <div className="text-[clamp(3rem,7vw,6rem)] font-medium leading-none tracking-[-0.05em]">{s.value}</div>
              <div className="label mt-3">{s.label}</div>
            </Reveal>
          ))}
        </div>
      )}

      <div className="mx-auto mt-24 max-w-[1400px] px-5 sm:px-10">
        {sections.map((s) => (
          <Reveal key={s.label}>
            <section className="grid gap-4 border-t border-line py-12 lg:grid-cols-[1fr_2fr]">
              <h2 className="label pt-2">{s.label}</h2>
              <p className="max-w-3xl text-xl leading-relaxed tracking-[-0.01em] sm:text-2xl">{s.body}</p>
            </section>
          </Reveal>
        ))}
      </div>

      {project.gallery && (
        <div className="mx-auto mt-10 grid max-w-[1500px] gap-4 px-3 sm:px-6 md:grid-cols-2">
          {project.gallery.map((g) => (
            <Reveal key={g.src}>
              <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-surface">
                <Image src={g.src} alt={g.alt} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
              </div>
            </Reveal>
          ))}
        </div>
      )}

      {next.slug !== project.slug && (
        <Link
          href={`/projects/${next.slug}`}
          className="group mx-auto mt-[14vh] block max-w-[1400px] border-t border-line px-5 pt-10 sm:px-10"
        >
          <span className="label">Next project</span>
          <div className="mt-4 flex items-center justify-between gap-6">
            <span className="text-[clamp(3rem,9vw,8rem)] font-medium leading-none tracking-[-0.05em] transition-colors group-hover:text-accent">
              {next.title}
            </span>
            <span className="text-5xl transition-transform duration-500 group-hover:translate-x-2">→</span>
          </div>
        </Link>
      )}
    </article>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className="mt-2">{value}</dd>
    </div>
  );
}
