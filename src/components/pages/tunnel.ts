/**
 * tunnel.ts — a spiralling tunnel of document pages.
 *
 * One InstancedMesh per atlas. Each instance is a page-shaped plane that reads
 * its thumbnail out of the atlas through per-instance UV offset and scale
 * attributes, so the whole tunnel is one draw call per atlas no matter how many
 * pages are in it.
 *
 * The base transform of every instance — position, quaternion, scale — lives in
 * plain Float32Arrays. Those arrays are the source of truth. The open/close
 * animation borrows an instance, moves it, and puts it back by reading its base
 * transform again, which is why "back" can be exact rather than approximate.
 */

import * as THREE from "three";

export interface DocRecord {
  id: string;
  title: string;
  meta: string;
  kind: "post" | "project" | "pdf";
  href: string;
  file: string;
  pages: number;
  atlas: number;
  u: number;
  v: number;
  w: number;
  h: number;
}

export interface TunnelOptions {
  /** How many page instances exist. Desktop ~1600, mobile ~350. */
  count: number;
  /** Skip the per-frame recycle and sway; used for prefers-reduced-motion. */
  still?: boolean;
}

/** Page aspect: 256 x 330 thumbnails, so 1 : 1.289. */
const PAGE_W = 1;
const PAGE_H = 1.289;

/**
 * Helix constants.
 *
 * ANGLE_STEP is the golden angle. Any step that divides nearly evenly into a
 * full turn stacks pages into radial spokes: 0.42 gave 2pi/0.42 = 14.96, so
 * every fifteenth page landed within a degree of the one before it and the
 * tunnel wore a visible rosette. The golden angle never repeats.
 *
 * Z_STEP is what decides whether this reads as a corridor or as paper
 * scattered in a void. Spread the same page count over twice the depth and
 * you halve the density; this is deliberately tight.
 */
const ANGLE_STEP = 2.39996;
export const Z_STEP = 0.09;
const R_MIN = 2.0;
const R_MAX = 3.9;
const TILT = THREE.MathUtils.degToRad(25);
const ROLL = THREE.MathUtils.degToRad(35);

/** How far behind the camera an instance may drift before it is recycled. */
const RECYCLE_MARGIN = 4;

/** Matches scene.fog so the shader and the scene agree on the horizon. */
const FOG_DENSITY = 0.09;

const VERT = /* glsl */ `
  uniform float uFogDensity;
  uniform float uSpread;   // pushes every page radially outward during a read

  attribute vec4 aAtlas;   // xy = uv offset, zw = uv scale
  attribute float aTint;   // small paper-white variation
  attribute float aDim;    // 1 = normal, lower = pushed back during a read

  varying vec2  vUv;
  varying float vTint;
  varying float vLight;
  varying float vFog;
  varying float vDim;

  void main() {
    vUv   = aAtlas.xy + uv * aAtlas.zw;
    vTint = aTint;
    vDim  = aDim;

    // A plane's normal is +Z in local space; rotate it into view space and
    // light it from over the camera's left shoulder so edges catch the light.
    vec3 n = normalize(normalMatrix * mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0));
    vec3 L = normalize(vec3(-0.35, 0.55, 0.78));
    vLight = 0.58 + 0.52 * abs(dot(n, L));

    vec4 world = instanceMatrix * vec4(position, 1.0);
    // Drift outwards from the tunnel axis. Doing it here costs one uniform
    // and no CPU work; animating 1,600 base transforms would cost both.
    world.xy += normalize(vec2(instanceMatrix[3][0], instanceMatrix[3][1]) + vec2(1e-5)) * uSpread;
    vec4 mv = modelViewMatrix * world;
    float d = length(mv.xyz);
    vFog = 1.0 - exp(-uFogDensity * uFogDensity * d * d);

    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uAtlas;
  uniform vec3  uFogColor;
  uniform float uGlobalDim;

  varying vec2  vUv;
  varying float vTint;
  varying float vLight;
  varying float vFog;
  varying float vDim;

  void main() {
    vec3 page = texture2D(uAtlas, vUv).rgb * vTint * vLight;

    // Dimming happens before fog so a dimmed page recedes into the dark
    // rather than turning grey in front of it.
    float dim = vDim * uGlobalDim;
    page = mix(uFogColor, page, dim);
    page = mix(page, uFogColor, vFog);

    gl_FragColor = vec4(page, 1.0);
  }
`;

