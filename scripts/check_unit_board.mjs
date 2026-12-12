#!/usr/bin/env node
// 一桁ユニットの試作基板（hw/boards/digit-unit/card.json）のデジタルの部分を、
// 3 カードをつないだ一桁ユニット（model/card.mjs の unitCards(1)）と立ち上がりごとに照合する。
// 手動ステップの RC、入口、スイッチの接点は対象の外（クロックと入力の値は外から与える）。
import { readFileSync } from 'node:fs';
import { loadUnit, unitCards } from '../model/card.mjs';

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const board = read('../hw/boards/digit-unit/card.json');
const outer = Object.fromEntries(['digit', 'cell', 'common'].map(c => [c, new Set(read(`../hw/cards/${c}/card.json`).connector.signals)]));
const ref = loadUnit(unitCards(1)), dut = loadUnit([{ card: board }]);

// unitCards(1) のネット名 → 基板のネット名
const toBoard = n => {
  let m;
  if ((m = /^([QRB])0_(.+)$/.exec(n))) return `${m[1]}_${m[2]}`;
  if (n === 'C1') return 'COUT';
  if (n === 'BAD0') return 'BAD';
  if (n === 'RCIN') return 'CM_RCIN';
  if ((m = /^L0_(.+)$/.exec(n))) return m[1];
  if ((m = /^d0\.(.+)$/.exec(n))) return outer.digit.has(m[1]) ? m[1] : 'DG_' + m[1];
  if ((m = /^c0\.(.+)$/.exec(n))) return outer.cell.has(m[1]) ? m[1] : 'CL_' + m[1];
  if ((m = /^m\.(.+)$/.exec(n))) return outer.common.has(m[1]) ? m[1] : 'CM_' + m[1];
  return n;
};
let seed = 20261212;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const IN = ['B0_Y', 'B0_X2', 'B0_X1', 'B0_X0', 'K', 'MIR', 'INV', 'CE', 'LOAD_n'];
const sr = {}, sd = {};
let ticks = 0, nets = 0, faults = 0, resets = 0;
for (let i = 0; i < 200000; i++) {
  const a = { FREQ1_n: 1, FREQ2_n: 1, FREQ3_n: 1, RCIN: rnd() < 0.02 ? 0 : 1 };
  for (const n of IN) a[n] = rnd() < 0.5 ? 1 : 0;
  if (rnd() < 0.9 && a.B0_X2 && (a.B0_X1 || a.B0_X0)) a.B0_X2 = 0;  // 無効な B は 1 割だけ残す
  if (rnd() < 0.01) a.FREQ2_n = 0;                                    // ジャンパを外したとき
  const b = { STEP_RC: 1 };
  for (const [n, v] of Object.entries(a)) b[toBoard(n)] = v;
  const x = ref.tick(a, sr), y = dut.tick(b, sd);
  for (const [n, v] of Object.entries(x)) {
    const got = y[toBoard(n)];
    if (got !== v) { console.error(`立ち上がり ${i}: ${n} = ${v}、基板の ${toBoard(n)} = ${got}`); process.exit(1); }
    nets++;
  }
  ticks++; faults += x.FAULT; resets += 1 - a.RCIN;
}
if (!faults || !resets || faults === ticks) throw new Error('場面が偏っている');
console.log(`digit-unit: 立ち上がり ${ticks} 回、ネットの比較 ${nets} 回が一致（FAULT が H の回 ${faults}、リセットの回 ${resets}）`);
