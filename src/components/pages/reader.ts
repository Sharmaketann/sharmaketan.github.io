/**
 * reader.ts — the document overlay.
 *
 * The prose is one continuous column you scroll, not a stack of fixed pages.
 * It used to be a CSS multi-column box turned one column at a time, which was
 * accurate about where a page break fell and wrong about everything else: a
 * paragraph could sit half on one page and half on the next, the buttons moved
 * text sideways rather than down, and a wheel flick did nothing at all. Reading
 * long prose wants a scroll. The paper is the frame; the text runs through it.
 *
 * The overlay is sized to the exact on-screen rectangle the flown page ends
 * on, so the handover from the 3D thumbnail to real text has nothing to line
 * up afterwards.
 */

export interface DocPayload {
  id: string;
  title: string;
  meta: string;
  kind: "post" | "project" | "pdf";
  href: string;
  file: string;
  pages: number;
  blocks: { t: "h" | "p" | "c"; s: string }[];
}

export interface ReaderRect {
  /** Page rectangle in CSS pixels, centred in the viewport. */
  width: number;
  height: number;
}

const ZOOMS = [0.85, 1, 1.2, 1.45];

export class Reader {
  readonly root: HTMLDivElement;

  private sheet: HTMLDivElement;
  private flow: HTMLDivElement;
  private titleEl: HTMLHeadingElement;
  private metaEl: HTMLParagraphElement;
  private progEl: HTMLDivElement;
  private progFill: HTMLDivElement;
  private readEl: HTMLSpanElement;
  private zoomBtn: HTMLButtonElement;
  private openBtn: HTMLAnchorElement;
  private closeBtn: HTMLButtonElement;

  private zoom = 1;
  private doc: DocPayload | null = null;
  private lastFocus: HTMLElement | null = null;
  private onCloseRequest: () => void;
  private keyHandler: (e: KeyboardEvent) => void;
  private scrollHandler: () => void;
  private progRaf = 0;

