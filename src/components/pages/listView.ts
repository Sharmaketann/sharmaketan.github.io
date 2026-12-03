/**
 * listView.ts — every document as a searchable, keyboard-navigable list.
 *
 * This is not a consolation prize for browsers that cannot run the tunnel. It
 * is the accessible representation of the same archive, it uses the same
 * reader and the same #doc- URLs, and it is what a screen reader is given by
 * default — the canvas is aria-hidden, because a tunnel of paper has nothing
 * useful to say to someone who cannot see it.
 */

export interface ListEntry {
  id: string;
  title: string;
  meta: string;
  kind: string;
  pages: number;
}

export class ListView {
  readonly root: HTMLDivElement;
  private input: HTMLInputElement;
  private list: HTMLUListElement;
  private empty: HTMLParagraphElement;
  private entries: ListEntry[] = [];
  private onOpen: (id: string) => void;

  constructor(onOpen: (id: string) => void) {
    this.onOpen = onOpen;

    this.root = document.createElement("div");
    this.root.className = "pg-list";
    this.root.hidden = true;

    const head = document.createElement("div");
    head.className = "pg-list-head";

    const label = document.createElement("label");
    label.className = "pg-list-label";
    label.htmlFor = "pg-list-search";
    label.textContent = "Search documents";

    this.input = document.createElement("input");
    this.input.id = "pg-list-search";
    this.input.type = "search";
    this.input.className = "pg-list-search";
    this.input.placeholder = "Search by title…";
    this.input.autocomplete = "off";
    this.input.addEventListener("input", () => this.filter());

    head.append(label, this.input);

    this.list = document.createElement("ul");
    this.list.className = "pg-list-items";

    this.empty = document.createElement("p");
    this.empty.className = "pg-list-empty";
    this.empty.textContent = "Nothing matches that.";
    this.empty.hidden = true;

    this.root.append(head, this.list, this.empty);
  }

  setEntries(entries: ListEntry[]) {
    this.entries = entries;
    this.list.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (const e of entries) {
      const li = document.createElement("li");
      li.dataset.title = e.title.toLowerCase();
      li.dataset.meta = e.meta.toLowerCase();

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pg-list-item";
      btn.addEventListener("click", () => this.onOpen(e.id));

      const t = document.createElement("span");
      t.className = "pg-list-title";
      t.textContent = e.title;

      const m = document.createElement("span");
      m.className = "pg-list-meta";
      m.textContent = `${e.meta} · ${e.pages} ${e.pages === 1 ? "page" : "pages"}`;

      btn.append(t, m);
      li.appendChild(btn);
      frag.appendChild(li);
    }
    this.list.appendChild(frag);
  }

  private filter() {
    const q = this.input.value.trim().toLowerCase();
    let shown = 0;
    for (const li of Array.from(this.list.children) as HTMLLIElement[]) {
      const hit = !q || li.dataset.title!.includes(q) || li.dataset.meta!.includes(q);
      li.hidden = !hit;
      if (hit) shown++;
    }
    this.empty.hidden = shown > 0;
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show() {
    this.root.hidden = false;
    this.input.focus({ preventScroll: true });
  }

  hide() {
    this.root.hidden = true;
  }

  toggle(): boolean {
    if (this.root.hidden) this.show();
    else this.hide();
    return !this.root.hidden;
  }
}
