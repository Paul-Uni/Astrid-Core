import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry } from "three";
import { pick, range, seededRandom, type Rng } from "./random";
import { RING_CLUSTERS, toWorld, toWorldY } from "./streamSpec";

/**
 * Every ring of the stream, as two instanced geometries:
 * - `blocks`: solid ring blocks (curved boxes)
 * - `lines`:  hairlines and ticks (line segments)
 *
 * There is only one box and one line; per copy a few numbers say where on the ring it sits, and the
 * vertex shader bends it there and turns it around the beam (createRingMaterial). That keeps the
 * whole ring system at two draw calls per side, and quick to build: the intro needs it on the first paint.
 *
 * Ring types follow DESIGN.md "Rings" (1–5), with turn periods from
 * "Ambient stream motion" (±20% per ring, alternating direction in a cluster).
 */

type RingType = 1 | 2 | 3 | 4 | 5;

/** Seconds per full turn, per ring type. */
const TURN_PERIOD: Record<RingType, number> = { 1: 40, 2: 55, 3: 70, 4: 60, 5: 90 };

/** Which of the material's colors a piece has. */
const CYAN = 0;
const ICE = 1;
const MAGENTA = 2;

/** What all pieces of one ring share: height (world), spin (rad/s, signed), level from the top. */
type Ring = { y: number; spin: number; level: number };

/** Collects copies: the piece's angles and radii, then height, thickness, opacity, spin, then color and level. */
class Pieces {
  private arc: number[] = [];
  private place: number[] = [];
  private look: number[] = [];

  add(a0: number, a1: number, r0: number, r1: number, y: number, h: number, color: number, alpha: number, ring: Ring) {
    this.arc.push(a0, a1, r0, r1);
    this.place.push(y, h, alpha, ring.spin);
    this.look.push(color, ring.level);
  }

  /** `position` of the shared shape: x along the angle, y across the ring, z up (−0.5..0.5). `normal.y` = 1 on the top face. */
  geometry(position: number[], normal: number[], index?: number[]) {
    const g = new InstancedBufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
    if (index) g.setIndex(new BufferAttribute(new Uint16Array(index), 1));
    g.setAttribute("aArc", new InstancedBufferAttribute(new Float32Array(this.arc), 4));
    g.setAttribute("aPlace", new InstancedBufferAttribute(new Float32Array(this.place), 4));
    g.setAttribute("aLook", new InstancedBufferAttribute(new Float32Array(this.look), 2));
    g.instanceCount = this.arc.length / 4;
    return g;
  }
}

/** The shared box: top, outer, inner and the two end faces. No bottom (the camera always looks down). */
function box() {
  const [t, b] = [0.5, -0.5];
  const faces = [
    [[0, 0, t], [1, 0, t], [1, 1, t], [0, 1, t]],
    [[0, 1, b], [0, 1, t], [1, 1, t], [1, 1, b]],
    [[1, 0, b], [1, 0, t], [0, 0, t], [0, 0, b]],
    [[0, 0, b], [0, 0, t], [0, 1, t], [0, 1, b]],
    [[1, 1, b], [1, 1, t], [1, 0, t], [1, 0, b]],
  ];
  return {
    position: faces.flat(2),
    normal: faces.flatMap((f, i) => f.flatMap(() => [0, i === 0 ? 1 : 0, 0])),
    index: faces.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((v) => i * 4 + v)),
  };
}

const TAU = Math.PI * 2;
const px = toWorld;

/** A curved block from angle a0 to a1, radius rIn..rOut, centered on the ring's height, h thick. */
function block(b: Pieces, ring: Ring, a0: number, a1: number, rIn: number, rOut: number, h: number, color: number, alpha: number) {
  b.add(a0, a1, rIn, rOut, ring.y, h, color, alpha, ring);
}

/** A full circle of line segments, just long enough to stay within 0.05px of the true circle. */
function circle(l: Pieces, ring: Ring, r: number, y: number, alpha: number) {
  const steps = Math.max(24, Math.ceil((TAU * r) / Math.sqrt(8 * r * px(0.05))));
  for (let i = 0; i < steps; i++) l.add((TAU * i) / steps, (TAU * (i + 1)) / steps, r, r, y, 0, CYAN, alpha, ring);
}

/** `n` short radial lines around the ring. */
function ticks(l: Pieces, ring: Ring, n: number, r0: number, r1: number, y: number, alpha: number) {
  for (let i = 0; i < n; i++) l.add((TAU * i) / n, (TAU * i) / n, r0, r1, y, 0, CYAN, alpha, ring);
}

/** Long arc made of short contiguous blocks so it curves smoothly. */
function arc(b: Pieces, ring: Ring, a0: number, a1: number, rIn: number, rOut: number, h: number, alpha: number) {
  const steps = Math.max(2, Math.ceil((a1 - a0) / 0.1));
  for (let i = 0; i < steps; i++) {
    block(b, ring, a0 + ((a1 - a0) * i) / steps, a0 + ((a1 - a0) * (i + 1)) / steps, rIn, rOut, h, CYAN, alpha);
  }
}

