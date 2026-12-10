// カード単位の照合。hw/cards/<card>/card.json の結線を IC の動作モデルでつないで評価し（card.mjs）、
// ゲート単位のモデル（gates.mjs）と全状態・全入力で比べる。
import assert from 'node:assert/strict';
import { loadCard, loadUnit, unitCards } from './card.mjs';
import { cellOut, commonOut, commonStep, digitSlice, hc173, linesOk, unitOut, unitStep } from './gates.mjs';

const bit = (v, i) => (v >> i) & 1;
const code = (net, p) => (net[`${p}Y`] << 3) | (net[`${p}X2`] << 2) | (net[`${p}X1`] << 1) | net[`${p}X0`];
const codeIn = (p, c) => ({ [`${p}Y`]: bit(c, 3), [`${p}X2`]: bit(c, 2), [`${p}X1`]: bit(c, 1), [`${p}X0`]: bit(c, 0) });
const LINES = ['LX_WOOD_n', 'LX_FIRE_n', 'LX_EARTH_n', 'LX_METAL_n', 'LX_WATER_n', 'LY_MOON_n', 'LY_SUN_n'];
const lines = (net, p = '') => LINES.reduce((r, n, i) => r | (net[p + n] << i), 0);
const fromFF = q => ({ sync1: bit(q, 0), run: bit(q, 1), fault: bit(q, 2) });  // 74HC175 の 1Q・2Q・3Q
const toFF = s => s.sync1 | (s.run << 1) | (s.fault << 2);

