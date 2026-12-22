/**
 * build-assets.ts — the /pages asset pipeline.
 *
 * Renders every document in the corpus to a 256x330 page thumbnail, packs the
 * thumbnails into <=4096x4096 WebP atlases, and writes public/docs.json.
 *
 * The corpus here is this site's own writing: the MDX posts in src/content and
 * the work entries in src/data/projects.ts. There is a PDF branch too (any file
 * dropped into docs-src/), so adding real documents later is a copy and a rerun
 * rather than a rewrite.
 *
 * Re-runnable: each document is hashed from the exact bytes that feed its
 * thumbnail. Nothing is re-rendered unless that hash moves. Delete
 * public/atlas/manifest.json to force a full rebuild.
 *
 *   pnpm build:assets          # incremental
 *   pnpm build:assets --force  # ignore the manifest
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

// ---------------------------------------------------------------------------
// Geometry. 15 x 12 cells of 256x330 is 3840x3960 — just inside the 4096 limit
// that every WebGL implementation we care about guarantees for a texture.
// ---------------------------------------------------------------------------
const CELL_W = 256;
const CELL_H = 330;
const COLS = 15;
const ROWS = 12;
/** The most cells one sheet will ever hold; the sheet itself is cropped to
 *  however many of them the corpus actually fills. */
const PER_ATLAS = COLS * ROWS;

const ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(ROOT, "src", "content");
const PDF_SRC_DIR = path.join(ROOT, "docs-src");
const OUT_ATLAS_DIR = path.join(ROOT, "public", "atlas");
const OUT_PDF_DIR = path.join(ROOT, "public", "pdf");
const OUT_DOCS = path.join(ROOT, "public", "docs.json");
const OUT_DOC_DIR = path.join(ROOT, "public", "doc");
const MANIFEST = path.join(OUT_ATLAS_DIR, "manifest.json");

// Paper-and-brass. Mirrors the tokens the tunnel shader uses so the thumbnails
// and the scene cannot drift apart.
const PAPER = "#e8e4dc";
const PAPER_EDGE = "#d8d2c6";
const INK = "#2a2824";
const INK_SOFT = "#6d675d";
const RULE = "#9c958a";
const RED = "#b4231f";

type Kind = "post" | "project" | "pdf";

interface Block {
  /** h = heading, p = paragraph, c = code or pre-formatted. */
  t: "h" | "p" | "c";
  s: string;
}

interface SourceDoc {
  id: string;
  title: string;
  meta: string;
  body: string;
  /** Readable content for the overlay reader, kept out of docs.json. */
  blocks: Block[];
  kind: Kind;
  href: string;
  file: string;
  pages: number;
}

interface PackedDoc extends SourceDoc {
  atlas: number;
  u: number;
  v: number;
  w: number;
  h: number;
}

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

/** Minimal frontmatter reader. The posts only use scalar keys, so a YAML
 *  dependency would be three hundred kilobytes to parse six lines. */
