import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import {
  addDigit, digitSlice, packDigit, linesOk, loadCard, loadUnit, unitCards, timing,
  WIRE5, wire5Level, wire5Rx, wire5Taps, wire5Tx, SCENES, simulate,
} from '@radiann-kswg/bi-quinary-decimalist-structure';

const digit = [];
for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) for (let cin = 0; cin < 2; cin++) {
  const input = [packDigit(a), packDigit(b), cin];
  const actual = addDigit(...input);
  assert.equal(10 * actual.carry + (actual.code >> 3) * 5 + (actual.code & 7), a + b + cin);
  digit.push([input, Object.values(actual)]);
}
const slices = [];
for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) for (let mode = 0; mode < 32; mode++) {
  const knobs = Array.from({ length: 5 }, (_, i) => (mode >> i) & 1);
  const [cin, mir, inv, ce, lcin] = knobs;
  slices.push([[a, b, ...knobs], Object.values(digitSlice({ a, b, cin, mir, inv, ce, lcin }))]);
}
const check = loadCard('check');
const display = [];
const labels = ['LX_WOOD_n', 'LX_FIRE_n', 'LX_EARTH_n', 'LX_METAL_n', 'LX_WATER_n', 'LY_MOON_n', 'LY_SUN_n'];
for (let value = 0; value < 128; value++) {
  const inputs = Object.fromEntries(labels.map((label, i) => [label, (value >> i) & 1]));
  const nets = check.settle(inputs);
  assert.equal(nets.LFREQ_n, linesOk(value));
  display.push([inputs, nets.LFREQ_n]);
}
const unit = loadUnit(unitCards(2));
const makeWord = (a, b) => Object.fromEntries([a, b].flatMap((n, i) => ['Y', 'X2', 'X1', 'X0'].map(
  (bit, index) => [`B${i}_${bit}`, (n >> (3 - index)) & 1])));
const unitState = {};
const unitSteps = [];
for (const [low, high, rc, load, mir, inv, ce, k] of [
  [0, 0, 0, 1, 0, 0, 1, 0], [1, 0, 1, 0, 0, 0, 1, 0], [1, 0, 1, 0, 0, 0, 1, 0],
  [9, 9, 1, 0, 0, 0, 1, 0], [1, 0, 1, 0, 0, 0, 1, 0], [3, 4, 1, 0, 1, 1, 0, 1],
  [5, 13, 1, 0, 0, 0, 1, 0], [0, 0, 1, 0, 0, 0, 1, 0], [0, 0, 0, 1, 0, 0, 1, 0],
]) {
  const inputs = {
    ...makeWord(low, high), RCIN: rc, LOAD_n: load, MIR: mir, INV: inv, CE: ce, K: k,
    FREQ2_n: 1, FREQ3_n: 1, CLK: 0,
  };
  const nets = unit.tick(inputs, unitState);
  unitSteps.push({ inputs, nets, state: { ...unitState } });
}
const wire = [];
for (let x = 0; x < 8; x++) {
  const level = wire5Level(wire5Tx(x), Array(6).fill(WIRE5.r), WIRE5.rg);
  wire.push([x, level, Object.values(wire5Rx(level, wire5Taps(WIRE5.ladder)))]);
}
const waves = [];
for (const period of [1000, 560]) for (const [name, cycles] of Object.entries(SCENES)) {
  const actual = simulate(cycles, period);
  assert.deepEqual(actual.violations, [], name);
  assert.deepEqual(actual.mismatches, [], name);
  waves.push({ name, cycles, period, edges: actual.edges, mismatches: 0, violations: 0, transitions: actual.transitions });
}
const shortCycles = Object.values(SCENES)[0];
const short = simulate(shortCycles, 125);
assert(short.violations.length > 0);
waves.push({
  name: 'short period', cycles: shortCycles, period: 125, edges: short.edges, mismatches: short.mismatches.length,
  violations: short.violations.length, transitions: short.transitions,
});
const timings = [1, 2, 3, 4].map(count => {
  const { reg, ext } = timing(count);
  return [count, reg.worst.need, ext.worst.need];
});
writeFileSync(process.argv[2], JSON.stringify({ digit, slices, display, unitSteps, wire, waves, timings }));
console.log(`${digit.length} sums, ${slices.length} logic slices, ${display.length} display states, ${waves.length} waveforms`);
