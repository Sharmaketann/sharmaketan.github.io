import Link from "next/link";
import { ProjectCard } from "@/components/project-card";
import { WEB_APPS, WORK } from "@/data/projects";
import { POSITIONS, label } from "@/data/career";
import { generatePageMetadata } from "../seo";

export const metadata = generatePageMetadata({
  title: "Projects",
  description: "How I built a market replay simulator, led insurance integrations and built the API behind this portfolio.",
});

const action = "inline-flex min-h-[44px] items-center font-semibold text-[var(--ink-accent)] hover:underline underline-offset-4";

export default function Projects() {
  return (
    <section>
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Selected work</h1>
      <p className="mb-8 mt-3 max-w-[64ch] leading-relaxed text-[var(--secondary-ink)]">
        Two systems I worked on in production, plus the API behind this site.
        The workflows are simplified to keep employer code and data private.
      </p>

      {WORK.map((work) => {
        const role = POSITIONS.find((p) => p.org === work.org);
        return (
          <article key={work.id} id={work.id} className="grid scroll-mt-4 items-start gap-6 border-t border-[var(--rule)] py-10 lg:grid-cols-[1.45fr_1fr] lg:gap-16">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{work.title}</h2>
              <div className="my-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-[var(--secondary-ink)]">
                {work.href ? <a className="underline underline-offset-4" href={work.href}>{work.org} ↗</a> : work.org}
                {role && <><span>{role.role}</span><span>{label(role.start)} – {role.end ? label(role.end) : "present"}</span></>}
              </div>
              <p className="mt-5 max-w-[64ch] text-lg leading-relaxed">{work.summary}</p>
              <ul className="my-5 max-w-[68ch] list-disc space-y-2 pl-5 leading-relaxed text-[var(--secondary-ink)] marker:text-[var(--ink-accent)]">
                {work.points.map((point) => <li key={point}>{point}</li>)}
              </ul>
              <p className="max-w-[60ch] border-l-2 border-[var(--ink-accent)] pl-4 font-medium leading-relaxed">{work.outcome}</p>
            </div>
            <div>
              <div className="rounded-xl border border-[var(--rule)] bg-[var(--desk-surface)] p-5 sm:p-6">
                <h3 className="mb-4 text-lg font-semibold">{work.flowLabel}</h3>
                {work.flow.map(([step, description], index) => (
                  <details key={step} open={index === 0} className="group relative border-l border-[var(--rule)] pl-5 last:border-transparent">
                    <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-2 font-medium hover:text-[var(--ink-accent)] [&::-webkit-details-marker]:hidden">
                      <span aria-hidden className="absolute -left-[5px] h-[9px] w-[9px] rounded-full border border-[var(--ink-accent)] bg-[var(--desk-surface)] group-open:bg-[var(--ink-accent)]" />
                      {step}
                      <span aria-hidden className="ml-auto text-lg text-[var(--ink-accent)] motion-safe:transition-transform group-open:rotate-45">+</span>
                    </summary>
                    <p className="pb-4 pr-3 text-sm leading-relaxed text-[var(--secondary-ink)]">{description}</p>
                  </details>
                ))}
                <p className="mt-4 border-t border-[var(--rule)] pt-4 text-sm leading-relaxed text-[var(--secondary-ink)]">{work.stack.join(" · ")}</p>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-6">
                {work.id === "trading" ? (
                  <><Link href="/#labs" className={action}>Try market replay</Link><Link href="/backtest" className={action}>Run a backtest</Link></>
                ) : (
                  <><Link href="/insurance" className={action}>Insurance case study</Link><Link href="/insurance#quote-demo" className={action}>Compare carriers</Link></>
                )}
              </div>
            </div>
          </article>
        );
      })}

      <article className="grid items-start gap-5 border-t border-[var(--rule)] py-10 lg:grid-cols-[1.45fr_1fr] lg:gap-16">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">The API behind this portfolio</h2>
          <p className="mt-4 max-w-[65ch] leading-relaxed text-[var(--secondary-ink)]">
            The ticker above reads delayed quotes from my Next.js API. I normalise the prices,
            cache the response for a minute and mark older data as stale if the provider fails.
            With no cached data, the endpoint returns a 503 and the ticker goes offline.
          </p>
        </div>
        <div className="flex flex-col items-start">
          <Link className={action} href="/api-docs">Inspect the market API ↗</Link>
          <a className={action} href="https://github.com/Sharmaketann/sharmaketan.github.io/tree/master/src/lib">Read the source on GitHub ↗</a>
          <Link className={action} href="/colophon">Explore the stack ↗</Link>
        </div>
      </article>

      <details className="border-y border-[var(--rule)] py-4">
        <summary className="cursor-pointer py-2 text-lg font-medium">Earlier projects ({WEB_APPS.length})</summary>
        <div className="my-8 grid gap-x-10 gap-y-12 sm:grid-cols-2">
          {WEB_APPS.map((project) => <ProjectCard project={project} key={project.title} />)}
        </div>
      </details>
    </section>
  );
}
