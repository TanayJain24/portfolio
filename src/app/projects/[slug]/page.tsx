import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getProject, projects, type Project } from "@/content/projects";
import { site } from "@/content/site";
import { JsonLd, personId } from "@/components/json-ld";
import { ProjectVisual } from "@/components/project-visual";
import { Reveal } from "@/components/reveal";
import { SharedMedia, SharedTitle } from "@/components/shared-element";
import { DemoEmbed } from "@/demos/demo-embed";
import { projectTheme } from "./theme";

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) return {};
  const url = `/projects/${slug}`;
  const title = `${project.title} | ${site.name}`;
  return {
    title: project.title,
    description: project.summary,
    alternates: { canonical: url },
    openGraph: { type: "article", siteName: site.name, url, title, description: project.summary },
    twitter: { card: "summary_large_image", title, description: project.summary },
  };
}

// Every slug is prerendered via generateStaticParams; the Suspense boundary
// keeps navigations instant if a new slug ever renders on demand.
export default function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <ProjectContent params={params} />
    </Suspense>
  );
}

async function ProjectContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) notFound();

  const index = projects.indexOf(project);
  const next = projects[(index + 1) % projects.length];

  const links = [
    project.links.live && { label: "Visit site", href: project.links.live },
    project.links.github && { label: "Source", href: project.links.github },
    project.links.video && { label: "Demo video", href: project.links.video },
  ].filter(Boolean) as { label: string; href: string }[];

  return (
    <article className="project-theme pb-[10vh]" style={projectTheme(project)}>
      <JsonLd data={projectGraph(project)} />

      <div className="project-band pt-36">
        {/* The title and media skip <Reveal>: they're the targets of the
            shared-element morph and have to be visible when it's captured. */}
        <header className="mx-auto max-w-[1400px] px-5 sm:px-10">
          <Link href="/projects" transitionTypes={["nav-back"]} className="label hover:text-fg">
            ← Index
          </Link>
          <p className="label mt-10">{project.kind}</p>
          <h1 className="mt-3 text-[clamp(3.5rem,11vw,10rem)] font-medium leading-[0.88] tracking-[-0.055em]">
            <SharedTitle slug={project.slug}>
              <span className="inline-block">{project.title}</span>
            </SharedTitle>
          </h1>
          <Reveal y={12}>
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
                  {links.map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="w-fit underline-offset-4 hover:underline">
                      {l.label} ↗
                    </a>
                  ))}
                  {project.privateSource && (
                    <a href={`mailto:${site.email}?subject=${encodeURIComponent(project.title)}`} className="w-fit text-muted underline-offset-4 hover:text-fg hover:underline">
                      Source private, ask me
                    </a>
                  )}
                  {!links.length && !project.privateSource && <span className="text-muted">-</span>}
                </dd>
              </div>
            </dl>
          </Reveal>
        </header>
      </div>

      {/* Projects without a demo or a cover image go straight to the write-up. */}
      {(project.demo || project.cover) && (
        <div className="mx-auto mt-16 max-w-[1500px] px-3 sm:px-6">
          {project.demo ? (
            <figure>
              <SharedMedia slug={project.slug}>
                <div
                  className="relative h-[78svh] min-h-[480px] overflow-hidden rounded-[28px] text-white sm:rounded-[36px] md:h-auto md:aspect-[16/9] md:min-h-0"
                  style={{ backgroundColor: project.tint }}
                >
                  <DemoEmbed id={project.demo} />
                </div>
              </SharedMedia>
              {project.demoNote && (
                <figcaption className="mx-auto mt-4 flex max-w-[1400px] gap-3 px-2 text-sm text-muted sm:px-4">
                  <span className="label shrink-0 pt-0.5 text-accent">{project.demo === "pantheon" ? "Video" : "Live"}</span>
                  {project.demoNote}
                </figcaption>
              )}
            </figure>
          ) : (
            <SharedMedia slug={project.slug}>
              <div className="aspect-[16/9] overflow-hidden rounded-[28px] sm:rounded-[36px]" style={{ backgroundColor: project.tint }}>
                <ProjectVisual project={project} priority />
              </div>
            </SharedMedia>
          )}
        </div>
      )}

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
        {project.sections.map((s) => (
          <Reveal key={s.heading}>
            <section className="grid gap-4 border-t border-line py-12 lg:grid-cols-[1fr_2fr]">
              <h2 className="label pt-2">{s.heading}</h2>
              <div className="max-w-3xl space-y-5 text-lg leading-relaxed sm:text-xl">
                {s.body.map((para, i) => (
                  <p key={i} className={i === 0 ? "text-fg" : "text-fg/80"}>
                    {para}
                  </p>
                ))}
              </div>
            </section>
          </Reveal>
        ))}
      </div>

      {project.gallery && project.gallery.length > 0 && (
        <div className="mx-auto mt-10 grid max-w-[1100px] gap-x-4 gap-y-10 px-3 sm:px-6 md:grid-cols-2">
          {project.gallery.map((g) => (
            <Reveal key={g.src} className={g.wide ? "md:col-span-2" : undefined}>
              <figure>
                <div
                  className="relative overflow-hidden rounded-3xl"
                  style={{ aspectRatio: g.ratio ?? "4 / 3", backgroundColor: g.contain ? project.tint : "var(--surface)" }}
                >
                  <Image
                    src={g.src}
                    alt={g.alt}
                    fill
                    sizes={g.wide ? "100vw" : "(min-width: 768px) 50vw, 100vw"}
                    className={g.contain ? "object-contain p-6" : "object-cover"}
                  />
                </div>
                {g.caption && <figcaption className="mt-3 px-1 text-sm text-muted">{g.caption}</figcaption>}
              </figure>
            </Reveal>
          ))}
        </div>
      )}

      {next.slug !== project.slug && (
        <Link
          href={`/projects/${next.slug}`}
          prefetch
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

// CreativeWork + breadcrumbs, credited to the Person declared in the layout.
function projectGraph(project: Project) {
  const url = `${site.url}/projects/${project.slug}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CreativeWork",
        "@id": `${url}#work`,
        name: project.title,
        headline: project.title,
        description: project.summary,
        url,
        image: `${url}/opengraph-image`,
        dateCreated: project.year.slice(0, 4),
        keywords: [...project.tags, ...project.stack].join(", "),
        author: { "@type": "Person", "@id": personId, name: site.name, url: site.url },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: site.url },
          { "@type": "ListItem", position: 2, name: "Projects", item: `${site.url}/projects` },
          { "@type": "ListItem", position: 3, name: project.title, item: url },
        ],
      },
    ],
  };
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className="mt-2">{value}</dd>
    </div>
  );
}
