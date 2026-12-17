"use client";

import { useState } from "react";
import styles from "./policy-desk.module.css";

export type PolicyIconName = "car" | "bike" | "bus" | "truck" | "heart" | "shield" | "connect" | "layers" | "document";
export function PolicyIcon({ name }: { name: PolicyIconName }) {
  return (
    <svg className={styles.icon} aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {name === "car" && <><path d="m5 15 3-6h14l4 6m-21 0h21l2 3v5H4v-5l1-3Z"/><path d="M11 15v-5m10 5v-5M8 19h2m12 0h2"/><circle cx="9" cy="24" r="2"/><circle cx="23" cy="24" r="2"/></>}
      {name === "bike" && <><circle cx="8" cy="22" r="5"/><circle cx="25" cy="22" r="5"/><path d="m8 22 6-10 5 10H8m11 0 5-13h4m-15 3H9m16 10-2-5"/></>}
      {name === "bus" && <><rect x="5" y="6" width="22" height="16" rx="3"/><path d="M5 16h22M14 7v9m6 5h2m-12 0h2"/><circle cx="10" cy="24" r="2"/><circle cx="23" cy="24" r="2"/></>}
      {name === "truck" && <><path d="M3 8h15v14H3zm15 5h6l5 5v4H18m5-8v5h6"/><circle cx="8" cy="24" r="2.5"/><circle cx="24" cy="24" r="2.5"/></>}
      {name === "heart" && <><path d="M16 27c-3-3-12-8-12-15a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 7-9 12-12 15Z"/><path d="M9 17h4l2-4 3 8 2-4h3"/></>}
      {name === "shield" && <><path d="M16 29S6 25 6 16V7l10-4 10 4v9c0 9-10 13-10 13Z"/><path d="m12 16 3 3 6-6"/></>}
      {name === "connect" && <><rect x="3" y="11" width="8" height="10" rx="2"/><rect x="21" y="4" width="8" height="8" rx="2"/><rect x="21" y="20" width="8" height="8" rx="2"/><path d="M11 16h5m5-8h-5v16h5"/></>}
      {name === "layers" && <><path d="m16 4 13 7-13 7-13-7 13-7Zm-13 12 13 7 13-7m-26 5 13 7 13-7"/></>}
      {name === "document" && <><path d="M8 3h11l6 6v20H8zm11 0v7h6M12 15h9m-9 5h9m-9 5h6"/></>}
    </svg>
  );
}
const categories = [
  { icon: "car", label: "Car", product: "Private car", sample: "Car · personal use", cover: "Package cover", journey: "Compare quotes, submit a proposal, verify identity, collect payment and issue." },
  { icon: "bike", label: "Bike", product: "Two-wheeler", sample: "Two-wheeler · personal use", cover: "Package cover", journey: "Normalise a two-wheeler quote and carry the carrier’s policy fields through issuance." },
  { icon: "bus", label: "Passenger", product: "Passenger commercial", sample: "Passenger transport · PCV", cover: "Motor package cover", journey: "Map commercial passenger details into the carrier’s proposal before collection and issuance." },
  { icon: "truck", label: "Goods", product: "Goods commercial", sample: "Goods transport · GCV", cover: "Motor package cover", journey: "Standardise the commercial goods vehicle request without dropping carrier-specific fields." },
  { icon: "heart", label: "Health", product: "Selected health integrations", sample: "Health product · example", cover: "Illustrative health cover", journey: "Selected health integrations supported the insurance portfolio beyond motor." },
] satisfies { icon: PolicyIconName; label: string; product: string; sample: string; cover: string; journey: string }[];

export function PolicyExplorer() {
  const [active, setActive] = useState(0);
  const product = categories[active];
  return (
    <div className={styles.explorer}>
      <fieldset className={styles.products}>
        <legend className={styles.srOnly}>Choose an insurance product example</legend>
        {categories.map((item, index) => (
          <label className={styles.product} key={item.icon}>
            <input type="radio" name="policy-product" checked={active === index} onChange={() => setActive(index)} />
            <span className={styles.productTile}><PolicyIcon name={item.icon} /></span>
            <span>{item.label}</span>
          </label>
        ))}
      </fieldset>
      <div className={styles.schedule} aria-live="polite" aria-atomic="true">
        <div className={styles.scheduleBar}><PolicyIcon name="document" /> <span>Sample policy schedule</span></div>
        <div className={styles.scheduleBody}>
          <div className={styles.scheduleTitle}><div><p className={styles.eyebrow}>PORTFOLIO DEMO · NOT A LIVE POLICY</p><h2>{product.product}</h2></div><span className={styles.scheduleStamp} key={product.icon}><PolicyIcon name={product.icon} /></span></div>
          <dl className={styles.scheduleTable}>
            <div className={styles.scheduleTableHead} aria-hidden="true"><span>Policy detail</span><span>Sample value</span></div>
            <div><dt>Product scope</dt><dd>{product.sample}</dd></div>
            <div><dt>Cover type</dt><dd>{product.cover}</dd></div>
            <div><dt>Document status</dt><dd>Illustrative only</dd></div>
          </dl>
          <p className={styles.productNote}>{product.journey}</p>
          <a className={styles.demoLink} href="#quote-demo">Try the carrier workflow <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </div>
  );
}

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
