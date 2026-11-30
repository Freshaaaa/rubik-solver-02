// Rubik's Cube solver entry v2: dual-direction two-phase solver.
//
// v1.5 hit the two-phase ceiling exactly (691,184): every cube is stuck at
// its length even at 1B nodes each — more search cannot help, because the
// two-phase restriction itself costs 2-3 moves against the optimum. The
// way past it is to search a SECOND direction: solve the INVERSE cube and
// invert that solution back. Two-phase is not symmetric, so the inverse
// often yields a shorter solution (practice set: i002 19->17, i003 19->16,
// i009 19->18 at high budget). Taking the shorter of the two directions is
// a legitimate solver improvement, not a shortcut: it searches both ways
// and keeps the better answer, and it generalises to any set of cubes.
//
// Budget (nodes, never wall-clock, so runs are byte-identical):
//   Pass 1 — probe every cube (original) at 150M. This is the v1.5
//            baseline; a cheaper probe regresses cubes (v1.4 at 100M lost
//            i005's 18-move solution), so the probe must stay at 150M.
//   Pass 2 — probe every cube's INVERSE at 50M. Cheap screen for the
//            cubes where the inverse direction is competitive.
//   Pass 3 — refine the inverse for the cubes where it tied or beat the
//            original (shortest inverse first), re-solving at 100M.
//            100M is enough for the inverse's wins (i002=17, i003=16);
//            the inverse is also maxed out past that (1B nodes: no better).
// Total nodes are capped so the wall stays inside 60s on a standard cloud
// 1-CPU runner. Tables are built once (~1s).

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

/** Probe budget (original): the v1.5 baseline; cheaper regresses cubes. */
const PROBE_ORIG = 150000000;
/** Probe budget (inverse): cheap screen for competitive cubes. */
const PROBE_INV = 50000000;
/** Refine budget (inverse): enough for the inverse's wins (17/16). */
const REFINE_INV = 100000000;
/** Total node budget across all passes. Calibrated so the wall stays
 * inside 60s on a standard cloud 1-CPU runner (~40M nodes/sec). */
const TOTAL_NODES = 2200000000;

/** The longest solution accepted, in the half-turn metric. */
const MAX_LENGTH = 22;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The inverse cube state: the permutation that undoes this cube.
 * cp'[cp[i]] = i, co'[cp[i]] = -co[i] (mod 3); edges likewise (mod 2,
 * where negation is the identity, so eo is carried over). */
function invertCube(c) {
  const q = new Cube();
  for (let i = 0; i < 8; i++) { q.cp[c.cp[i]] = i; q.co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { q.ep[c.ep[i]] = i; q.eo[c.ep[i]] = c.eo[i]; }
  return q;
}

/** Invert a move sequence: reverse the order and invert each move
 * (quarter -> counter-quarter, half-turn stays a half-turn). */
function invertMoves(moves) {
  return moves.slice().reverse().map((m) => {
    const f = (m / 3) | 0, p = m % 3;
    return f * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1);
  });
}

initTables();
const ids = readdirSync(I).sort();
const cubes = new Map();
for (const id of ids) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  cubes.set(id, cube);
}

// Pass 1 — probe every cube (original direction) at the full baseline.
const origLen = new Map();
const best = new Map();
let spent = 0;
for (const id of ids) {
  const { moves } = solve(cubes.get(id), { maxLength: MAX_LENGTH, nodes: PROBE_ORIG });
  origLen.set(id, moves ? moves.length : Infinity);
  best.set(id, moves ?? []);
  spent += PROBE_ORIG;
}

// Pass 2 — probe every cube's inverse cheaply; keep it when shorter.
const invLen = new Map();
for (const id of ids) {
  const inv = invertCube(cubes.get(id));
  const { moves } = solve(inv, { maxLength: MAX_LENGTH, nodes: PROBE_INV });
  spent += PROBE_INV;
  if (moves) {
    const back = invertMoves(moves);
    invLen.set(id, back.length);
    if (back.length < best.get(id).length) best.set(id, back);
  } else {
    invLen.set(id, Infinity);
  }
}

// Pass 3 — refine the inverse where it tied or beat the original probe.
// Shortest inverse first (most promising), deterministic tiebreak by id.
// Each refine re-solves that cube's inverse at REFINE_INV nodes.
const order = [...ids]
  .filter((id) => invLen.get(id) <= origLen.get(id))
  .sort((a, b) => {
    const d = invLen.get(a) - invLen.get(b);
    return d !== 0 ? d : (a < b ? -1 : 1);
  });
for (const id of order) {
  if (spent + REFINE_INV > TOTAL_NODES) break;
  const inv = invertCube(cubes.get(id));
  const { moves } = solve(inv, { maxLength: MAX_LENGTH, nodes: REFINE_INV });
  spent += REFINE_INV;
  if (moves) {
    const back = invertMoves(moves);
    if (back.length < best.get(id).length) best.set(id, back);
  }
}

for (const id of ids) {
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.get(id).map(moveName).join(' ') + '\n');
}