interface AtlasGroup {
  mesh: THREE.InstancedMesh;
  material: THREE.ShaderMaterial;
  atlasAttr: THREE.InstancedBufferAttribute;
  dimAttr: THREE.InstancedBufferAttribute;
  /** Maps a slot in this mesh back to a global instance index. */
  slots: Int32Array;
  used: number;
}

export class Tunnel {
  readonly group = new THREE.Group();
  readonly count: number;
  readonly length: number;

  /** Base transform of every instance. The animation's source of truth. */
  readonly basePos: Float32Array;
  readonly baseQuat: Float32Array;
  /** Which document each instance currently shows. */
  readonly docOf: Int32Array;

  private readonly docs: DocRecord[];
  private readonly groups: AtlasGroup[] = [];
  /** instance index -> { group, slot } so a recycle can find its buffer. */
  private readonly homeGroup: Int32Array;
  private readonly homeSlot: Int32Array;
  private readonly still: boolean;

  /** Instance currently lifted out of the tunnel by the reader, or -1. */
  private detached = -1;

  // Pre-allocated scratch. Nothing in the frame loop allocates.
  private readonly _m = new THREE.Matrix4();
  private readonly _p = new THREE.Vector3();
  private readonly _q = new THREE.Quaternion();
  private readonly _s = new THREE.Vector3(1, 1, 1);
  private readonly _e = new THREE.Euler();

