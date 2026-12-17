"use client";

import { useState } from "react";
import styles from "./policy-desk.module.css";

const examples = {
  a: { name: "Sample carrier A", raw: '{ "premium": 2180, "cover": "PACKAGE", "kyc": "AFTER_QUOTE" }', premium: "₹2,180", kyc: "After quote", sequence: ["Quote", "KYC", "Proposal", "Payment", "Issuance"] },
  b: { name: "Sample carrier B", raw: '{ "total_paise": 231000, "product_code": "COMP", "verify_at": "AFTER_PROPOSAL" }', premium: "₹2,310", kyc: "After proposal", sequence: ["Quote", "Proposal", "KYC", "Payment", "Issuance"] },
};

export function QuoteDemo() {
  const [selected, setSelected] = useState<keyof typeof examples>("a");
  const carrier = examples[selected];

  return (
    <section className={styles.section} id="quote-demo" aria-labelledby="quote-demo-title">
      <div className={styles.sectionHead}>
        <div><p className={styles.eyebrow}>02 / Interactive example</p><h2 id="quote-demo-title">Different APIs. One broker workflow.</h2></div>
        <p>Switch carriers to see how different fields, units, and KYC timing map into one broker-facing format.</p>
      </div>
      <div className={styles.demo}>
        <div className={styles.demoTop}>
          <span className={styles.env}><i aria-hidden="true" /> Synthetic data</span>
          <fieldset className={styles.carrierSelect}>
            <legend className={styles.srOnly}>Example carrier</legend>
            {Object.entries(examples).map(([key, value]) => (
              <label key={key}>
                <input type="radio" name="policy-carrier" value={key}
                  checked={selected === key} onChange={() => setSelected(key as keyof typeof examples)} />
                <span>{value.name}</span>
              </label>
            ))}
          </fieldset>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <div className={styles.previewGrid}>
            <div className={styles.raw}>
              <p className={styles.miniLabel}>01 / Carrier payload</p>
              <pre><code>{JSON.stringify(JSON.parse(carrier.raw), null, 2)}</code></pre>
            </div>
            <div className={styles.normalized}>
              <p className={styles.miniLabel}>02 / Standard quote</p>
              <dl>
                <div><dt>Premium</dt><dd>{carrier.premium}</dd></div>
                <div><dt>Cover</dt><dd>Comprehensive</dd></div>
                <div><dt>Identity check</dt><dd>{carrier.kyc}</dd></div>
              </dl>
            </div>
          </div>
          <ol className={styles.flow} aria-label={`Workflow for ${carrier.name}`}>
            {carrier.sequence.map((step) => <li key={step} data-step={step === "KYC" ? "kyc" : undefined}>{step}</li>)}
          </ol>
        </div>
        <p className={styles.demoNote}>Illustrative payloads and premiums. No real insurer data, live quote, or customer information.</p>
      </div>
    </section>
  );
}
