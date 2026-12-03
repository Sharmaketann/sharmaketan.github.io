/**
 * reader.ts — the document overlay.
 *
 * Pagination is done by the browser, not by arithmetic: the prose flows into a
 * CSS multi-column box the width of one page, and turning a page is a
 * translate by one column. That means the page count is always right, at any
 * zoom, on any screen, for any length of document — which guessing at
 * characters-per-page never manages.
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
  private pageEl: HTMLSpanElement;
  private prevBtn: HTMLButtonElement;
  private nextBtn: HTMLButtonElement;
  private zoomBtn: HTMLButtonElement;
  private openBtn: HTMLAnchorElement;
  private closeBtn: HTMLButtonElement;

  private page = 0;
  private pageCount = 1;
  private zoom = 1;
  private doc: DocPayload | null = null;
  private lastFocus: HTMLElement | null = null;
  private onCloseRequest: () => void;
  private keyHandler: (e: KeyboardEvent) => void;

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

    this.flow = el("div", "pg-flow");
    this.flow.tabIndex = 0;
    this.sheet.appendChild(this.flow);

    const foot = el("footer", "pg-sheet-foot");
    this.prevBtn = button("Previous page", "‹", () => this.turn(-1));
    this.nextBtn = button("Next page", "›", () => this.turn(1));
    this.pageEl = el("span", "pg-pageno");
    this.zoomBtn = button("Change text size", "Aa", () => this.cycleZoom());
    this.openBtn = document.createElement("a");
    this.openBtn.className = "pg-btn pg-btn-wide";
    this.openBtn.textContent = "Open in full";
    this.closeBtn = button("Close", "Close", () => this.onCloseRequest());
    this.closeBtn.classList.add("pg-btn-wide");

    const nav = el("div", "pg-foot-nav");
    nav.append(this.prevBtn, this.pageEl, this.nextBtn);
    const acts = el("div", "pg-foot-acts");
    acts.append(this.zoomBtn, this.openBtn, this.closeBtn);
    foot.append(nav, acts);
    this.sheet.appendChild(foot);

    // Focus trap. The dialog owns the tab ring while it is open.
    this.keyHandler = (e: KeyboardEvent) => {
      if (this.root.hidden) return;
      if (e.key === "Escape") {
        e.preventDefault();
        this.onCloseRequest();
        return;
      }
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        this.turn(1);
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        this.turn(-1);
        return;
      }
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
    this.pageEl.textContent = "…";
  }

  async load(doc: DocPayload) {
    this.doc = doc;
    this.page = 0;
    this.titleEl.textContent = doc.title;
    this.metaEl.textContent = doc.meta;
    this.openBtn.href = doc.href;
    this.openBtn.textContent = doc.kind === "pdf" ? "Download" : "Open in full";
    if (doc.kind === "pdf") this.openBtn.setAttribute("download", "");
    else this.openBtn.removeAttribute("download");

    this.flow.innerHTML = "";
    this.flow.scrollLeft = 0;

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
    this.measure();
    this.render();
    // Focus the prose, not a button: a reader should open ready to read.
    this.flow.focus({ preventScroll: true });
  }

  /** Column count is whatever the browser actually laid out. */
  private measure() {
    if (this.flow.classList.contains("is-pdf")) {
      this.pageCount = 1;
      return;
    }
    const w = this.flow.clientWidth;
    if (w <= 0) {
      this.pageCount = 1;
      return;
    }
    const gap = parseFloat(getComputedStyle(this.flow).columnGap || "0") || 0;
    this.pageCount = Math.max(1, Math.round(this.flow.scrollWidth / (w + gap)));
    if (this.page >= this.pageCount) this.page = this.pageCount - 1;
  }

  private render() {
    const w = this.flow.clientWidth;
    const gap = parseFloat(getComputedStyle(this.flow).columnGap || "0") || 0;
    this.flow.scrollTo({ left: this.page * (w + gap), behavior: "auto" });
    this.pageEl.textContent = `${this.page + 1} / ${this.pageCount}`;
    this.prevBtn.disabled = this.page === 0;
    this.nextBtn.disabled = this.page >= this.pageCount - 1;
  }

  private turn(dir: number) {
    const next = this.page + dir;
    if (next < 0 || next >= this.pageCount) return;
    this.page = next;
    this.render();
  }

  private cycleZoom() {
    const i = ZOOMS.indexOf(this.zoom);
    this.zoom = ZOOMS[(i + 1) % ZOOMS.length];
    this.applyZoom();
    this.measure();
    this.render();
  }

  private applyZoom() {
    this.flow.style.fontSize = `${this.zoom}rem`;
  }

  /** Re-measure after a viewport change. */
  relayout(r: ReaderRect) {
    if (this.root.hidden) return;
    this.setRect(r);
    this.measure();
    this.render();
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
