/**
 * counter.ts — the documents-passed readout, bottom left.
 *
 * Indian digit grouping, as in the reference: 5,588 → 25,075 → 2,89,681.
 *
 * It counts page instances flown past, which is a real number — the tunnel
 * recycles, so you genuinely do sweep past that many pages. It is deliberately
 * not labelled as a library size, because the library is 27 documents and a
 * counter implying otherwise would be a lie told in monospace.
 */

import { Z_STEP } from "./tunnel";

const FORMAT = new Intl.NumberFormat("en-IN");

/**
 * Page instances passed per world unit of depth, taken from the helix itself.
 * This used to be written out as 1 / 0.18, which quietly became a lie the
 * moment the tunnel's spacing changed.
 */
const PER_UNIT = 1 / Z_STEP;

export class Counter {
  private el: HTMLElement;
  private shown = 0;
  private last = "";
  private digits: HTMLSpanElement[] = [];

  constructor(el: HTMLElement) {
    this.el = el;
    this.render(0);
  }

  update(depth: number, dt: number) {
    const target = Math.floor(depth * PER_UNIT);
    if (target === this.shown) return;
    // Ease towards the target so a fast scroll spins the digits rather than
    // teleporting them, which is what sells it as a tally.
    const step = (target - this.shown) * Math.min(1, dt * 6);
    this.shown += Math.abs(step) < 1 ? Math.sign(target - this.shown) : step;
    this.render(Math.max(0, Math.round(this.shown)));
  }

  private render(n: number) {
    const text = FORMAT.format(n);
    if (text === this.last) return;

    // Rebuild only when the character count changes; otherwise patch in place
    // so there is no per-frame DOM allocation.
    if (text.length !== this.digits.length) {
      this.el.textContent = "";
      this.digits = [];
      for (const ch of text) {
        const s = document.createElement("span");
        s.textContent = ch;
        if (ch === ",") s.className = "pg-sep";
        this.el.appendChild(s);
        this.digits.push(s);
      }
    } else {
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const span = this.digits[i];
        if (span.textContent === ch) continue;
        span.textContent = ch;
        // A brief flicker as a digit turns over.
        span.classList.remove("pg-flick");
        void span.offsetWidth;
        span.classList.add("pg-flick");
      }
    }
    this.last = text;
  }
}
