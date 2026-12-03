/**
 * transition.ts — flying a page out of the tunnel and putting it back.
 *
 * One GSAP timeline is built per open and then played forwards to read and
 * backwards to return. Nothing about the close is written twice, so the two
 * directions cannot drift apart: "back" is literally the same tween run the
 * other way.
 *
 * What makes the return exact is that the page's base transform is never
 * touched. The timeline animates a scratch object from the base values to the
 * reading pose; reversing it lands on the base values again, and the camera
 * depth is restored from a number saved before the flight.
 */

import gsap from "gsap";
import * as THREE from "three";
import type { Tunnel } from "./tunnel";

export const OPEN_MS = 900;

/** How much of the viewport's height the opened page fills. */
const FILL_H = 0.85;
/** ...and the most of its width, for narrow screens. */
const FILL_W = 0.92;
/** Distance in front of the camera the page settles at. */
const READ_DIST = 2.2;

export interface SavedCamera {
  depth: number;
  z: number;
  roll: number;
}

export interface ReadPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: number;
  /** The rectangle the page occupies on screen, in CSS pixels. */
  rectW: number;
  rectH: number;
}

/**
 * Where an opened page should sit, derived from the screen fraction we want
 * it to cover rather than from a magic world-space number. Deriving it this
 * way means the HTML reader's rectangle and the 3D page's rectangle are the
 * same rectangle by construction, not by a constant that happens to agree.
 */
export function computeReadPose(camera: THREE.PerspectiveCamera, pageAspect: number): ReadPose {
  const visH = 2 * READ_DIST * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const visW = visH * camera.aspect;

  const worldH = Math.min(visH * FILL_H, (visW * FILL_W) / pageAspect);
  const worldW = worldH * pageAspect;
  // The plane is 1 x 1.289, so scale is the height we want over that.
  const scale = worldH / 1.289;

  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const position = camera.position.clone().addScaledVector(forward, READ_DIST);

  const vpH = typeof window === "undefined" ? 800 : window.innerHeight;
  const vpW = typeof window === "undefined" ? 1200 : window.innerWidth;

  return {
    position,
    quaternion: camera.quaternion.clone(),
    scale,
    rectW: (worldW / visW) * vpW,
    rectH: (worldH / visH) * vpH,
  };
}

export interface TransitionHandles {
  timeline: gsap.core.Timeline;
  pose: ReadPose;
}

/**
 * Build the open timeline for one instance. Play it to open; reverse it to
 * close. The caller owns detach/reattach and the camera freeze.
 */
export function buildOpenTimeline(
  tunnel: Tunnel,
  instance: number,
  camera: THREE.PerspectiveCamera,
  readerEl: HTMLElement,
  onComplete?: () => void,
  onReverseComplete?: () => void,
): TransitionHandles {
  const basePos = new THREE.Vector3();
  const baseQuat = new THREE.Quaternion();
  tunnel.readBase(instance, basePos, baseQuat);

  const pose = computeReadPose(camera, 1 / 1.289);

  // Scratch state the timeline drives. Allocated once per open, which happens
  // on a click, not on a frame.
  const s = {
    x: basePos.x,
    y: basePos.y,
    z: basePos.z,
    t: 0, // 0 = base orientation, 1 = facing the camera
    scale: 1,
    dim: 1,
    spread: 0,
    readerAlpha: 0,
  };

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  const apply = () => {
    pos.set(s.x, s.y, s.z);
    quat.copy(baseQuat).slerp(pose.quaternion, s.t);
    tunnel.setTransform(instance, pos, quat, s.scale);
    tunnel.setGlobalDim(s.dim);
    tunnel.setInstanceDim(instance, 1);
    tunnel.setSpread(s.spread);
    readerEl.style.opacity = String(s.readerAlpha);
  };

  const timeline = gsap.timeline({
    paused: true,
    defaults: { ease: "power3.inOut", duration: OPEN_MS / 1000 },
    onUpdate: apply,
    onComplete,
    onReverseComplete,
  });

  timeline
    .to(s, { x: pose.position.x, y: pose.position.y, z: pose.position.z, t: 1, scale: pose.scale }, 0)
    // Everything else dims to a quarter and drifts outwards, so the tunnel
    // opens up around the page rather than crowding it.
    .to(s, { dim: 0.25, spread: 0.55 }, 0)
    // The thumbnail hands over to real text in the last third of the flight,
    // by which point the page is already the right size and in the right place.
    .to(s, { readerAlpha: 1, duration: OPEN_MS / 1000 / 2.6 }, OPEN_MS / 1000 / 1.7);

  return { timeline, pose };
}

/** The reduced-motion path: a 150 ms crossfade, no flight. */
export function buildCrossfade(
  tunnel: Tunnel,
  readerEl: HTMLElement,
  onComplete?: () => void,
  onReverseComplete?: () => void,
): gsap.core.Timeline {
  const s = { dim: 1, readerAlpha: 0 };
  return gsap.timeline({
    paused: true,
    defaults: { duration: 0.15, ease: "none" },
    onUpdate: () => {
      tunnel.setGlobalDim(s.dim);
      readerEl.style.opacity = String(s.readerAlpha);
    },
    onComplete,
    onReverseComplete,
  })
    .to(s, { dim: 0.25 }, 0)
    .to(s, { readerAlpha: 1 }, 0);
}