function parseFrontmatter(raw: string): { data: Record<string, string>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) return { data: {}, body: raw };
  const data: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^(\w[\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    data[kv[1]] = kv[2].trim().replace(/^["'](.*)["']$/, "$1");
  }
  return { data, body: m[2] };
}

/** Strip MDX down to prose, so the generated rule lines follow the real
 *  rhythm of the writing rather than a random number generator. */
function mdxToProse(body: string): string {
  return body
    .replace(/<style>[\s\S]*?<\/style>/g, "")
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`]*`/g, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^[#>\-*|]+\s*/gm, "")
    .replace(/[*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Structure for the reader. The flat prose above is right for deciding how
 * long a rule should be on a 256px thumbnail; it is wrong for something a
 * person actually reads, which needs its paragraphs and headings back.
 */
function mdxToBlocks(body: string): Block[] {
  // Fenced code comes out first, so nothing inside a fence is ever mistaken
  // for markup and no backtick in a snippet reaches the markdown passes.
  const fences: string[] = [];
  let src = body.replace(/```[\s\S]*?```/g, (m) => {
    fences.push(m.replace(/^```[^\n]*\n?/, "").replace(/```\s*$/, "").trimEnd());
    return `\n\n\u0000FENCE${fences.length - 1}\u0000\n\n`;
  });

  src = src
    .replace(/<style>[\s\S]*?<\/style>/g, "")
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<figure[\s\S]*?<\/figure>/g, "")
    .replace(/^[ \t]*(?:import|export)\s[^\n]*$/gm, "");

  const out: Block[] = [];
  for (const raw of src.split(/\n{2,}/)) {
    const chunk = raw.trim();
    if (!chunk) continue;

    const fence = /^\u0000FENCE(\d+)\u0000$/.exec(chunk);
    if (fence) {
      const code = fences[Number(fence[1])];
      if (code) out.push({ t: "c", s: code });
      continue;
    }

    // A heading ends a paragraph even without a blank line after it, which is
    // how most of these posts are actually written.
    let buf: string[] = [];
    const flush = () => {
      const text = toProseText(buf.join("\n"));
      buf = [];
      if (text && !/^-{3,}$/.test(text)) out.push({ t: "p", s: text });
    };
    for (const line of chunk.split("\n")) {
      const head = /^#{1,6}\s+(.*)$/.exec(line.trim());
      if (head) {
        flush();
        const h = toProseText(head[1]);
        if (h) out.push({ t: "h", s: h });
      } else {
        buf.push(line);
      }
    }
    flush();
  }
  return out;
}

/**
 * Markdown and JSX down to the words someone actually wants to read.
 *
 * Order matters. Links are unwrapped before tags are stripped, because a
 * tag pattern that is allowed to run past a "<" will happily swallow a
 * sentence and leave the bare URL behind — which is exactly what the reader
 * used to show.
 */
function toProseText(s: string): string {
  return (
    s
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      // A tag may span newlines but never another "<".
      .replace(/<\/?[A-Za-z][^<>]*>/g, " ")
      .replace(/<\/?[A-Za-z][^<>]*$/g, " ")
      // Expression containers orphaned by a stripped element.
      .replace(/\{[^{}]*\}/g, " ")
      .replace(/^[ \t]*[>\-*+]\s+/gm, "")
      .replace(/^[ \t]*\d+\.\s+/gm, "")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, "$1")
      .replace(/\s*\n\s*/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim()
  );
}

async function readPosts(): Promise<SourceDoc[]> {
  const files = (await readdir(CONTENT_DIR)).filter((f) => f.endsWith(".mdx")).sort();
  const docs: SourceDoc[] = [];
  for (const f of files) {
    const raw = await readFile(path.join(CONTENT_DIR, f), "utf8");
    const { data, body } = parseFrontmatter(raw);
    if (data.draft === "true") continue;
    const slug = f.replace(/\.mdx$/, "");
    const prose = mdxToProse(body);
    docs.push({
      id: `post-${slug}`,
      title: data.title || slug,
      meta: data.publishedAt ? formatDate(data.publishedAt) : "Note",
      body: prose,
      blocks: mdxToBlocks(body),
      kind: "post",
      href: `/blog/${slug}`,
      file: "",
      // "Pages" is the reader's page count. A post paginates at roughly
      // 2,600 characters a screen, which is what the reader actually uses.
      pages: Math.max(1, Math.ceil(prose.length / 2600)),
    });
  }
  return docs;
}

async function readProjects(): Promise<SourceDoc[]> {
  // tsx lets the script import the real module, so the data cannot fall out
  // of step with the site the way a parallel copy would.
  const mod = await import(pathToFileURL(path.join(ROOT, "src", "data", "projects.ts")).href);
  const work = (mod.WORK ?? []) as ReadonlyArray<{
    id: string;
    title: string;
    org: string;
    summary: string;
    points: readonly string[];
    stack: readonly string[];
    href?: string;
  }>;
  const apps = (mod.WEB_APPS ?? []) as ReadonlyArray<{
    title: string;
    tags: readonly string[];
    description: string;
    external?: string;
  }>;

  const fromWork = work.map((w) => {
    const prose = [w.summary, ...w.points, w.stack.join(" · ")].join(" ");
    return {
      id: `project-${slugify(w.title)}`,
      title: w.title,
      meta: w.org,
      body: prose,
      blocks: [
        { t: "p" as const, s: w.summary },
        ...w.points.map((pt) => ({ t: "p" as const, s: pt })),
        { t: "h" as const, s: "Stack" },
        { t: "p" as const, s: w.stack.join(" · ") },
      ],
      kind: "project" as const,
      href: `/projects#${w.id}`,
      file: "",
      pages: Math.max(1, Math.ceil(prose.length / 2600)),
    };
  });

  // WEB_APPS carries the older side projects. The degree sign in those titles
  // is a typographic flourish on the projects page and only noise at 256px.
  const fromApps = apps.map((a) => {
    const title = a.title.replace(/°$/, "");
    const prose = [a.description, a.tags.join(" · ")].join(" ");
    return {
      id: `project-${slugify(title)}`,
      title,
      meta: "Side project",
      body: prose,
      blocks: [
        { t: "p" as const, s: a.description },
        { t: "h" as const, s: "Built with" },
        { t: "p" as const, s: a.tags.join(" · ") },
      ],
      kind: "project" as const,
      href: `/projects#${slugify(title)}`,
      file: "",
      pages: Math.max(1, Math.ceil(prose.length / 2600)),
    };
  });

  return [...fromWork, ...fromApps];
}

/** Anything dropped into docs-src/. Page one is rasterised through pdfjs-dist;
 *  the file itself is copied to public/pdf/ for the reader. */
async function readPdfs(): Promise<SourceDoc[]> {
  if (!existsSync(PDF_SRC_DIR)) return [];
  const files = (await readdir(PDF_SRC_DIR)).filter((f) => f.toLowerCase().endsWith(".pdf")).sort();
  if (!files.length) return [];
  await mkdir(OUT_PDF_DIR, { recursive: true });
  const docs: SourceDoc[] = [];
  for (const f of files) {
    const buf = await readFile(path.join(PDF_SRC_DIR, f));
    await writeFile(path.join(OUT_PDF_DIR, f), buf);
    let pages = 1;
    let text = "";
    try {
      // Resolved at run time, not compile time: pdfjs-dist is only needed if
      // somebody actually drops PDFs into docs-src/, so it stays out of
      // package.json until then. `pnpm add -D pdfjs-dist` enables this branch.
      const spec = "pdfjs-dist/legacy/build/pdf.mjs";
      const pdfjs: any = await import(/* webpackIgnore: true */ spec);
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
      pages = doc.numPages;
      const page = await doc.getPage(1);
      const content = await page.getTextContent();
      text = content.items.map((it: any) => it.str).join(" ");
      await doc.destroy();
    } catch {
      // Without pdfjs-dist the page still gets a thumbnail and still opens in
      // the reader; only the body rules are drawn from the filename rather
      // than from the document's own first page.
      console.warn(`  ${f}: pdfjs-dist not installed, using filename only`);
      text = f.replace(/[-_]/g, " ");
    }
    docs.push({
      id: `pdf-${slugify(f.replace(/\.pdf$/i, ""))}`,
      title: f.replace(/\.pdf$/i, "").replace(/[-_]/g, " "),
      meta: "PDF",
      body: text.replace(/\s+/g, " ").trim(),
      blocks: [],
      kind: "pdf",
      href: `/pdf/${f}`,
      file: `/pdf/${f}`,
      pages,
    });
  }
  return docs;
}

// ---------------------------------------------------------------------------
// Thumbnail
// ---------------------------------------------------------------------------

/** Deterministic PRNG, seeded from the document id, so a page looks the same
 *  on every machine and every rebuild. */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}

function esc(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

function wrap(text: string, max: number, lines: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max) {
      out.push(cur.trim());
      cur = w;
      if (out.length === lines) break;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (out.length < lines && cur) out.push(cur.trim());
  return out.slice(0, lines);
}

/**
 * A page as the reference describes it: off-white stock, a readable title,
 * dark grey rule lines standing in for body text, and a few red pen marks.
 *
 * The rule lengths come from the real sentence lengths of the real document,
 * so a dense post and a short project entry do not look alike. At the size
 * these are seen in the tunnel, body text would be illegible mush; rules read
 * as text and cost a fraction of the pixels.
 */
function pageSvg(doc: SourceDoc): string {
  const r = rng(doc.id);
  const titleLines = wrap(doc.title, 26, 3);
  const sentences = doc.body.split(/(?<=[.!?])\s+/).filter((s) => s.length > 12);

  const PAD = 22;
  const INNER = CELL_W - PAD * 2;
  let y = PAD + 16;

  const parts: string[] = [];
  parts.push(`<rect width="${CELL_W}" height="${CELL_H}" fill="${PAPER}"/>`);
  parts.push(
    `<rect x="0.5" y="0.5" width="${CELL_W - 1}" height="${CELL_H - 1}" fill="none" stroke="${PAPER_EDGE}" stroke-width="1"/>`,
  );
  // Header rule
  parts.push(
    `<text x="${PAD}" y="${y}" font-family="Georgia,serif" font-size="8.5" letter-spacing="1.4" fill="${INK_SOFT}">${esc(
      doc.meta.toUpperCase().slice(0, 30),
    )}</text>`,
  );
  y += 10;
  parts.push(`<line x1="${PAD}" y1="${y}" x2="${CELL_W - PAD}" y2="${y}" stroke="${RULE}" stroke-width="0.7"/>`);
  y += 22;

  for (const line of titleLines) {
    parts.push(
      `<text x="${PAD}" y="${y}" font-family="Georgia,serif" font-size="14" fill="${INK}">${esc(line)}</text>`,
    );
    y += 17;
  }
  y += 10;

  // Body: one rule per sentence, length proportional to the sentence.
  let si = 0;
  const bottom = CELL_H - 34;
  while (y < bottom) {
    const s = sentences[si % Math.max(1, sentences.length)] ?? "";
    si++;
    const frac = s ? Math.min(1, 0.42 + (s.length % 70) / 100) : 0.5 + r() * 0.45;
    const w = Math.round(INNER * frac);
    parts.push(
      `<line x1="${PAD}" y1="${y}" x2="${PAD + w}" y2="${y}" stroke="${RULE}" stroke-width="1.6" opacity="${(
        0.5 +
        r() * 0.3
      ).toFixed(2)}"/>`,
    );
    // paragraph breaks
    y += r() > 0.88 ? 17 : 9.5;
  }

  // Red pen. One to three marks, never on the title.
  const marks = 1 + Math.floor(r() * 3);
  for (let i = 0; i < marks; i++) {
    const my = 110 + r() * (CELL_H - 170);
    const kind = Math.floor(r() * 3);
    if (kind === 0) {
      const w = 30 + r() * 70;
      const x = PAD + r() * (INNER - w);
      parts.push(
        `<path d="M${x.toFixed(1)} ${my.toFixed(1)} q${(w / 2).toFixed(1)} ${(r() * 4 - 2).toFixed(
          1,
        )} ${w.toFixed(1)} 0" fill="none" stroke="${RED}" stroke-width="1.3" opacity="0.8"/>`,
      );
    } else if (kind === 1) {
      parts.push(
        `<path d="M${(CELL_W - PAD + 4).toFixed(1)} ${my.toFixed(1)} l-7 4 l7 4" fill="none" stroke="${RED}" stroke-width="1.2" opacity="0.75"/>`,
      );
    } else {
      const w = 26 + r() * 40;
      const x = PAD + r() * (INNER - w);
      parts.push(
        `<ellipse cx="${(x + w / 2).toFixed(1)}" cy="${my.toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="6.5" fill="none" stroke="${RED}" stroke-width="1.1" opacity="0.7"/>`,
      );
    }
  }

  // Footer
  parts.push(
    `<line x1="${PAD}" y1="${CELL_H - 26}" x2="${CELL_W - PAD}" y2="${CELL_H - 26}" stroke="${RULE}" stroke-width="0.7"/>`,
  );
  parts.push(
    `<text x="${CELL_W - PAD}" y="${CELL_H - 13}" text-anchor="end" font-family="Georgia,serif" font-size="8.5" fill="${INK_SOFT}">${
      doc.pages > 1 ? `1 / ${doc.pages}` : "1"
    }</text>`,
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_W}" height="${CELL_H}" viewBox="0 0 ${CELL_W} ${CELL_H}">${parts.join(
    "",
  )}</svg>`;
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function hashDoc(d: SourceDoc): string {
  return createHash("sha1")
    .update([d.id, d.title, d.meta, d.pages, d.href, d.body].join("\u0000"))
    .digest("hex")
    .slice(0, 16);
}

async function main() {
  const force = process.argv.includes("--force");
  await mkdir(OUT_ATLAS_DIR, { recursive: true });

  const docs = [...(await readPosts()), ...(await readProjects()), ...(await readPdfs())];
  if (!docs.length) {
    console.error("No documents found. Nothing to build.");
    process.exit(1);
  }

  const fingerprint = createHash("sha1")
    .update(docs.map(hashDoc).join("|"))
    .digest("hex")
    .slice(0, 16);

  let previous: { fingerprint?: string } = {};
  if (!force && existsSync(MANIFEST)) {
    try {
      previous = JSON.parse(await readFile(MANIFEST, "utf8"));
    } catch {
      /* a corrupt manifest just means a full rebuild */
    }
  }
  if (previous.fingerprint === fingerprint && existsSync(OUT_DOCS)) {
    console.log(`Up to date — ${docs.length} documents, nothing changed. (--force to rebuild)`);
    return;
  }

  const atlasCount = Math.ceil(docs.length / PER_ATLAS);
  const packed: PackedDoc[] = [];
  let bytes = 0;

  for (let a = 0; a < atlasCount; a++) {
    const slice = docs.slice(a * PER_ATLAS, (a + 1) * PER_ATLAS);

    // Only as much sheet as this many documents need. The grid used to be the
    // full 15x12 whatever the corpus size, so 27 documents shipped a
    // 3840x3960 sheet that was four fifths black — fifteen megapixels for the
    // browser to decode, mipmap and hold in video memory in order to show two
    // and a half. Roughly square keeps the longest edge well inside the
    // 4096-pixel texture limit that older mobile GPUs have.
    let cols = Math.min(COLS, Math.max(1, Math.ceil(Math.sqrt(slice.length))));
    if (Math.ceil(slice.length / cols) > ROWS) cols = COLS;
    const rows = Math.ceil(slice.length / cols);
    const sheetW = cols * CELL_W;
    const sheetH = rows * CELL_H;

    const composites = await Promise.all(
      slice.map(async (doc, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const buf = await sharp(Buffer.from(pageSvg(doc))).png().toBuffer();
        packed.push({
          ...doc,
          atlas: a,
          u: (col * CELL_W) / sheetW,
          // WebGL samples from the bottom-left; the atlas is laid out from the
          // top. Flip here, once, rather than in the shader on every fragment.
          v: 1 - ((row + 1) * CELL_H) / sheetH,
          w: CELL_W / sheetW,
          h: CELL_H / sheetH,
        });
        return { input: buf, left: col * CELL_W, top: row * CELL_H };
      }),
    );

    const out = path.join(OUT_ATLAS_DIR, `atlas-${a}.webp`);
    const info = await sharp({
      create: { width: sheetW, height: sheetH, channels: 3, background: "#000000" },
    })
      .composite(composites)
      .webp({ quality: 70 })
      .toFile(out);
    bytes += info.size;
    console.log(
      `atlas-${a}.webp  ${slice.length} pages  ${sheetW}x${sheetH}  ${(info.size / 1024).toFixed(0)} KB`,
    );
  }

  // docs.json is fetched before the first frame, so it carries only what the
  // tunnel needs to place and texture a page. The prose lives in one file per
  // document, fetched when that document is actually opened.
  const index = packed.map(({ blocks, body, ...rest }) => rest);
  await writeFile(OUT_DOCS, JSON.stringify(index, null, 0));

  await mkdir(OUT_DOC_DIR, { recursive: true });
  for (const d of packed) {
    await writeFile(
      path.join(OUT_DOC_DIR, `${d.id}.json`),
      JSON.stringify({
        id: d.id,
        title: d.title,
        meta: d.meta,
        kind: d.kind,
        href: d.href,
        file: d.file,
        pages: d.pages,
        blocks: d.blocks,
      }),
    );
  }
  await writeFile(
    MANIFEST,
    JSON.stringify({ fingerprint, built: new Date().toISOString(), docs: docs.length, atlases: atlasCount }, null, 2),
  );

  const byKind = packed.reduce<Record<string, number>>((acc, d) => {
    acc[d.kind] = (acc[d.kind] ?? 0) + 1;
    return acc;
  }, {});
  console.log(
    `\n${packed.length} documents (${Object.entries(byKind)
      .map(([k, n]) => `${n} ${k}`)
      .join(", ")}) in ${atlasCount} atlas${atlasCount === 1 ? "" : "es"}, ${(bytes / 1024).toFixed(0)} KB total.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