  constructor(onCloseRequest: () => void) {
    this.onCloseRequest = onCloseRequest;

    this.root = el("div", "pg-reader");
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.setAttribute("aria-label", "Document reader");
    this.root.hidden = true;

    this.sheet = el("div", "pg-sheet");
    this.root.appendChild(this.sheet);

    const head = el("header", "pg-sheet-head");
    this.metaEl = el("p", "pg-sheet-meta");
    this.titleEl = el("h2", "pg-sheet-title");
    head.append(this.metaEl, this.titleEl);
    this.sheet.appendChild(head);

    // How far through the document you are. A scroll has no page numbers, so
    // this is the only orientation on offer — it sits on the seam between the
    // heading and the prose, where a reader already looks.
    this.progEl = el("div", "pg-prog");
    this.progFill = el("div", "pg-prog-fill");
    this.progEl.appendChild(this.progFill);
    this.sheet.appendChild(this.progEl);

    this.flow = el("div", "pg-flow");
    this.flow.tabIndex = 0;
    this.sheet.appendChild(this.flow);

    const foot = el("footer", "pg-sheet-foot");
    this.readEl = el("span", "pg-read");
    this.zoomBtn = button("Change text size", "Aa", () => this.cycleZoom());
    this.openBtn = document.createElement("a");
    this.openBtn.className = "pg-btn pg-btn-wide";
    this.openBtn.textContent = "Open in full";
    this.closeBtn = button("Close", "Close", () => this.onCloseRequest());
    this.closeBtn.classList.add("pg-btn-wide");

    const nav = el("div", "pg-foot-nav");
    nav.append(this.readEl);
    const acts = el("div", "pg-foot-acts");
    acts.append(this.zoomBtn, this.openBtn, this.closeBtn);
    foot.append(nav, acts);
    this.sheet.appendChild(foot);

    // One rAF per burst of scroll events: the readout is cosmetic and must not
    // put layout reads on the critical path of a flick.
    this.scrollHandler = () => {
      if (this.progRaf) return;
      this.progRaf = requestAnimationFrame(() => {
        this.progRaf = 0;
        this.showProgress();
      });
    };
    this.flow.addEventListener("scroll", this.scrollHandler, { passive: true });

    // Focus trap. The dialog owns the tab ring while it is open.
    this.keyHandler = (e: KeyboardEvent) => {
      if (this.root.hidden) return;
      if (e.key === "Escape") {
        e.preventDefault();
        this.onCloseRequest();
        return;
      }
      // Scrolling keys drive the prose wherever focus happens to be, including
      // on a footer button. Without this they would reach the tunnel behind
      // and fly the camera while someone is reading.
      if (this.scrollKey(e)) return;
      if (e.key !== "Tab") return;
      const focusable = this.focusable();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", this.keyHandler);
  }

  /** Returns true when the key was a scroll and has been handled. */
  private scrollKey(e: KeyboardEvent): boolean {
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    const el = document.activeElement;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return false;
    const page = Math.max(80, this.flow.clientHeight - 60);
    const line = 90;
    let by = 0;
    switch (e.key) {
      case "ArrowDown": by = line; break;
      case "ArrowUp": by = -line; break;
      case "PageDown":
      case " ": by = page; break;
      case "PageUp": by = -page; break;
      case "Home":
        e.preventDefault();
        this.flow.scrollTo({ top: 0 });
        return true;
      case "End":
        e.preventDefault();
        this.flow.scrollTo({ top: this.flow.scrollHeight });
        return true;
      default:
        return false;
    }
    e.preventDefault();
    this.flow.scrollBy({ top: by });
    return true;
  }

  private focusable(): HTMLElement[] {
    return Array.from(
      this.root.querySelectorAll<HTMLElement>("button, a[href], [tabindex]:not([tabindex='-1'])"),
    ).filter((n) => !n.hasAttribute("disabled") && n.offsetParent !== null);
  }

  /** Size the sheet to the rectangle the flown page lands on. */
  setRect(r: ReaderRect) {
    this.sheet.style.width = `${Math.round(r.width)}px`;
    this.sheet.style.height = `${Math.round(r.height)}px`;
  }

  /** Show the frame with a skeleton, before the content has arrived. */
  showSkeleton(title: string, meta: string) {
    this.lastFocus = document.activeElement as HTMLElement | null;
    this.root.hidden = false;
    this.root.classList.add("is-loading");
    this.titleEl.textContent = title;
    this.metaEl.textContent = meta;
    this.flow.innerHTML = "";
    for (let i = 0; i < 9; i++) {
      const bar = el("div", "pg-skel");
      bar.style.width = `${52 + ((i * 37) % 44)}%`;
      this.flow.appendChild(bar);
    }
    this.readEl.textContent = "…";
    this.progFill.style.transform = "scaleX(0)";
  }

  async load(doc: DocPayload) {
    this.doc = doc;
    this.titleEl.textContent = doc.title;
    this.metaEl.textContent = doc.meta;
    this.openBtn.href = doc.href;
    this.openBtn.textContent = doc.kind === "pdf" ? "Download" : "Open in full";
    if (doc.kind === "pdf") this.openBtn.setAttribute("download", "");
    else this.openBtn.removeAttribute("download");

    this.flow.innerHTML = "";
    // "auto" everywhere a position is restored rather than travelled to: the
    // sheet scrolls smoothly for a key press, but a zoom change or a resize
    // must put you back where you were without a visible slide.
    this.flow.scrollTo({ top: 0, behavior: "auto" });

    if (doc.kind === "pdf" && doc.file) {
      // No pdfjs-dist in the bundle: the corpus holds no PDFs today, and the
      // browser's own viewer renders one perfectly well. If a PDF-heavy corpus
      // arrives, this is the branch to swap for a pdf.js canvas.
      const frame = document.createElement("iframe");
      frame.className = "pg-pdf";
      frame.src = doc.file;
      frame.title = doc.title;
      this.flow.appendChild(frame);
      this.flow.classList.add("is-pdf");
    } else {
      this.flow.classList.remove("is-pdf");
      const frag = document.createDocumentFragment();
      for (const b of doc.blocks) {
        const node = el(b.t === "h" ? "h3" : b.t === "c" ? "pre" : "p", `pg-b-${b.t}`);
        node.textContent = b.s;
        frag.appendChild(node);
      }
      this.flow.appendChild(frag);
    }

    this.root.classList.remove("is-loading");
    this.applyZoom();
    this.showProgress();
    // Focus the prose, not a button: a reader should open ready to read, and
    // the scroll keys should land on the text without a click first.
    this.flow.focus({ preventScroll: true });
  }

  /** The readout and the bar, from whatever the browser actually laid out. */
  private showProgress() {
    if (this.flow.classList.contains("is-pdf")) {
      this.progEl.hidden = true;
      this.readEl.textContent = "";
      return;
    }
    this.progEl.hidden = false;
    const span = this.flow.scrollHeight - this.flow.clientHeight;
    const frac = span > 4 ? Math.min(1, Math.max(0, this.flow.scrollTop / span)) : 1;
    this.progFill.style.transform = `scaleX(${frac.toFixed(4)})`;
    this.readEl.textContent = span > 4 ? `${Math.round(frac * 100)}% read` : "whole page";
  }

  private cycleZoom() {
    // Hold your place in the text across a size change, rather than snapping
    // back to the top of a document you were halfway through.
    const span = this.flow.scrollHeight - this.flow.clientHeight;
    const frac = span > 4 ? this.flow.scrollTop / span : 0;
    const i = ZOOMS.indexOf(this.zoom);
    this.zoom = ZOOMS[(i + 1) % ZOOMS.length];
    this.applyZoom();
    const next = this.flow.scrollHeight - this.flow.clientHeight;
    this.flow.scrollTo({ top: Math.round(frac * Math.max(0, next)), behavior: "auto" });
    this.showProgress();
  }

  private applyZoom() {
    this.flow.style.fontSize = `${this.zoom}rem`;
  }

  /** Re-measure after a viewport change. */
  relayout(r: ReaderRect) {
    if (this.root.hidden) return;
    const span = this.flow.scrollHeight - this.flow.clientHeight;
    const frac = span > 4 ? this.flow.scrollTop / span : 0;
    this.setRect(r);
    const next = this.flow.scrollHeight - this.flow.clientHeight;
    this.flow.scrollTo({ top: Math.round(frac * Math.max(0, next)), behavior: "auto" });
    this.showProgress();
  }

  hide() {
    this.root.hidden = true;
    this.flow.innerHTML = "";
    this.doc = null;
    // Only give focus back if the element that had it is still visible. A
    // list item whose list has since closed would silently drop focus to
    // <body>, which strands a keyboard user at the top of the document.
    const back = this.lastFocus;
    this.lastFocus = null;
    if (back && back.isConnected && back.offsetParent !== null) {
      back.focus({ preventScroll: true });
    } else {
      this.fallbackFocus?.focus({ preventScroll: true });
    }
  }

  /** Where focus goes when the opener is gone. */
  fallbackFocus: HTMLElement | null = null;

  get opacity(): string {
    return this.root.style.opacity;
  }
  set opacity(v: string) {
    this.root.style.opacity = v;
  }

  destroy() {
    document.removeEventListener("keydown", this.keyHandler);
    this.flow.removeEventListener("scroll", this.scrollHandler);
    if (this.progRaf) cancelAnimationFrame(this.progRaf);
    this.root.remove();
  }
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  n.className = className;
  return n;
}

function button(label: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pg-btn";
  b.textContent = text;
  b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
}
