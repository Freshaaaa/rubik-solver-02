import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Cube } from './cube.mjs';
const KIT = '/home/hatch/workspace/makefun/rubik-kit/rubiks-cube-solver-01-run-20261129-kit/practice/input';
const PARS = { i001: 14, i002: 15, i003: 14, i004: 14, i005: 16, i006: 14, i007: 14, i008: 15, i009: 16, i010: 15 };
const t0 = Date.now();
const r = spawnSync('node', ['main.ts'], {
  env: { ...process.env, MAKEFUN_INPUT_DIR: KIT, MAKEFUN_OUTPUT_DIR: '/tmp/rubik-v2-out' },
  encoding: 'utf8',
});
if (r.status !== 0) { console.error('main.ts failed:', r.stderr); process.exit(1); }
const wall = Date.now() - t0;
const lens = [];
let total = 0;
for (const id of Object.keys(PARS).sort()) {
  const text = readFileSync(`/tmp/rubik-v2-out/${id}/solution.txt`, 'utf8').trim();
  const len = text === '' ? 0 : text.split(/\s+/).length;
  lens.push(len);
  const cube = Cube.fromFacelets(readFileSync(`${KIT}/${id}/cube.txt`, 'utf8').trim());
  const moves = text.split(/\s+/).filter(Boolean);
  const ok = cube.clone().apply(moves.map(tok => {
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    return 'URFDLB'.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2);
  })).isSolved();
  total += ok ? 200 + 800 * Math.min(1, PARS[id] / len) ** 2 : 0;
  console.log(id, 'len', len, 'ok', ok, ':', text);
}
console.log('lengths:', lens.join(' '));
console.log('V2 TOTAL SCORE:', Math.round(total * 1000 / 10), 'wall:', wall, 'ms');
