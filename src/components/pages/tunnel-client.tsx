"use client";

/**
 * tunnel-client.tsx — the mount point for /pages.
 *
 * React owns a div and nothing else. The scene, the scroll, the reader and the
 * list are plain TypeScript below this file, so no part of the frame loop goes
 * through reconciliation.
 *
 * Layering, which matters more than it looks:
 *
 *   .pg-scroll   the only element with pointer events. Wheel, touch, hover and
 *                click all land here, which is also what Lenis is bound to.
 *   canvas       pointer-events: none. The renderer appends it last, so
 *                without that it would sit on top and swallow every wheel
 *                event — which is exactly the bug that made scrolling move
 *                the page instead of the camera.
 */

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { AfterimagePass } from "three/examples/jsm/postprocessing/AfterimagePass.js";
import { Tunnel, type DocRecord } from "./tunnel";
import { ScrollDepth } from "./scroll";
import { Counter } from "./counter";
import { Reader, type DocPayload } from "./reader";
import { ListView } from "./listView";
import { buildOpenTimeline, buildCrossfade, computeReadPose, OPEN_MS, type SavedCamera } from "./transition";

const TRACK = 24000;
/** Kept in step with the preload link in src/app/pages/page.tsx. */
const ATLAS_0 = "/atlas/atlas-0.webp";

type Status = "loading" | "ready" | "nowebgl" | "error";

