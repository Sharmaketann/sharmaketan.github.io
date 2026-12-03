/**
 * scroll.ts — turns wheel, trackpad and touch into depth along the tunnel.
 *
 * Lenis runs in infinite mode over a tall spacer, so the scrollbar never
 * reaches an end. We do not read its absolute position; we accumulate its
 * per-frame delta into a depth value of our own. That keeps depth unbounded
 * (the tunnel recycles pages, so there is no last page to hit) and it means
 * freezing scroll during a read is just a flag, with nothing to restore.
 */

import Lenis from "lenis";

/** Scroll pixels per world unit of depth. */
const PIXELS_PER_UNIT = 46;
/** Radians of roll per unit of depth — the brief's 0.15 per 10 units. */
const ROLL_PER_UNIT = 0.015;
/** How fast the camera catches up with the target depth. */
const EASE = 0.085;

export interface CameraState {
  z: number;
  roll: number;
}

export class ScrollDepth {
  private lenis: Lenis;
  private last = 0;
  private target = 0;
  private current = 0;
  private frozen = false;
  private drift = 0;
  private t = 0;

  /** Sway offsets, applied to the camera but never stored in depth. */
  swayX = 0;
  swayY = 0;

  constructor(wrapper: HTMLElement, content: HTMLElement, wrapperHeight: number) {
    this.lenis = new Lenis({
      wrapper,
      content,
      infinite: true,
      lerp: 0.12,
      wheelMultiplier: 1,
      touchMultiplier: 1.6,
    });
    this.last = this.lenis.scroll;

    this.lenis.on("scroll", ({ scroll }: { scroll: number }) => {
      let delta = scroll - this.last;
      // Infinite mode wraps; a jump of more than half the track is the wrap,
      // not the user, so carry the small equivalent instead.
      const half = wrapperHeight / 2;
      if (delta > half) delta -= wrapperHeight;
      else if (delta < -half) delta += wrapperHeight;
      this.last = scroll;
      if (!this.frozen) this.target += delta / PIXELS_PER_UNIT;
    });
  }

  /**
   * Move the camera by hand, in world units.
   *
   * This is the keyboard's way in. It goes to the same target the wheel
   * writes to, so a key press and a scroll are indistinguishable downstream
   * and the eased catch-up applies to both.
   */
  nudge(units: number) {
    if (this.frozen) return;
    this.target += units;
  }

  /** A gentle self-propelled push on load, so the tunnel is moving on arrival. */
  introDrift(units: number) {
    this.drift = units;
  }

  raf(time: number) {
    this.lenis.raf(time);
  }

  update(dt: number): CameraState {
    this.t += dt;

    if (this.drift > 0.0005) {
      const step = this.drift * Math.min(1, dt * 1.1);
      this.target += step;
      this.drift -= step;
    }

    this.current += (this.target - this.current) * EASE;

    // Sway is cosmetic and deliberately tiny; it must never feed back into
    // depth or "return to exactly where you were" stops being true.
    this.swayX = Math.sin(this.t * 0.21) * 0.11;
    this.swayY = Math.cos(this.t * 0.17) * 0.08;

    return { z: -this.current, roll: this.current * ROLL_PER_UNIT };
  }

  /** Depth travelled, in world units. Never negative. */
  get depth(): number {
    return Math.max(0, this.current);
  }

  freeze() {
    this.frozen = true;
    this.lenis.stop();
  }

  unfreeze() {
    this.lenis.start();
    this.last = this.lenis.scroll;
    this.frozen = false;
  }

  /** Snap both target and current, used when restoring a saved camera. */
  setDepth(units: number) {
    this.target = units;
    this.current = units;
  }

  destroy() {
    this.lenis.destroy();
  }
}
