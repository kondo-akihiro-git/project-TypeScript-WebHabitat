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
  palettes: Palette[];
  draw(ctx: CanvasRenderingContext2D, segs: Seg[], st: DrawState, pal: Palette, scale: number): void;
  drawFood?(ctx: CanvasRenderingContext2D, p: Pt, size: number, left: number): void;
}
