"use client";

/**
 * tunnel-client.tsx — the mount point for /pages.
 *
 * Everything heavy lives below this file in plain TypeScript; React's only job
 * here is to own a div, start the scene, and tear it down again. The scene
 * never re-renders with React, so there is no reconciliation in the frame loop.
 */

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { AfterimagePass } from "three/examples/jsm/postprocessing/AfterimagePass.js";
import { Tunnel, type DocRecord } from "./tunnel";
import { ScrollDepth } from "./scroll";
import { Counter } from "./counter";

/** Height of the virtual scroll track. Lenis loops inside it forever. */
const TRACK = 24000;

type Status = "loading" | "ready" | "nowebgl" | "error";

export default function TunnelClient() {
  const hostRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const tickRef = useRef<HTMLDivElement>(null);

  const [status, setStatus] = useState<Status>("loading");
  const [docCount, setDocCount] = useState(0);

  useEffect(() => {
    const host = hostRef.current;
    const scrollEl = scrollRef.current;
    const contentEl = contentRef.current;
    const counterEl = counterRef.current;
    const tickEl = tickRef.current;
    if (!host || !scrollEl || !contentEl || !counterEl || !tickEl) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer:coarse)").matches || window.innerWidth < 768;
    const COUNT = coarse ? 350 : 1600;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !coarse, powerPreference: "high-performance" });
    } catch {
      setStatus("nowebgl");
      return;
    }
    if (!renderer.getContext()) {
      setStatus("nowebgl");
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.setClearColor(0x000000, 1);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.09);
    const camera = new THREE.PerspectiveCamera(62, host.clientWidth / host.clientHeight, 0.1, 100);

    let composer: EffectComposer | null = null;
    let tunnel: Tunnel | null = null;
    let scroll: ScrollDepth | null = null;
    let counter: Counter | null = null;
    let raf = 0;
    let disposed = false;
    let lastTime = performance.now();

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setStatus("nowebgl");
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    const onResize = () => {
      if (disposed) return;
      const w = host.clientWidth;
      const h = host.clientHeight;
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    (async () => {
      try {
        const res = await fetch("/docs.json", { cache: "force-cache" });
        if (!res.ok) throw new Error(`docs.json ${res.status}`);
        const docs = (await res.json()) as DocRecord[];
        if (!docs.length) throw new Error("docs.json is empty");
        if (disposed) return;
        setDocCount(docs.length);

        // Atlas 0 first and alone: the tunnel must be on screen before any
        // later atlas is even requested.
        const atlasIds = Array.from(new Set(docs.map((d) => d.atlas))).sort((a, b) => a - b);
        const loader = new THREE.TextureLoader();
        const load = (i: number) =>
          new Promise<THREE.Texture>((resolve, reject) =>
            loader.load(`/atlas/atlas-${i}.webp`, resolve, undefined, reject),
          );

        const first = await load(atlasIds[0]);
        if (disposed) {
          first.dispose();
          return;
        }
        const textures: THREE.Texture[] = [first];
        for (const t of textures) {
          t.colorSpace = THREE.SRGBColorSpace;
          t.generateMipmaps = true;
          t.minFilter = THREE.LinearMipmapLinearFilter;
          t.magFilter = THREE.LinearFilter;
          t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        }

        const visible = docs.filter((d) => d.atlas === atlasIds[0]);
        tunnel = new Tunnel(visible, textures, { count: COUNT, still: reduced });
        scene.add(tunnel.group);

        if (!reduced && !coarse) {
          composer = new EffectComposer(renderer);
          composer.addPass(new RenderPass(scene, camera));
          const after = new AfterimagePass();
          (after.uniforms as Record<string, { value: number }>).damp.value = 0.82;
          composer.addPass(after);
          composer.setSize(host.clientWidth, host.clientHeight);
        }

        scroll = new ScrollDepth(scrollEl, contentEl, TRACK);
        if (!reduced) scroll.introDrift(5.5);
        counter = new Counter(counterEl);

        setStatus("ready");

        const tick = (time: number) => {
          if (disposed) return;
          raf = requestAnimationFrame(tick);
          const dt = Math.min(0.05, (time - lastTime) / 1000);
          lastTime = time;

          scroll!.raf(time);
          const cam = scroll!.update(dt);

          camera.position.set(scroll!.swayX, scroll!.swayY, cam.z);
          camera.rotation.z = cam.roll;

          tunnel!.update(cam.z);
          counter!.update(scroll!.depth, dt);

          // The tick is a position within one lap of the tunnel, not overall
          // progress — there is no end to be a fraction of.
          const lap = (scroll!.depth % tunnel!.length) / tunnel!.length;
          tickEl.style.transform = `translateY(${(lap * 100).toFixed(2)}%)`;

          if (composer) composer.render();
          else renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(tick);
      } catch (err) {
        console.error("[/pages] scene failed to start:", err);
        if (!disposed) setStatus("error");
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      scroll?.destroy();
      tunnel?.dispose();
      composer?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div className="pg-root" ref={hostRef}>
      {/* The scroll track. Lenis loops within it, so it never runs out. */}
      <div className="pg-scroll" ref={scrollRef} aria-hidden="true">
        <div ref={contentRef} style={{ height: TRACK }} />
      </div>

      <div className="pg-vignette" aria-hidden="true" />

      <div className="pg-hud">
        <div className="pg-readout">
          <span className="pg-label">Pages passed</span>
          <span className="pg-count" ref={counterRef}>
            0
          </span>
          {docCount > 0 && (
            <span className="pg-sub">
              {docCount} documents, on a loop
            </span>
          )}
        </div>
      </div>

      <div className="pg-rail" aria-hidden="true">
        <div className="pg-tick" ref={tickRef} />
      </div>

      {status === "loading" && (
        <div className="pg-curtain" role="status">
          <span>Opening the archive…</span>
        </div>
      )}
      {(status === "nowebgl" || status === "error") && (
        <div className="pg-curtain pg-curtain-msg" role="status">
          <span>
            {status === "nowebgl"
              ? "This view needs WebGL, which this browser is not providing."
              : "The tunnel could not start."}{" "}
            Every document is listed below.
          </span>
        </div>
      )}
    </div>
  );
}