export function verifyCards() {
  let n = 0;
  { // digit: 全入力 8192 通り
    const { settle } = loadCard('digit');
    for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) for (let c = 0; c < 32; c++) {
      const [cin, k, mir, inv, ce] = [4, 3, 2, 1, 0].map(i => bit(c, i));
      const net = settle({ ...codeIn('A_', a), ...codeIn('B_', b), CIN: cin, K: k, MIR: mir, INV: inv, CE: ce });
      const g = digitSlice({ a, b, cin, mir, inv, ce, lcin: k & (1 ^ ce) });
      assert.deepEqual([code(net, 'R_'), net.COUT, net.PAR, net.BAD, net.C5],
        [g.code, g.cout, g.parity, bit(b, 2) & (bit(b, 1) | bit(b, 0)), g.c5]);
      n++;
    }
  }
  { // cell: 状態 16 × 入力 256（D・LOAD_n・WINH・CLR・BAD）
    const { tick } = loadCard('cell');
    for (let q = 0; q < 16; q++) for (let i = 0; i < 256; i++) {
      const d = i & 15, [load_n, winh, clr, bad] = [4, 5, 6, 7].map(k => bit(i, k));
      const inp = { ...codeIn('D_', d), LOAD_n: load_n, WINH: winh, CLR: clr, BAD: bad, CLK: 0 }, st = { '.U1': q };
      const q0 = clr ? 0 : q, m = cellOut(q0, bad), net = tick(inp, st);
      assert.deepEqual([code(net, 'Q_'), lines(net), net.FREQ_n], [q0, m.lines_n, m.freq_n]);
      assert.equal(st['.U1'], hc173(q, d, load_n, winh, clr));
      n++;
    }
  }
  { // common: 状態 8 × 入力 32（FREQ0_n〜FREQ3_n・リセットの入力）
    const { settle, tick } = loadCard('common');
    for (let q = 0; q < 8; q++) for (let i = 0; i < 32; i++) {
      const f = [0, 1, 2, 3].map(k => bit(i, k)), por_n = bit(i, 4);
      const inp = { FREQ0_n: f[0], FREQ1_n: f[1], FREQ2_n: f[2], FREQ3_n: f[3], RCIN: por_n }, st = { '.U2': q };
      const s0 = por_n ? fromFF(q) : fromFF(0), m = commonOut(s0, f), net = tick(inp, st);
      assert.deepEqual([net.WINH, net.CLR, net.FAULT, net.RUN, net.POR_n], [m.winh, m.clr, m.fault, s0.run, por_n]);
      assert.equal(st['.U2'], toFF(commonStep(s0, f, por_n)));
      n++;
    }
    const open = settle({ RCIN: 1 }, { '.U2': 3 });  // FREQ の線が外れたら、プルダウンで停止の要求になる
    assert.deepEqual([open.WINH, open.CLK], [1, 0]);
  }
  { // check: 2+5 線の全 128 状態
    const { settle } = loadCard('check');
    for (let x = 0; x < 128; x++) {
      const net = settle(Object.fromEntries(LINES.map((l, i) => [l, bit(x, i)])));
      assert.equal(net.LFREQ_n, linesOk(x));
      n++;
    }
  }
  // 一桁ユニット: digit・cell を桁の数だけ、common を 1 枚つなぐ
  const unit = digits => loadUnit(unitCards(digits));
  const runUnit = (digits, states, inputs) => {
    const { tick } = unit(digits), idx = [...Array(digits).keys()];
    const spare = Object.fromEntries([0, 1, 2, 3].filter(i => i >= digits).map(i => [`FREQ${i}_n`, 1]));  // 使わない入力は VCC へ
    for (const state of states) for (const input of inputs) {
      const inp = { ...spare, ...Object.assign({}, ...idx.map(i => codeIn(`B${i}_`, input.b[i]))),
        LOAD_n: input.load_n, MIR: input.mir, INV: input.inv, CE: input.ce, K: input.k, RCIN: input.por_n };
      const st = { 'm.U2': toFF(state.s), ...Object.fromEntries(idx.map(i => [`c${i}.U1`, state.q[i]])) };
      const o = unitOut(state, input), net = tick(inp, st);
      assert.deepEqual([idx.map(i => code(net, `Q${i}_`)), idx.map(i => code(net, `R${i}_`)), idx.map(i => lines(net, `L${i}_`)), net.WINH, net.CLR, net.FAULT, net[`C${digits}`]],
        [o.q, o.r, o.lines_n, o.winh, o.clr, o.fault, o.cout]);
      const m = unitStep(state, input);
      assert.deepEqual([idx.map(i => st[`c${i}.U1`]), st['m.U2']], [m.q, toFF(m.s)]);
      n++;
    }
  };
  const ctl = (b, c) => ({ b, load_n: bit(c, 0), mir: bit(c, 1), inv: bit(c, 2), ce: bit(c, 3), k: bit(c, 4), por_n: bit(c, 5) });
  const range = k => [...Array(k).keys()];
  // カードごとの照合は上で全数。ここはカード間の結線の照合なので、入力を間引く（歩幅は入力の数と互いに素）
  // 一桁: 状態 128（符号 16 × 共通部 8）の全部 × 入力 1024（B 16 × 制御 64）から 5 つおき
  runUnit(1, range(128).map(i => ({ q: [i & 15], s: fromFF(i >> 4) })), range(1024).filter(i => i % 5 === 0).map(i => ctl([i & 15], i >> 4)));
  // 二桁: 状態 2048 から 61 おき × 入力 16384 から 67 おき
  runUnit(2, range(2048).filter(i => i % 61 === 0).map(i => ({ q: [i & 15, (i >> 4) & 15], s: fromFF(i >> 8) })),
    range(16384).filter(i => i % 67 === 0).map(i => ctl([i & 15, (i >> 4) & 15], i >> 8)));

  { // D14: 受け側の check を common の空いている FREQ2_n につないだ二桁ユニット
    const { tick } = loadUnit([
      ...unitCards(2),
      { card: 'check', name: 'receiver', nets: { ...Object.fromEntries(LINES.map(line => [line, line])), LFREQ_n: 'FREQ2_n' } },
    ]);
    const valid = {
      ...Object.fromEntries(LINES.map(line => [line, 1])), LX_WOOD_n: 0, LY_MOON_n: 0,
      ...codeIn('B0_', 2), ...codeIn('B1_', 1), LOAD_n: 0, MIR: 0, INV: 0, CE: 1, K: 0, FREQ3_n: 1, RCIN: 1,
    };
    const st = { 'm.U2': toFF({ sync1: 1, run: 1, fault: 0 }), 'c0.U1': 1, 'c1.U1': 2 };
    const registers = () => [st['c0.U1'], st['c1.U1']];
    const clock = inputs => { n++; return tick(inputs, st); };

    assert.throws(() => clock({ ...valid, LY_MOON_n: 1, FREQ2_n: 1 }), /FREQ2_n: 外部入力と .* が同時に駆動する/);
    const before = clock({ ...valid, LY_MOON_n: 1 }); // 陰陽が両方 H。A/B の符号は有効なまま
    assert.deepEqual([before.FREQ0_n, before.FREQ1_n, before.FREQ2_n, before.WINH, before.FAULT], [1, 1, 0, 1, 0]);
    assert.deepEqual(registers(), [1, 2], '2+5 線が異常になった立ち上がりで全桁を保持する');
    assert.equal(fromFF(st['m.U2']).fault, 1, '同じ立ち上がりで FAULT を取り込む');

    const restored = clock(valid);
    assert.deepEqual([restored.FREQ2_n, restored.WINH, restored.FAULT], [1, 1, 1]);
    assert.deepEqual(registers(), [1, 2], '2+5 線が正常に戻っても全桁を保持する');
    assert.equal(fromFF(st['m.U2']).fault, 1, '2+5 線が正常に戻った立ち上がりでも FAULT を保持する');

    clock({ ...valid, RCIN: 0 });
    assert.deepEqual([st['m.U2'], ...registers()], [0, 0, 0], 'リセットで FAULT と全桁をクリアする');
    for (let edge = 1; edge <= 2; edge++) {
      clock(valid);
      assert.deepEqual(registers(), [0, 0], `E${edge} は書き込まない`);
    }
    clock(valid);
    assert.deepEqual(registers(), [2, 1], 'E3 で二桁を書き込む');
    assert.equal(fromFF(st['m.U2']).fault, 0);
  }
  return `${n} card-level cases (digit, cell, common, check, one- and two-digit units)`;
}