function buildRing(type: RingType, r: number, ring: Ring, rng: Rng, b: Pieces, l: Pieces) {
  const { y } = ring;
  switch (type) {
    case 1: {
      // Small, thin, 3–4 long segments.
      const n = rng() < 0.5 ? 3 : 4;
      const offset = rng() * TAU;
      for (let i = 0; i < n; i++) {
        const a0 = offset + (TAU * i) / n;
        arc(b, ring, a0, a0 + (TAU / n) * range(rng, 0.55, 0.8), r - px(2), r + px(2), px(3), 0.95);
      }
      break;
    }
    case 2: {
      // Small, thick, many tiny blocks + thin inner line.
      const n = Math.round(range(rng, 48, 72));
      for (let i = 0; i < n; i++) {
        const a0 = (TAU * i) / n;
        block(b, ring, a0, a0 + (TAU / n) * 0.62, r - px(5), r + px(5), px(7), CYAN, 0.95);
      }
      circle(l, ring, r - px(10), y, 0.7);
      break;
    }
    case 3: {
      // Medium, thin, nearly transparent: many fine elements + hairline ticks.
      const n = Math.round(range(rng, 80, 120));
      for (let i = 0; i < n; i++) {
        if (rng() < 0.25) continue;
        const a0 = (TAU * i) / n;
        block(b, ring, a0, a0 + (TAU / n) * range(rng, 0.3, 0.8), r - px(1.5), r + px(1.5), px(2), ICE, 0.35);
      }
      circle(l, ring, r + px(6), y, 0.3);
      ticks(l, ring, 72, r + px(6), r + px(11), y, 0.35);
      break;
    }
    case 4: {
      // Medium, thick blocks with machinery chunks, tick band, occasional magenta segment.
      const n = Math.round(range(rng, 34, 48));
      const magentaAt = rng() < 0.6 ? Math.floor(rng() * n) : -1;
      for (let i = 0; i < n; i++) {
        if (rng() < 0.12) continue;
        const a0 = (TAU * i) / n;
        const chunk = rng() < 0.18;
        const color = i === magentaAt ? MAGENTA : CYAN;
        block(b, ring, a0, a0 + (TAU / n) * (chunk ? 0.9 : 0.7), r - px(chunk ? 10 : 7), r + px(7), px(chunk ? 14 : 9), color, 0.95);
      }
      circle(l, ring, r - px(14), y + px(3), 0.45);
      ticks(l, ring, 120, r - px(14), r - px(18), y + px(3), 0.4);
      break;
    }
    case 5: {
      // Large, 1–3 fine lines around the stream.
      const lines = 1 + Math.floor(rng() * 3);
      for (let i = 0; i < lines; i++) circle(l, ring, r + px(7 * i), y, 0.45 - i * 0.1);
      break;
    }
  }
}

function typeForDiameter(d: number, rng: Rng): RingType {
  if (d > 500) return 5;
  if (d > 230) return pick(rng, [3, 4] as const);
  return pick(rng, [1, 2] as const);
}

/** Depths of a cluster's 2–3 levels, px. */
const levelsOf = (top: number, bottom: number) => {
  const count = bottom - top > 110 ? 3 : 2;
  return Array.from({ length: count }, (_, i) => top + ((bottom - top) * i) / (count - 1));
};

/** Depth of every ring level, top to bottom, px. The intro switches them on in this order. */
export const RING_LEVELS = RING_CLUSTERS.flatMap(([top, bottom]) => levelsOf(top, bottom));

export function buildRingGeometry(seed = 20261024) {
  const rng = seededRandom(seed);
  const blocks = new Pieces();
  const lines = new Pieces();
  let above = 0; // levels in the clusters before this one

  for (const [top, bottom, diameters] of RING_CLUSTERS) {
    const levels = levelsOf(top, bottom);
    const clusterDir = rng() < 0.5 ? 1 : -1;

    // Spread the cluster's rings over its levels, every level gets at least one.
    const sorted = [...diameters];
    for (let i = sorted.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [sorted[i], sorted[j]] = [sorted[j]!, sorted[i]!];
    }
    sorted.forEach((d, i) => {
      const levelIndex = i < levels.length ? i : Math.floor(rng() * levels.length);
      const type = typeForDiameter(d, rng);
      const period = TURN_PERIOD[type] * range(rng, 0.8, 1.2);
      // Neighbouring levels counter-rotate.
      const dir = clusterDir * (levelIndex % 2 === 0 ? 1 : -1);
      const ring = { y: toWorldY(levels[levelIndex]!), spin: (dir * TAU) / period, level: above + levelIndex };
      buildRing(type, toWorld(d / 2), ring, rng, blocks, lines);
    });
    above += levels.length;
  }

  const { position, normal, index } = box();
  return {
    blocks: blocks.geometry(position, normal, index),
    lines: lines.geometry([0, 0, 0, 1, 1, 0], [0, 1, 0, 0, 1, 0]),
  };
}
