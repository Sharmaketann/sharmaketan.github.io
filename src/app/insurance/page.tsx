import type { Metadata } from "next";
import Link from "next/link";
import { QuoteDemo } from "./quote-demo";
import styles from "./policy-desk.module.css";

const description = "How Sharma Ketan led the build of a broker platform that brought 13+ insurers into one workflow, from carrier onboarding to production.";

export const metadata: Metadata = {
  title: "Policy Desk · Insurance Engineering",
  description,
  alternates: { canonical: "/insurance" },
  openGraph: { title: "Policy Desk | Sharma Ketan", description, url: "/insurance", type: "website" },
  twitter: { title: "Policy Desk | Sharma Ketan", description, card: "summary" },
};

const resume = "/Sharma_Ketan_Insurance_Resume.pdf";
const categories = [
  ["01", "Two-wheelers", "Motor insurance"],
  ["02", "Private cars", "Motor insurance"],
  ["03", "Passenger commercial", "PCV motor insurance"],
  ["04", "Goods commercial", "GCV motor insurance"],
  ["05", "Selected health", "Health integrations"],
];
const ownership = [
  ["Onboarded carriers", "Worked through insurer-specific contracts and mapped the fields required for quotes, proposals, and policy issuance."],
  ["Standardised the flow", "Helped design a shared interface so broker workflows did not have to change for every partner or KYC rule."],
  ["Shipped to production", "Led the full-stack work from the first integrations through rollout, working with the Risk and DevOps teams."],
];

export default function InsurancePage() {
  return (
    <div className={styles.desk} data-portfolio-mode="insurance">
      <div className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><span className={styles.liveDot} aria-hidden="true" /> Policy Desk <span aria-hidden="true">/</span> Insurance Engineering</p>
          <h1>I led the build of a broker platform that brought <strong>13+ insurers</strong> into one workflow.</h1>
          <p className={styles.lede}>I’m Sharma Ketan, a backend engineer in Mumbai and former Full Stack Lead at Insure Efficient. I led the build from carrier onboarding and API standardisation to production rollout.</p>
          <div className={styles.actions}>
            <a className={styles.primary} href="#case-study">Read the case study <span aria-hidden="true">↓</span></a>
            <a className={styles.secondary} href={resume} download>Download insurance résumé <span aria-hidden="true">↓</span></a>
            <Link className={styles.inlineLink} href="/contact">Contact me <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
        <aside className={styles.scope} aria-labelledby="scope-title">
          <div className={styles.scopeTop}><span id="scope-title">Integration scope</span><span>INSURE EFFICIENT</span></div>
          <div className={styles.metric}><strong>13+</strong><span>insurers brought<br />into one workflow</span></div>
          <ul>
            {categories.map(([number, label, type]) => <li key={number}><span>{number}</span><strong>{label}</strong><small>{type}</small></li>)}
          </ul>
        </aside>
      </div>

      <section className={styles.section} id="case-study" aria-labelledby="case-study-title">
        <div className={styles.sectionHead}>
          <div><p className={styles.eyebrow}>01 / Case study</p><h2 id="case-study-title">One portal, many insurer contracts.</h2></div>
          <p>Each carrier had its own API and rules. Brokers needed one place to compare quotes and issue policies without learning a different workflow for every insurer.</p>
        </div>
        <div className={styles.ownership}>
          {ownership.map(([title, detail], index) => (
            <article key={title}><span className={styles.stepIndex}>0{index + 1}</span><h3>{title}</h3><p>{detail}</p></article>
          ))}
        </div>
      </section>

      <QuoteDemo />

      <aside className={styles.current} aria-label="Current role">
        <div><p className={styles.eyebrow}>Currently at Wizzer AdvisorTech</p><p>I build market-data services, contribute to backtesting, and use a market-day replay to test fixes before release.</p></div>
        <Link href="/book-journey" className={styles.inlineLink}>Full career journey <span aria-hidden="true">↗</span></Link>
      </aside>
    </div>
  );
}
