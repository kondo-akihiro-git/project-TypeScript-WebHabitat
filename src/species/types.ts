import type { Pt } from '../shared/types';

/** One body segment as laid out for drawing (viewport-independent, document coords). */
export interface Seg { x: number; y: number; nx: number; ny: number; tx: number; ty: number; r: number; lift: number; pen: number; gx: number; gy: number }

export interface Palette { id: string; name: string; body: string; line: string; dark: string; premium: boolean }

export interface DrawState {
  t: number; eye: number;            // eye openness 0..1
  look: { x: number; y: number };
  ant: number[];                     // antenna angles
  walk: number; phase: number;       // gait amount, gait phase
  eating: number;                    // 0..1 mouth motion
  wow?: number;                      // 0..1 surprised/delighted burst
  inv?: number;                      // lying on its back: 0 = upright .. 1 = upside down (legs in the air)
  turn?: number;                     // turning on the spot: 0 = facing along the surface .. PI/2 = facing the viewer (rotation about the vertical axis)
}

/**
 * A species = body plan + gait + drawing. The engine (Creature) is a generic chain of segments that crawls along
 * element perimeters; new animals plug in here (e.g. a snail is a 1-2 segment chain with a shell drawn on top).
 */
export interface SpeciesDef {
  id: string; name: string; premium: boolean;
  radii: number[];          // per segment, head first, at size "m"
  spacing: number;          // segment spacing at size "m"
  speed: [number, number];  // crawl speed range px/s at size "m"
  gait: { wave: number; lift: number; pulse: number; freq: number };
  /** Optional: an animal that walks a bit, stops for a while, walks again, and turns on the spot (not by folding its body). */
  motion?: { rest: [number, number]; longRest: [number, number]; longRestP: number; step: [number, number]; turnTime: number };
  /** Optional: how it struggles when it has fallen onto its back (seconds of trying, number of tries, sway in radians, hop when it finally flips over) and how tall it stands (in scale units; default twice the biggest radius). */
  tumble?: { time: [number, number]; tries: number; rock: number; hop: number };
  height?: number;
  /** Optional: a hard body (wing-cases): nothing lifts it off the surface (no curl / rearing / hop), it only steps, tilts and turns. */
  rigid?: boolean;
  /** Optional: does a point (x, y) touch the body as drawn? Default: any body ring. `turn` is the on-the-spot turning angle. */
  hit?(segs: Seg[], x: number, y: number, scale: number, turn: number): boolean;
  palettes: Palette[];
  draw(ctx: CanvasRenderingContext2D, segs: Seg[], st: DrawState, pal: Palette, scale: number): void;
  drawFood?(ctx: CanvasRenderingContext2D, p: Pt, size: number, left: number): void;
}