export default function TunnelClient() {
  const hostRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const tickRef = useRef<HTMLDivElement>(null);
  const uiRef = useRef<HTMLDivElement>(null);
  const listBtnRef = useRef<HTMLButtonElement>(null);

  const [status, setStatus] = useState<Status>("loading");
  const [docCount, setDocCount] = useState(0);
  const [listOpen, setListOpen] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    const scrollEl = scrollRef.current;
    const contentEl = contentRef.current;
    const counterEl = counterRef.current;
    const tickEl = tickRef.current;
    const uiEl = uiRef.current;
    if (!host || !scrollEl || !contentEl || !counterEl || !tickEl || !uiEl) return;

    // Narrowed copies: `cleanup` below is a hoisted declaration, so TypeScript
    // will not carry the null guard above into it.
    const scrollNode: HTMLDivElement = scrollEl;

    // The tunnel is the whole window while it is on screen.
    document.documentElement.classList.add("pg-lock");
    document.body.classList.add("pg-lock");

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer:coarse)").matches || window.innerWidth < 768;
    const COUNT = coarse ? 350 : 1600;

    // ---- reader and list exist whether or not WebGL does --------------------
    const reader = new Reader(() => requestClose());
    uiEl.appendChild(reader.root);

    const list = new ListView((id) => openById(id, true));
    uiEl.appendChild(list.root);
    reader.fallbackFocus = listBtnRef.current;

    let docs: DocRecord[] = [];
    let renderer: THREE.WebGLRenderer | null = null;
    let composer: EffectComposer | null = null;
    let tunnel: Tunnel | null = null;
    let scroll: ScrollDepth | null = null;
    let counter: Counter | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.PerspectiveCamera | null = null;
    let raf = 0;
    let disposed = false;
    let lastTime = performance.now();

    // ---- open/close state ---------------------------------------------------
    let openInstance = -1;
    let saved: SavedCamera | null = null;
    let timeline: gsap.core.Timeline | null = null;
    /** True while an opening flight is running. Blocks a second open, never a close. */
    let busy = false;
    /** True while a close is running, so a second Escape is a no-op, not a second history.back(). */
    let closing = false;
    let pushedHistory = false;
    let hovered = -1;
    /** True when the reader was opened from the list, so closing restores it. */
    let cameFromList = false;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();

    // ---- fallbacks ----------------------------------------------------------
    const failToList = (s: Status) => {
      setStatus(s);
      list.show();
      setListOpen(true);
    };

    try {
      renderer = new THREE.WebGLRenderer({ antialias: !coarse, powerPreference: "high-performance" });
      if (!renderer.getContext()) throw new Error("no context");
    } catch {
      renderer = null;
    }

    if (!renderer) {
      bootDocsOnly();
      return cleanup;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.setClearColor(0x000000, 1);
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.insertBefore(renderer.domElement, host.firstChild);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.09);
    camera = new THREE.PerspectiveCamera(62, host.clientWidth / host.clientHeight, 0.1, 100);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      failToList("nowebgl");
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    const onResize = () => {
      if (disposed || !renderer || !camera) return;
      const w = host.clientWidth;
      const h = host.clientHeight;
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (openInstance >= 0) {
        const pose = computeReadPose(camera, 1 / 1.289);
        reader.relayout({ width: pose.rectW, height: pose.rectH });
      }
    };
    window.addEventListener("resize", onResize);

    // ---- document fetching --------------------------------------------------
    const payloads = new Map<string, DocPayload>();
    async function fetchDoc(id: string): Promise<DocPayload> {
      const hit = payloads.get(id);
      if (hit) return hit;
      const res = await fetch(`/doc/${id}.json`, { cache: "force-cache" });
      if (!res.ok) throw new Error(`doc ${id}: ${res.status}`);
      const p = (await res.json()) as DocPayload;
      payloads.set(id, p);
      return p;
    }

    /** When WebGL is unavailable we still want the archive to work. */
    async function bootDocsOnly() {
      try {
        const res = await fetch("/docs.json", { cache: "force-cache" });
        docs = (await res.json()) as DocRecord[];
        setDocCount(docs.length);
        list.setEntries(docs.map((d) => ({ ...d })));
        failToList("nowebgl");
      } catch {
        setStatus("error");
      }
    }

    // ---- opening ------------------------------------------------------------
    async function openInstanceNow(instance: number, push: boolean) {
      if (busy || !tunnel || !camera || openInstance >= 0) return;
      busy = true;

      const doc = tunnel.docFor(instance);
      saved = { depth: scroll!.depth, z: camera.position.z, roll: camera.rotation.z };
      scroll!.freeze();
      tunnel.detach(instance);
      openInstance = instance;

      if (hovered >= 0) {
        tunnel.restore(hovered);
        hovered = -1;
      }

      const built = reduced
        ? { timeline: buildCrossfade(tunnel, reader.root, done, undone), pose: computeReadPose(camera, 1 / 1.289) }
        : buildOpenTimeline(tunnel, instance, camera, reader.root, done, undone);
      timeline = built.timeline;

      reader.setRect({ width: built.pose.rectW, height: built.pose.rectH });
      reader.showSkeleton(doc.title, doc.meta);
      reader.opacity = "0";

      if (push) {
        history.pushState({ doc: doc.id }, "", `#doc-${doc.id}`);
        pushedHistory = true;
      }

      timeline.play();

      try {
        const payload = await fetchDoc(doc.id);
        if (openInstance === instance) await reader.load(payload);
      } catch (err) {
        console.error("[/pages]", err);
      }

      function done() {
        busy = false;
      }
      function undone() {
        // Reverse finished: put everything back exactly as it was.
        if (!tunnel || !scroll) return;
        tunnel.restore(instance);
        tunnel.setInstanceDim(instance, 1);
        tunnel.setGlobalDim(1);
        tunnel.setSpread(0);
        tunnel.reattach();
        // Put the list back before the reader hands focus over, so the item
        // that opened the document is on screen to receive it.
        if (cameFromList) {
          list.show();
          setListOpen(true);
          cameFromList = false;
        }
        reader.hide();
        reader.opacity = "0";
        scroll.setDepth(saved!.depth);
        scroll.unfreeze();
        openInstance = -1;
        timeline?.kill();
        timeline = null;
        closing = false;
        busy = false;
      }
    }

    function openById(id: string, push: boolean) {
      if (!tunnel || !camera) return;
      if (busy || openInstance >= 0) return;
      const di = tunnel.indexOfDoc(id);
      if (di < 0) return;
      let instance = -1;
      for (let i = 0; i < tunnel.count; i++) {
        if (tunnel.docOf[i] === di) {
          const gap = camera.position.z - tunnel.basePos[i * 3 + 2];
          if (gap > 3 && gap < 14) {
            instance = i;
            break;
          }
        }
      }
      if (instance < 0) instance = tunnel.adoptDocNear(di, camera.position.z);
      if (instance < 0) return;
      // Only now that the open is certain is it safe to put the list away.
      cameFromList = list.visible;
      if (cameFromList) {
        list.hide();
        setListOpen(false);
      }
      void openInstanceNow(instance, push);
    }

    function requestClose() {
      if (openInstance < 0 || closing) return;
      // One close path. If we pushed an entry, let the Back button drive it so
      // the URL and the animation can never disagree; otherwise close directly.
      if (pushedHistory) {
        pushedHistory = false;
        history.back();
      } else {
        history.replaceState({}, "", location.pathname);
        closeNow();
      }
    }

    function closeNow() {
      if (!timeline || openInstance < 0 || closing) return;
      closing = true;
      busy = true;
      reader.opacity = "0";
      timeline.reverse();
    }

    const onPopState = () => {
      if (openInstance >= 0) {
        pushedHistory = false;
        closeNow();
        return;
      }
      const m = /^#doc-(.+)$/.exec(location.hash);
      if (m) openById(m[1], false);
    };
    window.addEventListener("popstate", onPopState);

    // ---- pointer ------------------------------------------------------------
    const setPointer = (e: PointerEvent | MouseEvent) => {
      const r = scrollEl.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    };

    const pick = (): number => {
      if (!tunnel || !camera) return -1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(tunnel.meshes, false);
      for (const h of hits) {
        if (h.instanceId === undefined) continue;
        const inst = tunnel.instanceFromHit(h.object, h.instanceId);
        if (inst >= 0) return inst;
      }
      return -1;
    };

    const onMove = (e: PointerEvent) => {
      if (coarse || busy || openInstance >= 0 || !tunnel) return;
      setPointer(e);
      const inst = pick();
      if (inst === hovered) return;
      if (hovered >= 0) tunnel.restore(hovered);
      hovered = inst;
      if (hovered >= 0) {
        tunnel.readBase(hovered, tmpPos, tmpQuat);
        tmpPos.z += 0.12;
        tunnel.setTransform(hovered, tmpPos, tmpQuat, 1.07);
      }
      scrollEl.style.cursor = hovered >= 0 ? "pointer" : "";
    };

    let downAt = 0;
    let downX = 0;
    let downY = 0;
    const onDown = (e: PointerEvent) => {
      downAt = performance.now();
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (busy || openInstance >= 0 || list.visible) return;
      // A drag or a fling is scrolling, not a click.
      if (performance.now() - downAt > 500) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) return;
      setPointer(e);
      const inst = pick();
      if (inst >= 0) void openInstanceNow(inst, true);
    };

    scrollEl.addEventListener("pointermove", onMove, { passive: true });
    scrollEl.addEventListener("pointerdown", onDown, { passive: true });
    scrollEl.addEventListener("pointerup", onUp, { passive: true });

    // ---- boot ---------------------------------------------------------------
    (async () => {
      try {
        // Both requests go out together. The sheet's URL does not depend on
        // the index — atlases are numbered from zero — so waiting for docs.json
        // to come back before asking for the texture spent a whole round trip
        // on nothing. /pages also preloads both in its HTML, so on a second
        // visit this usually resolves out of the cache.
        const loader = new THREE.TextureLoader();
        const texP = new Promise<THREE.Texture>((resolve, reject) =>
          loader.load(ATLAS_0, resolve, undefined, reject),
        );
        // Mark it handled: if docs.json rejects first, nobody ever awaits this.
        void texP.catch(() => {});

        const res = await fetch("/docs.json", { cache: "force-cache" });
        if (!res.ok) throw new Error(`docs.json ${res.status}`);
        docs = (await res.json()) as DocRecord[];
        if (!docs.length) throw new Error("docs.json is empty");
        if (disposed) return;
        setDocCount(docs.length);
        list.setEntries(docs.map((d) => ({ ...d })));

        const first = await texP;
        if (disposed) {
          first.dispose();
          return;
        }
        first.colorSpace = THREE.SRGBColorSpace;
        first.generateMipmaps = true;
        first.minFilter = THREE.LinearMipmapLinearFilter;
        first.magFilter = THREE.LinearFilter;
        first.anisotropy = Math.min(4, renderer!.capabilities.getMaxAnisotropy());

        const visible = docs.filter((d) => d.atlas === 0);
        tunnel = new Tunnel(visible, [first], { count: COUNT, still: reduced });
        scene!.add(tunnel.group);

        if (!reduced && !coarse) {
          composer = new EffectComposer(renderer!);
          composer.addPass(new RenderPass(scene!, camera!));
          const after = new AfterimagePass();
          (after.uniforms as Record<string, { value: number }>).damp.value = 0.82;
          composer.addPass(after);
          composer.setSize(host.clientWidth, host.clientHeight);
        }

        scroll = new ScrollDepth(scrollEl, contentEl, TRACK);
        if (!reduced) scroll.introDrift(5.5);
        counter = new Counter(counterEl);

        setStatus("ready");

        // A read-only probe. The acceptance test for "Back returns you to
        // exactly where you were" has to compare camera depth, not the eased
        // counter, and there is no other way to see it from outside.
        (window as unknown as Record<string, unknown>).__pgState = () => ({
          z: camera!.position.z,
          roll: camera!.rotation.z,
          depth: scroll!.depth,
          openInstance,
          instances: tunnel!.count,
          drawMeshes: tunnel!.meshes.length,
          renderCalls: renderer!.info.render.calls,
          triangles: renderer!.info.render.triangles,
        });

        const tick = (time: number) => {
          if (disposed) return;
          raf = requestAnimationFrame(tick);
          const dt = Math.min(0.05, (time - lastTime) / 1000);
          lastTime = time;

          scroll!.raf(time);
          const cam = scroll!.update(dt);

          camera!.position.set(scroll!.swayX, scroll!.swayY, cam.z);
          camera!.rotation.z = cam.roll;

          tunnel!.update(cam.z);
          counter!.update(scroll!.depth, dt);

          const lap = (scroll!.depth % tunnel!.length) / tunnel!.length;
          tickEl.style.transform = `translateY(${(lap * 100).toFixed(2)}%)`;

          if (composer) composer.render();
          else renderer!.render(scene!, camera!);
        };
        raf = requestAnimationFrame(tick);

        // A direct visit to #doc-… opens straight away.
        //
        // It is opened *with* a history push, after rewriting the current
        // entry to the bare route. Without that, Back from a cold visit would
        // leave the site entirely; with it, Back lands on /pages and closes
        // the reader, which is what someone pressing Back actually means.
        const m = /^#doc-(.+)$/.exec(location.hash);
        if (m) {
          history.replaceState({}, "", location.pathname);
          setTimeout(() => openById(m[1], true), 120);
        }
      } catch (err) {
        console.error("[/pages] scene failed to start:", err);
        if (!disposed) failToList("error");
      }
    })();

    // ---- list toggle --------------------------------------------------------
    const onListToggle = () => {
      if (openInstance >= 0) return;
      const nowOpen = list.toggle();
      setListOpen(nowOpen);
    };
    listBtnRef.current?.addEventListener("click", onListToggle);

    // ---- keyboard flight ----------------------------------------------------
    // Without this the tunnel is mouse-only: a keyboard user can reach every
    // document through the list, but cannot move the camera at all. The keys
    // write to the same depth target the wheel does, so the easing is shared.
    const PAGE_KEYS = new Set(["PageDown", "PageUp", "ArrowDown", "ArrowUp", " ", "Home"]);
    const onKeyFly = (e: KeyboardEvent) => {
      if (!scroll || openInstance >= 0 || list.visible) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Never steal a key from something the user is typing into.
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      if (!PAGE_KEYS.has(e.key)) return;
      e.preventDefault();
      if (e.key === "Home") {
        scroll.setDepth(0);
        return;
      }
      const far = e.key === "PageDown" || e.key === "PageUp" || e.key === " ";
      const back = e.key === "ArrowUp" || e.key === "PageUp";
      scroll.nudge((far ? 6 : 2) * (back ? -1 : 1));
    };
    window.addEventListener("keydown", onKeyFly);

    function cleanup() {
      disposed = true;
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove("pg-lock");
      document.body.classList.remove("pg-lock");
      window.removeEventListener("resize", onResize);
      window.removeEventListener("popstate", onPopState);
      scrollNode.removeEventListener("pointermove", onMove);
      scrollNode.removeEventListener("pointerdown", onDown);
      scrollNode.removeEventListener("pointerup", onUp);
      listBtnRef.current?.removeEventListener("click", onListToggle);
      window.removeEventListener("keydown", onKeyFly);
      renderer?.domElement.removeEventListener("webglcontextlost", onContextLost);
      delete (window as unknown as Record<string, unknown>).__pgState;
      timeline?.kill();
      reader.destroy();
      scroll?.destroy();
      tunnel?.dispose();
      composer?.dispose();
      renderer?.dispose();
      renderer?.domElement.remove();
    }
    return cleanup;
  }, []);

  return (
    <div className="pg-root" ref={hostRef}>
      {/* The canvas is aria-hidden — a tunnel of paper has nothing useful to
          say to someone who cannot see it — so this is the orientation a
          screen reader gets instead, before the first control. */}
      <p className="pg-sr">
        An archive of {docCount || "all"} documents, shown as a 3D tunnel of pages. The tunnel
        itself is decorative. Use the List view button to reach every document as a searchable
        list, with the same reader and the same links. Arrow keys and Page Up and Page Down move
        through the tunnel; Home returns to the start.
      </p>

      {/* The only pointer-event surface: wheel, touch, hover and click. */}
      <div className="pg-scroll" ref={scrollRef}>
        <div ref={contentRef} style={{ height: TRACK }} />
      </div>

      <div className="pg-vignette" aria-hidden="true" />

      <nav className="pg-chrome">
        <a className="pg-back" href="/">
          <span aria-hidden="true">←</span> Sharma Ketan
        </a>
        <button type="button" className="pg-toggle" ref={listBtnRef} aria-pressed={listOpen}>
          {listOpen ? "Close list" : "List view"}
        </button>
      </nav>

      <div className="pg-hud" aria-hidden="true">
        <span className="pg-label">Pages passed</span>
        <span className="pg-count" ref={counterRef}>
          0
        </span>
        {docCount > 0 && <span className="pg-sub">{docCount} documents, on a loop</span>}
      </div>

      <div className="pg-rail" aria-hidden="true">
        <div className="pg-tick" ref={tickRef} />
      </div>

      {/* Reader and list are appended here by the scene. */}
      <div className="pg-ui" ref={uiRef} />

      {status === "loading" && (
        <div className="pg-curtain" role="status">
          <span>Opening the archive…</span>
        </div>
      )}
      {(status === "nowebgl" || status === "error") && (
        <p className="pg-note" role="status">
          {status === "nowebgl"
            ? "This view needs WebGL, which this browser is not providing."
            : "The tunnel could not start."}{" "}
          Every document is listed instead.
        </p>
      )}
    </div>
  );
}
