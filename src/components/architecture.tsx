"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { chartPoints, edges, nodes, price, snapshot, type NodeId } from "@/lib/replay";
import { ApiProof } from "./api-proof";
import styles from "./architecture.module.css";

const parts = {
  feed: {
    name: "Market feed", icon: "M2 12h4l3-8 5 16 3-8h5",
    role: "The exchange publishes a price update, called a tick. It carries an instrument, an exchange timestamp and a sequence number.",
    risk: "A gap in sequence numbers can mean a missed update. Request a fresh snapshot before trusting the stream again.",
  },
  ingest: {
    name: "Ingestion", icon: "M3 4h18l-7 9v6l-4 2v-8Z",
    role: "Validate the incoming tick, convert prices to a common unit and send the event to both the fast cache and the historical store.",
    risk: "A retry can deliver the same tick twice. Use the instrument and sequence number to detect duplicates.",
  },
  redis: {
    name: "Redis", icon: "m2 7 10-5 10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5",
    role: "Keep the most recent quote for each instrument in memory. A subscriber can read the current price without scanning the full trading day.",
    risk: "A late tick can overwrite a newer price. Compare sequence numbers before updating the cached value.",
  },
  warehouse: {
    name: "ClickHouse", icon: "M4 3v18M9 7v14M14 3v18M19 11v10",
    role: "Append each tick to a time-ordered table. A chart or a backtest can then read a range of prices for one instrument.",
    risk: "Tiny writes create too many parts. Batching improves throughput but adds a short delay before a tick is queryable.",
  },
  socket: {
    name: "WebSocket", icon: "M3 8h17l-5-5M21 16H4l5 5",
    role: "Push price changes over an open connection to clients subscribed to this symbol. Each screen receives only the instruments it follows.",
    risk: "Slow clients can fall behind. Limit the outgoing queue and send the latest snapshot when they reconnect.",
  },
  history: {
    name: "History API", icon: "M8 3H4v18h4M16 3h4v18h-4M8 14l3-4 3 3 2-4",
    role: "Query ClickHouse for a time range and return chart points to the terminal. Here the chart asks for an update on every beat.",
    risk: "Long windows can return millions of ticks. Aggregate them into time buckets matched to the chart resolution.",
  },
  terminal: {
    name: "Terminal", icon: "M2 4h20v14H2ZM8 22h8M12 18v4M5 14l4-4 3 2 6-5",
    role: "Display the last streamed quote beside the chart from the history API. The two arrive independently and may briefly disagree.",
    risk: "If streaming stops, mark the quote as stale. The chart can still refresh from the historical store.",
  },
} satisfies Record<NodeId, { name: string; icon: string; role: string; risk: string }>;

const beat = 1450;

function connections(board: HTMLDivElement) {
  // Read actual button edges so both orientations tolerate zoom and font changes.
  const boxes = Array.from(board.querySelectorAll("button"));
  const box = (id: NodeId) => boxes[nodes.indexOf(id)];
  const vertical = box("feed").offsetTop < box("ingest").offsetTop;
  return edges.map(({ from, to }) => {
    const a = box(from), b = box(to);
    const x = a.offsetLeft + a.offsetWidth * (vertical ? .5 : 1);
    const y = a.offsetTop + a.offsetHeight * (vertical ? 1 : .5);
    const endX = b.offsetLeft + (vertical ? b.offsetWidth / 2 : 0);
    const endY = b.offsetTop + (vertical ? 0 : b.offsetHeight / 2);
    const mx = (x + endX) / 2, my = (y + endY) / 2;
    return vertical
      ? `M${x} ${y} C${x} ${my} ${endX} ${my} ${endX} ${endY}`
      : `M${x} ${y} C${mx} ${y} ${mx} ${endY} ${endX} ${endY}`;
  });
}

