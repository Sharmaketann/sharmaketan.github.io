"use client";

import Link from "next/link";
import { useState } from "react";
import { replay } from "@/lib/replay";
import { ApiProof } from "./api-proof";
import styles from "./engineering-labs.module.css";

export function EngineeringLabs() {
  const [insurance, setInsurance] = useState(false);
  const [byTime, setByTime] = useState(false);
  const [secondCarrier, setSecondCarrier] = useState(false);
  const ticks = replay(byTime);
  const stages = secondCarrier ? ["Quote", "Proposal", "Verify ID"] : ["Quote", "Verify ID", "Proposal"];

  return (
    <section id="labs" aria-labelledby="lab-title" className={styles.lab}>
      <div>
        <h2 id="lab-title" className="text-3xl font-semibold tracking-tight">Engineering labs</h2>
        <div role="group" aria-label="Choose a demo" className={styles.choices}>
          <button aria-pressed={!insurance} onClick={() => setInsurance(false)}>Market replay</button>
          <button aria-pressed={insurance} onClick={() => setInsurance(true)}>Insurance APIs</button>
        </div>
        <p className={styles.description}>
          {insurance
            ? "At Insure Efficient, I led a team that integrated 200+ APIs across 13+ insurers. The tricky part was keeping a single broker workflow when each carrier asked for verification at a different step."
            : "At Wizzer, I built a tool that replays a recorded trading day locally. I can reproduce a problem and test a fix against the same events. Try this small example with a late quote."}
        </p>
        <Link className={styles.link} href={insurance ? "/insurance#quote-demo" : "/projects#trading"}>
          {insurance ? "Explore the full carrier demo" : "Read the trading case study"} ↗
        </Link>
      </div>

      <div className={styles.panel}>
        <div className={styles.heading}>
          <h3>{insurance ? "When should we verify identity?" : "Which price should we show?"}</h3>
          <span>Simulated data</span>
        </div>
        <ol key={insurance ? "carrier-" + secondCarrier : "time-" + byTime} className={styles.flow}>
          {insurance ? stages.map((step, i) => (
            <li key={step} data-highlight={step === "Verify ID"}>
              <small>Step {i + 1}</small><strong>{step}</strong>
            </li>
          )) : ticks.map((tick) => (
            <li key={tick.time} data-highlight={tick.ignored}>
              <small>{tick.time}</small>
              <strong>₹{tick.price}</strong>
              <small>{tick.ignored ? "Ignored" : "Displayed"}</small>
            </li>
          ))}
        </ol>
        <p aria-live="polite" className={styles.result}>
          {insurance
            ? secondCarrier ? "Carrier B verifies identity after the proposal." : "Carrier A verifies identity before the proposal."
            : <>Last price <b>₹{ticks[ticks.length - 1].displayed}</b>. {byTime
              ? "Checking timestamps keeps the newer quote from 09:15:03."
              : "The late quote overwrites the newer price when we trust arrival order."}</>}
        </p>
        <button className={styles.action} onClick={() => insurance ? setSecondCarrier(!secondCarrier) : setByTime(!byTime)}>
          {insurance ? "Switch to carrier " + (secondCarrier ? "A" : "B") : byTime ? "Replay in arrival order" : "Replay with timestamp check"}
        </button>
      </div>
      <div className={styles.tools}>
        <Link className={styles.link} href="/backtest">Backtest playground ↗</Link>
        <Link className={styles.link} href="/api-docs">Market API ↗</Link>
        <ApiProof />
      </div>
    </section>
  );
}
