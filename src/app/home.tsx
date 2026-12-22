import { SOCIALS } from "../data/socials";
import { SocialLink } from "@/components/social-link";
import { allBlogs } from "contentlayer/generated";
import { BlogCard } from "@/components/blog-card";
import React from "react";
import { PORTFOLIO_CONFIG } from "@/data/portfolio.config";
import Link from "next/link";
import { CareerCurve } from "@/components/career-curve";
import { Tearsheet } from "@/components/tearsheet";
import { PositionsBook } from "@/components/positions-book";
import { LanyardPass } from "@/components/lanyard-pass";

import { EngineeringLabs } from "@/components/engineering-labs";

const TECH = [
  "TypeScript", "Node.js", "Python", "MongoDB",
  "Redis", "ClickHouse", "WebSocket", "React", "Next.js",
];

const JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Sharma Ketan",
    url: PORTFOLIO_CONFIG.site.url,
    jobTitle: "Senior Backend Developer",
    knowsAbout: [...TECH],
    sameAs: [
      PORTFOLIO_CONFIG.socials.github,
      PORTFOLIO_CONFIG.socials.linkedin,
      PORTFOLIO_CONFIG.socials.x,
    ],
    email: PORTFOLIO_CONFIG.email,
    worksFor: {
      "@type": "Organization",
      name: PORTFOLIO_CONFIG.currentEmployer.name,
      url: PORTFOLIO_CONFIG.currentEmployer.url,
    },
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    url: PORTFOLIO_CONFIG.site.url,
    name: PORTFOLIO_CONFIG.site.title,
    description: PORTFOLIO_CONFIG.site.description,
    author: { "@type": "Person", name: "Sharma Ketan" },
  },
];

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Home() {
  const blogs = allBlogs.filter((blog) => !blog.draft)
    .sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    )
    .slice(0, 3);

  return (
    <React.Fragment>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <section className="grid items-center gap-x-6 md:-mt-8 md:grid-cols-[1.4fr_1fr] lg:grid-cols-[1.5fr_1fr]">
        <div className="border-b border-[var(--rule)] pb-6 pt-2 md:border-0 md:py-10">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-[var(--ink-accent)] sm:text-base">
            Senior Backend Developer <span aria-hidden>/</span> Mumbai
          </p>
          <h1 className="mt-4 text-[clamp(2.5rem,6.5vw,5.5rem)] font-semibold leading-none tracking-[-0.065em]">
            Sharma Ketan
          </h1>
          <p className="mt-6 max-w-[27ch] text-[clamp(1.4rem,2.6vw,2.15rem)] font-medium leading-[1.15] tracking-tight">
            I build backend systems for trading and insurance.
          </p>
          <p className="mt-5 max-w-[57ch] text-base leading-relaxed text-[var(--secondary-ink)] lg:text-lg">
            At <a className="underline underline-offset-4" href={PORTFOLIO_CONFIG.currentEmployer.url}>Wizzer</a>,
            I build market data pipelines and contribute to the backtesting engine.
            Previously, I led the team that connected 13+ insurers to{" "}
            <Link href="/insurance" className="underline underline-offset-4">one platform</Link>.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-2 text-[13px] font-semibold sm:gap-3 sm:text-sm">
            <Link href="/projects" className="rounded-md bg-[#edbc73] px-2.5 py-3 sm:px-4 text-[#201905] hover:bg-[#f4ce96]">
              View work
            </Link>
            <a href={PORTFOLIO_CONFIG.resume} download className="rounded-md border border-slate-400 px-2.5 py-3 sm:px-4 hover:border-[var(--ink-accent)]">
              Résumé ↓
            </a>
            <Link href="/contact" className="px-1 py-3 hover:underline">Contact</Link>
          </div>
        </div>
        <LanyardPass />
      </section>

      <EngineeringLabs />

      <section id="about" className="mt-14">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-3xl font-semibold tracking-tight">About me</h2>
          <Link href="/book-journey" className="font-medium text-[var(--ink-accent)] hover:underline">Full experience ↗</Link>
        </div>
        <div className="my-6 grid gap-5 leading-relaxed text-[var(--secondary-ink)] md:grid-cols-2 md:gap-12">
          <p>
            I started with SQL and .NET, moved into full-stack development at Sapio Analytics
            and led a team building insurance software at Insure Efficient. Today I work
            with TypeScript and Python on real-time data, using Redis for fast reads
            and ClickHouse for analytics.
          </p>
          <p>
            I like problems I can reproduce and explain. I write about things like{" "}
            <Link className="underline underline-offset-4" href="/blog/idempotency-keys">making retries safe</Link>{" "}
            and how to teach{" "}
            <Link className="underline underline-offset-4" href="/blog/system-design-housing-society">system design using a housing society</Link>.
            I&apos;m open to backend and platform roles.
          </p>
        </div>
        <Tearsheet />
        <div className="mb-3 mt-7 flex flex-wrap justify-between gap-2 text-sm text-[var(--secondary-ink)]">
          <span>Career timeline · Flat sections show time between roles</span>
          <Link href="/desk" className="hover:underline">Full-screen desk ↗</Link>
        </div>
        <CareerCurve />
      </section>

      <section className="mt-14">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-3xl font-semibold tracking-tight">Latest writing</h2>
          <Link href="/blog" className="font-medium text-[var(--ink-accent)] hover:underline">All posts ↗</Link>
        </div>
        <ul>
          {blogs.map((blog) => (
            <li key={blog.slug}>
              <Link href={`/blog/${blog.slug}`}><BlogCard blog={blog} /></Link>
            </li>
          ))}
        </ul>
      </section>

      <details className="mt-8">
        <summary className="cursor-pointer py-3 text-lg font-medium">My engineering opinions</summary>
        <PositionsBook />
      </details>

      <section className="mt-10 flex flex-wrap items-center justify-between gap-5 border-y border-[var(--rule)] py-8">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Get in touch</h2>
          <a className="mt-2 inline-block text-[var(--ink-accent)] hover:underline" href={`mailto:${PORTFOLIO_CONFIG.email}`}>{PORTFOLIO_CONFIG.email}</a>
        </div>
        <div className="flex flex-wrap gap-4">
          {SOCIALS.map((social) => (
            <SocialLink key={social.label} href={social.href} icon={social.icon}>
              {social.label}
            </SocialLink>
          ))}
        </div>
      </section>
    </React.Fragment>
  );
}