  constructor(docs: DocRecord[], textures: THREE.Texture[], opts: TunnelOptions) {
    this.docs = docs;
    this.count = opts.count;
    this.still = opts.still ?? false;
    this.length = this.count * Z_STEP;

    this.basePos = new Float32Array(this.count * 3);
    this.baseQuat = new Float32Array(this.count * 4);
    this.docOf = new Int32Array(this.count);
    this.homeGroup = new Int32Array(this.count);
    this.homeSlot = new Int32Array(this.count);

    // Assign documents round-robin, then work out how many instances each
    // atlas needs so every mesh is allocated exactly once at the right size.
    const perAtlas = new Array<number>(textures.length).fill(0);
    for (let i = 0; i < this.count; i++) {
      const d = i % docs.length;
      this.docOf[i] = d;
      perAtlas[docs[d].atlas]++;
    }

    const geo = new THREE.PlaneGeometry(PAGE_W, PAGE_H);

    for (let a = 0; a < textures.length; a++) {
      const n = perAtlas[a];
      const material = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          uAtlas: { value: textures[a] },
          uFogDensity: { value: FOG_DENSITY },
          uSpread: { value: 0 },
          uFogColor: { value: new THREE.Color(0x000000) },
          uGlobalDim: { value: 1 },
        },
      });
      const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, n));
      mesh.frustumCulled = false;
      mesh.count = n;
      // Raycasting tests this sphere before it tests any instance. three.js
      // computes it once, on the first raycast, and never invalidates it —
      // but every instance here moves each frame and is recycled down the
      // shaft, so that one snapshot goes stale immediately and picking dies
      // as soon as the camera leaves wherever the pages happened to be.
      // Frustum culling is already off, so real bounds buy us nothing: make
      // the sphere large enough that the early-out never rejects, and let
      // the per-instance test decide.
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e8);

      const atlasAttr = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 4), 4);
      const tintAttr = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n)), 1);
      const dimAttr = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n)).fill(1), 1);
      atlasAttr.setUsage(THREE.DynamicDrawUsage);
      dimAttr.setUsage(THREE.DynamicDrawUsage);
      mesh.geometry.setAttribute("aAtlas", atlasAttr);
      mesh.geometry.setAttribute("aTint", tintAttr);
      mesh.geometry.setAttribute("aDim", dimAttr);

      this.groups.push({ mesh, material, atlasAttr, dimAttr, slots: new Int32Array(Math.max(1, n)), used: 0 });
      this.group.add(mesh);
    }

    // Lay the helix out and fill every buffer.
    const rand = mulberry(0xc0ffee);
    for (let i = 0; i < this.count; i++) {
      const doc = docs[this.docOf[i]];
      const g = this.groups[doc.atlas];
      const slot = g.used++;
      g.slots[slot] = i;
      this.homeGroup[i] = doc.atlas;
      this.homeSlot[i] = slot;

      const theta = i * ANGLE_STEP + (rand() - 0.5) * 0.5;
      const radius = R_MIN + rand() * (R_MAX - R_MIN);
      const z = -i * Z_STEP;

      this.basePos[i * 3] = Math.cos(theta) * radius;
      this.basePos[i * 3 + 1] = Math.sin(theta) * radius;
      this.basePos[i * 3 + 2] = z;

      // Face the axis, then break the perfection with a tilt and a roll.
      this._e.set(
        (rand() - 0.5) * 2 * TILT,
        (rand() - 0.5) * 2 * TILT,
        theta + Math.PI / 2 + (rand() - 0.5) * 2 * ROLL,
      );
      this._q.setFromEuler(this._e);
      this.baseQuat[i * 4] = this._q.x;
      this.baseQuat[i * 4 + 1] = this._q.y;
      this.baseQuat[i * 4 + 2] = this._q.z;
      this.baseQuat[i * 4 + 3] = this._q.w;

      this.writeMatrix(i);
      this.writeAtlas(i);
      (g.mesh.geometry.getAttribute("aTint") as THREE.InstancedBufferAttribute).setX(
        slot,
        0.9 + rand() * 0.16,
      );
    }

    for (const g of this.groups) {
      g.mesh.instanceMatrix.needsUpdate = true;
      g.atlasAttr.needsUpdate = true;
      (g.mesh.geometry.getAttribute("aTint") as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }

  /** Push instance i's base transform into its mesh's instance matrix. */
  private writeMatrix(i: number) {
    const g = this.groups[this.homeGroup[i]];
    this._p.set(this.basePos[i * 3], this.basePos[i * 3 + 1], this.basePos[i * 3 + 2]);
    this._q.set(this.baseQuat[i * 4], this.baseQuat[i * 4 + 1], this.baseQuat[i * 4 + 2], this.baseQuat[i * 4 + 3]);
    this._m.compose(this._p, this._q, this._s);
    g.mesh.setMatrixAt(this.homeSlot[i], this._m);
  }

  private writeAtlas(i: number) {
    const g = this.groups[this.homeGroup[i]];
    const d = this.docs[this.docOf[i]];
    g.atlasAttr.setXYZW(this.homeSlot[i], d.u, d.v, d.w, d.h);
  }

  /**
   * Recycle pages that have fallen behind the camera.
   *
   * An instance can only be re-pointed at a document living in the same atlas,
   * because its slot belongs to that atlas's mesh. With one atlas that is every
   * document; with several it steps through the subset, which keeps the draw
   * call count fixed and still varies what you see.
   */
  update(cameraZ: number) {
    if (this.still) return;
    const behind = cameraZ + RECYCLE_MARGIN;
    let moved = false;

    for (let i = 0; i < this.count; i++) {
      if (i === this.detached) continue;
      if (this.basePos[i * 3 + 2] <= behind) continue;

      this.basePos[i * 3 + 2] -= this.length;

      // Next document in this instance's own atlas.
      const atlas = this.homeGroup[i];
      let next = this.docOf[i];
      for (let step = 1; step <= this.docs.length; step++) {
        const cand = (this.docOf[i] + step) % this.docs.length;
        if (this.docs[cand].atlas === atlas) {
          next = cand;
          break;
        }
      }
      this.docOf[i] = next;

      this.writeMatrix(i);
      this.writeAtlas(i);
      moved = true;
    }

    if (moved) {
      for (const g of this.groups) {
        g.mesh.instanceMatrix.needsUpdate = true;
        g.atlasAttr.needsUpdate = true;
      }
    }
  }

  /** The document an instance is currently showing. */
  docFor(instance: number): DocRecord {
    return this.docs[this.docOf[instance]];
  }

  /** Every mesh, for raycasting. */
  get meshes(): THREE.InstancedMesh[] {
    return this.groups.map((g) => g.mesh);
  }

  /** Resolve a raycast hit on one of our meshes back to a global instance. */
  instanceFromHit(mesh: THREE.Object3D, instanceId: number): number {
    const g = this.groups.find((x) => x.mesh === mesh);
    return g ? g.slots[instanceId] : -1;
  }

  /** Write an arbitrary transform for one instance, leaving its base alone. */
  setTransform(i: number, pos: THREE.Vector3, quat: THREE.Quaternion, scale = 1) {
    const g = this.groups[this.homeGroup[i]];
    this._s.set(scale, scale, scale);
    this._m.compose(pos, quat, this._s);
    g.mesh.setMatrixAt(this.homeSlot[i], this._m);
    g.mesh.instanceMatrix.needsUpdate = true;
    this._s.set(1, 1, 1);
  }

  /** Put an instance back exactly where the helix says it belongs. */
  restore(i: number) {
    this.writeMatrix(i);
    this.groups[this.homeGroup[i]].mesh.instanceMatrix.needsUpdate = true;
  }

  readBase(i: number, pos: THREE.Vector3, quat: THREE.Quaternion) {
    pos.set(this.basePos[i * 3], this.basePos[i * 3 + 1], this.basePos[i * 3 + 2]);
    quat.set(
      this.baseQuat[i * 4],
      this.baseQuat[i * 4 + 1],
      this.baseQuat[i * 4 + 2],
      this.baseQuat[i * 4 + 3],
    );
  }

  /**
   * Find a page ahead of the camera and point it at a given document.
   *
   * Opening a #doc- URL cannot wait for that document to come round in the
   * rotation, so the nearest page in front of the camera is re-dressed as it.
   * Returns the instance index, or -1 if nothing suitable is in front.
   */
  adoptDocNear(docIndex: number, cameraZ: number): number {
    const target = this.docs[docIndex];
    if (!target) return -1;

    let best = -1;
    let bestGap = Infinity;
    for (let i = 0; i < this.count; i++) {
      if (this.homeGroup[i] !== target.atlas) continue;
      const gap = cameraZ - this.basePos[i * 3 + 2];
      // Far enough ahead to fly in from, close enough to already be lit.
      if (gap < 3 || gap > 14) continue;
      if (gap < bestGap) {
        bestGap = gap;
        best = i;
      }
    }
    if (best < 0) return -1;

    this.docOf[best] = docIndex;
    this.writeAtlas(best);
    this.groups[this.homeGroup[best]].atlasAttr.needsUpdate = true;
    return best;
  }

  /** Index of a document by id, or -1. */
  indexOfDoc(id: string): number {
    return this.docs.findIndex((d) => d.id === id);
  }

  /** Hold an instance out of the recycler while it is being read. */
  detach(i: number) {
    this.detached = i;
  }
  reattach() {
    this.detached = -1;
  }

  /** 0..1 dim applied to every page except the detached one. */
  setGlobalDim(v: number) {
    for (const g of this.groups) g.material.uniforms.uGlobalDim.value = v;
  }

  /** World units every page drifts away from the axis. */
  setSpread(v: number) {
    for (const g of this.groups) g.material.uniforms.uSpread.value = v;
  }

  /** Keep one instance at full brightness while the rest dim. */
  setInstanceDim(i: number, v: number) {
    const g = this.groups[this.homeGroup[i]];
    g.dimAttr.setX(this.homeSlot[i], v);
    g.dimAttr.needsUpdate = true;
  }

  dispose() {
    for (const g of this.groups) {
      g.mesh.geometry.dispose();
      g.material.dispose();
      (g.material.uniforms.uAtlas.value as THREE.Texture | null)?.dispose();
      this.group.remove(g.mesh);
    }
    this.groups.length = 0;
  }
}

/** Small deterministic PRNG so the tunnel is the same shape on every load. */
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
