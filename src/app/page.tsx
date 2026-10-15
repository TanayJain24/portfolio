import Link from "next/link";
import { experience, site } from "@/content/site";
import { featuredProjects, projects } from "@/content/projects";
import { Hero } from "@/components/hero";
import { ScrollText } from "@/components/scroll-text";
import { ProjectStack } from "@/components/project-stack";
import { Reveal } from "@/components/reveal";
import { CopyEmail } from "@/components/copy-email";

export default function Home() {
  return (
    <>
      <Hero />

      <section className="px-5 py-[18vh] sm:px-10">
        <div className="mx-auto max-w-[1400px]">
          <span className="label">( Intro )</span>
          <ScrollText
            text={site.manifesto}
            className="mt-8 max-w-5xl text-[clamp(1.9rem,4.4vw,4rem)] font-medium leading-[1.08] tracking-[-0.035em]"
          />
        </div>
      </section>

      <section id="work" className="scroll-mt-10">
        <div className="mx-auto flex max-w-[1400px] items-end justify-between px-5 pb-4 sm:px-10">
          <Reveal>
            <span className="label">( Selected work )</span>
            <h2 className="mt-4 text-5xl font-medium tracking-[-0.045em] sm:text-7xl">
              Things I&apos;ve <span className="font-serif font-normal italic">shipped</span>
            </h2>
          </Reveal>
          <span className="label hidden sm:block">{String(featuredProjects.length).padStart(2, "0")} projects</span>
        </div>
        <ProjectStack projects={featuredProjects} />
        <div className="flex justify-center pb-[12vh] pt-10">
          <Link
            href="/projects"
            className="group inline-flex items-center gap-2 rounded-full border border-line px-6 py-3 text-sm transition-colors hover:bg-fg hover:text-bg"
          >
            See all {projects.length} projects
            <span className="transition-transform duration-500 group-hover:translate-x-1">→</span>
          </Link>
        </div>
      </section>

      <section id="about" className="scroll-mt-16 border-t border-line px-5 py-[14vh] sm:px-10">
        <div className="mx-auto grid max-w-[1400px] gap-12 lg:grid-cols-[1fr_2fr]">
          <Reveal>
            <span className="label">( Experience )</span>
            <h2 className="mt-4 text-5xl font-medium tracking-[-0.045em]">
              Where I&apos;ve <span className="font-serif font-normal italic">been</span>
            </h2>
          </Reveal>
          <ol>
            {experience.map((e, i) => (
              <li key={i} className="border-t border-line">
                <Reveal delay={i * 0.06} className="grid gap-2 py-7 sm:grid-cols-[160px_1fr]">
                  <span className="font-mono text-sm text-muted">{e.period}</span>
                  <div>
                    <h3 className="text-xl font-medium tracking-tight">
                      {e.title} <span className="text-muted">· {e.org}</span>
                    </h3>
                    <p className="mt-1.5 max-w-xl text-muted">{e.blurb}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="contact" className="px-5 pb-[16vh] pt-[10vh] sm:px-10">
        <div className="mx-auto max-w-[1400px]">
          <Reveal>
            <span className="label">( Contact )</span>
            <h2 className="mt-6 text-[clamp(3.5rem,11vw,10rem)] font-medium leading-[0.9] tracking-[-0.055em]">
              Let&apos;s build
              <br />
              <span className="font-serif font-normal italic text-accent">something.</span>
            </h2>
          </Reveal>
          <Reveal delay={0.1} className="mt-12 flex flex-wrap items-center gap-4">
            <CopyEmail />
            <a
              href={site.resume}
              target="_blank"
              className="rounded-full border border-line px-6 py-3.5 text-[15px] transition-colors hover:bg-fg hover:text-bg"
            >
              Résumé ↗
            </a>
          </Reveal>
        </div>
      </section>
    </>
  );
}
