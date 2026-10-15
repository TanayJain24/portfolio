import Image from "next/image";
import Link from "next/link";
import { education, experience, site, skills } from "@/content/site";
import { featuredProjects, projects } from "@/content/projects";
import { Hero } from "@/components/hero";
import { NetworkMap } from "@/components/network-map";
import { ProjectStack } from "@/components/project-stack";
import { Reveal } from "@/components/reveal";
import { CopyEmail } from "@/components/copy-email";

export default function Home() {
  const more = projects.filter((p) => !p.featured);

  return (
    <>
      <Hero />

      <section id="network" className="scroll-mt-16 px-3 pb-[14vh] pt-[6vh] sm:px-6">
        <div className="mx-auto max-w-[1500px]">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-end justify-between gap-6 px-2 pb-8 sm:px-4">
            <Reveal>
              <span className="label">01 — Architecture</span>
              <h2 className="mt-4 text-5xl font-medium tracking-[-0.045em] sm:text-7xl">
                argmax<span className="text-faint">(</span>
                <span className="font-serif font-normal italic">Tanay</span>
                <span className="text-faint">)</span>
              </h2>
            </Reveal>
            <span className="label max-w-[18rem] sm:text-right">Hover a node to trace its path. Click to open it.</span>
          </div>
          <Reveal y={40}>
            <NetworkMap />
          </Reveal>
        </div>
      </section>

      <section id="work" className="scroll-mt-10">
        <div className="mx-auto flex max-w-[1400px] items-end justify-between px-5 pb-4 sm:px-10">
          <Reveal>
            <span className="label">02 — Selected work</span>
            <h2 className="mt-4 text-5xl font-medium tracking-[-0.045em] sm:text-7xl">
              Things I&apos;ve <span className="font-serif font-normal italic">shipped</span>
            </h2>
          </Reveal>
          <span className="label hidden max-w-[16rem] text-right sm:block">
            Three of these run live in your browser
          </span>
        </div>
        <ProjectStack projects={featuredProjects} />

        <div className="mx-auto max-w-[1400px] px-5 pb-[12vh] pt-6 sm:px-10">
          <Reveal>
            <h3 className="label">Also</h3>
          </Reveal>
          <ul className="mt-4">
            {more.map((p) => (
              <li key={p.slug} className="border-t border-line last:border-b">
                <Link
                  href={`/projects/${p.slug}`}
                  className="group grid gap-1 py-5 sm:grid-cols-[1fr_2fr_auto] sm:items-baseline sm:gap-8"
                >
                  <span className="text-xl font-medium tracking-tight transition-colors group-hover:text-accent">{p.title}</span>
                  <span className="text-muted">{p.summary}</span>
                  <span className="font-mono text-sm text-muted">{p.year}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/projects"
            className="group mt-8 inline-flex items-center gap-2 rounded-full border border-line px-6 py-3 text-sm transition-colors hover:bg-fg hover:text-bg"
          >
            Full index
            <span className="transition-transform duration-500 group-hover:translate-x-1">→</span>
          </Link>
        </div>
      </section>

      <section id="about" className="scroll-mt-16 border-t border-line px-5 py-[14vh] sm:px-10">
        <div className="mx-auto grid max-w-[1400px] gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-24">
          <Reveal className="lg:sticky lg:top-28 lg:self-start">
            <span className="label">03 — About</span>
            <div className="relative mt-6 aspect-[4/5] w-full max-w-sm overflow-hidden rounded-3xl bg-surface">
              <Image
                src="/me.jpg"
                alt={`Portrait of ${site.name}`}
                fill
                sizes="(min-width: 1024px) 384px, 90vw"
                className="object-cover object-top grayscale-[0.15]"
              />
            </div>
            <dl className="mt-6 max-w-sm space-y-3 text-sm">
              <div className="flex justify-between gap-4 border-t border-line pt-3">
                <dt className="text-muted">Studying</dt>
                <dd className="text-right">{education.degree}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-line pt-3">
                <dt className="text-muted">Minor</dt>
                <dd className="text-right">{education.minor.replace("Minor in ", "")}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-line pt-3">
                <dt className="text-muted">Graduating</dt>
                <dd>{education.grad}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-line pt-3">
                <dt className="text-muted">GPA</dt>
                <dd className="font-mono">{education.gpa}</dd>
              </div>
            </dl>
          </Reveal>

          <div>
            <Reveal>
              <h2 className="text-5xl font-medium tracking-[-0.045em] sm:text-6xl">
                Hi, I&apos;m <span className="font-serif font-normal italic">Tanay.</span>
              </h2>
              <div className="mt-8 max-w-2xl space-y-5 text-lg leading-relaxed text-fg/85 sm:text-xl">
                {site.about.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </Reveal>

            <div id="experience" className="mt-20 scroll-mt-28">
              <Reveal>
                <h3 className="label">Experience</h3>
              </Reveal>
              <ol className="mt-4">
                {experience.map((e) => (
                  <li key={e.org} className="border-t border-line">
                    <Reveal className="grid gap-3 py-8 sm:grid-cols-[150px_1fr]">
                      <span className="font-mono text-sm text-muted">{e.period}</span>
                      <div>
                        <h4 className="text-xl font-medium tracking-tight">
                          {e.org} <span className="text-muted">— {e.title}</span>
                        </h4>
                        <p className="label mt-1 normal-case tracking-normal">{e.place}</p>
                        <ul className="mt-4 space-y-2 text-fg/80">
                          {e.points.map((pt, i) => (
                            <li key={i} className="relative pl-5 before:absolute before:left-0 before:top-[0.7em] before:h-px before:w-2.5 before:bg-faint">
                              {pt}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </Reveal>
                  </li>
                ))}
              </ol>
            </div>

            <div className="mt-16">
              <Reveal>
                <h3 className="label">Toolbox</h3>
              </Reveal>
              <dl className="mt-4">
                {Object.entries(skills).map(([group, items]) => (
                  <Reveal key={group} className="grid gap-2 border-t border-line py-5 sm:grid-cols-[150px_1fr]">
                    <dt className="text-sm text-muted">{group}</dt>
                    <dd className="text-fg/85">{items.join(" · ")}</dd>
                  </Reveal>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>

      <section id="contact" className="px-5 pb-[16vh] pt-[10vh] sm:px-10">
        <div className="mx-auto max-w-[1400px]">
          <Reveal>
            <span className="label">04 — Contact</span>
            <h2 className="mt-6 text-[clamp(3.5rem,11vw,10rem)] font-medium leading-[0.9] tracking-[-0.055em]">
              Let&apos;s build
              <br />
              <span className="font-serif font-normal italic text-accent">something.</span>
            </h2>
            <p className="mt-8 max-w-xl text-lg text-muted">
              {site.status}. Email is the fastest way to reach me.
            </p>
          </Reveal>
          <Reveal delay={0.1} className="mt-10 flex flex-wrap items-center gap-4">
            <CopyEmail />
            <a
              href={site.resume}
              target="_blank"
              className="rounded-full border border-line px-6 py-3.5 text-[15px] transition-colors hover:bg-fg hover:text-bg"
            >
              Résumé ↗
            </a>
            {site.socials.map((s) => (
              <a
                key={s.href}
                href={s.href}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-line px-6 py-3.5 text-[15px] transition-colors hover:bg-fg hover:text-bg"
              >
                {s.label} ↗
              </a>
            ))}
          </Reveal>
        </div>
      </section>
    </>
  );
}
