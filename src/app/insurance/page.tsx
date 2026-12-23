import type { Metadata } from "next";
import Link from "next/link";
import { EIB_NAME } from "@/data/career";
import { PolicyExplorer, QuoteDemo, PolicyIcon } from "./quote-demo";
import styles from "./policy-desk.module.css";

const description = "A case study in connecting 13+ insurers to one broker platform, by Sharma Ketan.";
export const metadata: Metadata = {
  title: "Insurance Engineering",
  description,
  alternates: { canonical: "/insurance" },
  openGraph: { title: "Insurance Engineering | Sharma Ketan", description, url: "/insurance", type: "website" },
};
const resume = "/Sharma_Ketan_Insurance_Resume.pdf";
const ownership = [
  ["connect", "Carrier onboarding", "Mapped each insurer’s inputs, status codes and policy documents into contracts the broker portal could use."],
  ["layers", "A common workflow", "Standardised quotes, proposals and payments while letting KYC happen at the point each carrier required."],
  ["shield", "Production rollout", "Led the full-stack team from the first integrations to production and worked with Risk and DevOps on rollout."],
] as const;

export default function InsurancePage() {
  return (
    <div className={styles.desk} data-portfolio-mode="insurance">
      <section className={styles.hero} aria-labelledby="insurance-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><PolicyIcon name="shield" /> Insurance engineering portfolio</p>
          <h1 id="insurance-title">One broker platform.<br /><strong>13+ insurers.</strong></h1>
          <p className={styles.lede}>I’m Sharma Ketan. I led the team at {EIB_NAME} that took insurer integrations from onboarding and API standardisation to production.</p>
          <div className={styles.actions}>
            <a className={styles.primary} href="#case-study">Explore the case study <span aria-hidden="true">↘</span></a>
            <a className={styles.secondary} href={resume} download>Download insurance résumé <span aria-hidden="true">↓</span></a>
          </div>
          <ul className={styles.proof} aria-label="Project highlights">
            <li><strong>13+</strong><span>Insurers onboarded</span></li>
            <li><strong>200+</strong><span>Carrier API integrations by the team</span></li>
          </ul>
        </div>
        <PolicyExplorer />
      </section>
      <section className={styles.section} id="case-study" aria-labelledby="case-study-title">
        <div className={styles.sectionHead}>
          <div><p className={styles.eyebrow}>{EIB_NAME} · Case study</p><h2 id="case-study-title">What I led</h2></div>
          <p>One broker journey had to work across different insurers without hiding the rules that made each one different.</p>
        </div>
        <div className={styles.ownership}>
          {ownership.map(([icon, title, detail]) => (
            <article key={title}><div className={styles.stepIndex}><PolicyIcon name={icon} /></div><h3>{title}</h3><p>{detail}</p></article>
          ))}
        </div>
      </section>
      <QuoteDemo />
      <aside className={styles.current} aria-label="Current role">
        <div><p className={styles.eyebrow}>Currently at Wizzer AdvisorTech</p><p>I build market-data services, contribute to backtesting, and use a market-day replay to test fixes before release.</p></div>
        <Link href="/book-journey" className={styles.secondary}>Full career journey <span aria-hidden="true">↗</span></Link>
      </aside>
    </div>
  );
}