export function Architecture() {
  const board = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const [selected, select] = useState<NodeId>("ingest");
  const [outage, setOutage] = useState(false);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [visible, setVisible] = useState(false);
  const info = parts[selected];
  const state = snapshot(frame, outage);
  const running = visible && playing;

  useEffect(() => {
    const el = board.current!;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPlaying(!motion.matches);
    sync();
    motion.addEventListener("change", sync);
    const resize = new ResizeObserver(() => setPaths(connections(el)));
    resize.observe(el);
    const view = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    view.observe(el);
    return () => {
      motion.removeEventListener("change", sync);
      resize.disconnect();
      view.disconnect();
    };
  }, []);

  // One clock drives both moving packets and the node values. Pausing keeps
  // the current packet in place. Stepping commits exactly one transfer.
  const progress = useRef(0);
  useEffect(() => {
    if (!running || !paths.length) return;
    const el = board.current!;
    let last = performance.now();
    let raf = 0;
    function animate(now: number) {
      progress.current += Math.min(100, now - last) / beat;
      last = now;
      if (progress.current >= 1) {
        progress.current = 0;
        setFrame(f => f + 1);
      }
      el.style.setProperty("--travel", String(-100 * progress.current));
      raf = requestAnimationFrame(animate);
    }
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [running, paths]);

  const jump = (next: number) => {
    progress.current = 0;
    board.current?.style.setProperty("--travel", "0");
    setFrame(next);
  };

  function inspect(id: NodeId) {
    select(id);
    if (window.matchMedia("(max-width: 800px)").matches) {
      sheet.current?.showModal();
    } else {
      requestAnimationFrame(() => details.current?.scrollIntoView({ block: "nearest" }));
    }
  }

  const explanation = (
    <>
      <div><h3>{info.name}</h3><p>{info.role}</p></div>
      <div><h3>Design consideration</h3><p>{info.risk}</p></div>
    </>
  );

  return (
    <section id="architecture" className={styles.section} aria-labelledby="architecture-heading">
      <span id="labs" aria-hidden />
      <div className={styles.heading}>
        <div>
          <h2 id="architecture-heading">From market feed to trading screen</h2>
          <p>Follow a simulated quote through two paths. Select any component to see what it does and what can go wrong.</p>
        </div>
        <Link className={styles.link} href="/projects#trading">Read the case study ↗</Link>
      </div>
      <div className={styles.console}>
        <div className={styles.toolbar}>
          <div className={styles.scenarios} role="group" aria-label="Simulation scenario">
            {["Normal flow", "Redis outage"].map((name, i) => (
              <button key={name} aria-pressed={outage === Boolean(i)} onClick={() => {
                setOutage(Boolean(i));
                select(i ? "redis" : "ingest");
                jump(0);
              }}>{name}</button>
            ))}
          </div>
          <div className={styles.playback}>
            <button onClick={() => setPlaying(!playing)}><span aria-hidden>{playing ? "Ⅱ" : "▶"}</span>{playing ? "Pause" : "Play"}</button>
            <button onClick={() => { setPlaying(false); jump(frame + 1); }}>Next hop <span aria-hidden>→</span></button>
            <button aria-label="Restart simulation" onClick={() => jump(0)}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M4 11a8 8 0 1 1 2 7M4 4v7h7" /></svg>
            </button>
          </div>
        </div>
        <div className={styles.board} ref={board} role="group" aria-label="Market data pipeline">
          <svg className={styles.wires} aria-hidden>
            {edges.map((edge, i) => (
              <g key={i} data-lane={edge.lane} data-down={outage && edge.lane === "live"}>
                <path d={paths[i]} className={styles.wire} />
                {state.transfers.includes(edge) && (
                  <path d={paths[i]} className={styles.packet} pathLength="100" />
                )}
              </g>
            ))}
          </svg>
          {nodes.map(id => (
            <button key={id} data-node={id}
              data-lane={id === "redis" || id === "socket" ? "live" : id === "warehouse" || id === "history" ? "archive" : "input"}
              data-down={outage && (id === "redis" || id === "socket")}
              data-active={id === "feed" ? state.hop === 0 : edges.some(e => e.to === id && e.hop === state.hop - 1 && !(outage && id === "socket"))}
              aria-pressed={selected === id} onClick={() => inspect(id)}>
              {id === "terminal" ? (
                <svg className={styles.spark} viewBox="0 0 72 22" aria-hidden>
                  <polyline points={chartPoints(state.archived)} />
                </svg>
              ) : <svg viewBox="0 0 24 24" aria-hidden><path d={parts[id].icon} /></svg>}
              <strong>{parts[id].name}</strong>
              <span>{state.values[id]}</span>
            </button>
          ))}
        </div>
        <div className={styles.status} aria-live={playing ? "off" : "polite"}>
          <b>Tick {state.tick} · {price(state.tick)}</b>
          <span>{state.message}</span>
          <div className={styles.legend}><span data-lane="live">Last price</span><span data-lane="archive">Chart history</span></div>
        </div>
        <div className={styles.inspector} ref={details} aria-live="polite">{explanation}</div>
        <dialog ref={sheet} className={styles.sheet} aria-label={info.name}>
          <div className={styles.inspector}>{explanation}</div>
          <button onClick={() => sheet.current?.close()}>Back to diagram</button>
        </dialog>
      </div>
      <div className={styles.tools}>
        <Link className={styles.link} href="/backtest">Backtest playground ↗</Link>
        <Link className={styles.link} href="/api-docs">Market API ↗</Link>
        <ApiProof />
      </div>
    </section>
  );
}
