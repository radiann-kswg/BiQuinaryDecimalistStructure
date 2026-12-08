// 二桁ユニットを、遅延を入れたデジタル素子で時間軸に動かす（要件 R17）。
//   node model/wave.mjs [クロック周期 ns ...]   既定は 1000 と 560
// 結線は card.json（model/card.mjs の loadUnit）、遅延は model/timing.mjs の保証値の最大（VCC 4.5 V、−40〜85 ℃、CL 50 pF）。
// 遅延は伝搬遅延（transport）: 入力の変化ごとに出力の新しい値を「入力→出力の遅延」のあとに予定し、
// それより後に予定していた同じ出力の変化は取り消す。最大値だけを使うので、途中の一瞬の変化（グリッチ）は消さずに通す。
// 合否:
//   1. 各立ち上がりで、74HC173 の D・G1_n・G2_n と 74HC175 の D が、セットアップの時間より前に変化を終えている
//      （同じ時刻の変化はホールド 0 ns の違反として数える）。クリアの解除からの回復時間（trem）も満たす
//   2. 立ち上がりの直前の値（レジスタ・FAULT・結果 R・最上位の COUT）が、クロック単位のモデル（gates.mjs の unitStep）と一致する
import { loadUnit, unitCards } from './card.mjs';
import { DELAY, SEQ, unit } from './timing.mjs';
import { unitOut, unitStep } from './gates.mjs';
import { packDigit } from './decimal.mjs';

const BITS = ['Y', 'X2', 'X1', 'X0'], BIT = { Y: 3, X2: 2, X1: 1, X0: 0 };
const TIN = 30;  // 立ち上がりから外部入力（B・LOAD_n）が変わるまで。送り手のレジスタの CK→Q ほど

// cycles: 立ち上がりごとの入力 { b: [下位, 上位], load_n, rcin, skew, inject }
//   rcin: 74HC14 の入力（L でリセット）。前の立ち上がりから P/2 で変える
//   skew: B のビットごとの遅れ ns（{ X2: 0, X1: 10 } など）。途中の一瞬の無効符号を作る
//   inject: 前の立ち上がりから TIN でレジスタの中身を書き換える（故障の注入）{ 桁: 符号 }
export function simulate(cycles, P, start = { q: [packDigit(7), packDigit(2)], s: { sync1: 1, run: 1, fault: 1 } }) {
  const { settle, ics } = loadUnit(unitCards(2));
  const fixed = { MIR: 0, INV: 0, CE: 1, K: 0, FREQ2_n: 1, FREQ3_n: 1 };
  const word = c => Object.fromEntries(c.b.flatMap((d, i) => BITS.map(n => [`B${i}_${n}`, (d >> BIT[n]) & 1])));
  const st = { 'c0.U1': start.q[0], 'c1.U1': start.q[1], 'm.U2': start.s.sync1 | (start.s.run << 1) | (start.s.fault << 2) };
  const val = settle({ ...fixed, ...word(cycles[0]), LOAD_n: cycles[0].load_n, RCIN: 1, CLK: 0 }, st);
  const readers = {};
  for (const ic of ics) for (const p of ic.ins) if (p.net) (readers[p.net] ??= []).push({ ic, p });
  const pending = {}, last = {}, released = {};
  const schedule = (net, t, v) => {
    const q = (pending[net] ??= []).filter(e => e.t < t);
    if ((q.at(-1)?.v ?? val[net]) !== v) q.push({ t, v });
    pending[net] = q;
  };
  const read = ic => Object.fromEntries(ic.ins.map(p => [p.name, val[p.net] ?? 0]));
  const result = { violations: [], mismatches: [], slack: {}, edges: 0, toggles: {} };
  const isClock = p => p.attr?.includes('clock');
  const clearOn = ic => ic.model.clear(read(ic));
  const edge = (ic, t) => {
    const v = read(ic), spec = SEQ[ic.part];
    if (ic.model.clear(v)) return;
    for (const p of ic.ins) {
      if (isClock(p) || ic.model.async.includes(p.name) || ['VCC', 'GND'].includes(p.net)) continue;
      const s = t - (last[p.net] ?? -1e9) - spec.setup(p.name), kind = `${ic.part} ${p.name.replace(/\d(?=D)/, '')}`;
      if (!(result.slack[kind]?.s <= s)) result.slack[kind] = { s, at: `${ic.id}.${p.name}（${p.net}）@${t}` };
      if (s < 0) result.violations.push(`${t} ns ${ic.id}.${p.name}（${p.net}）: セットアップ不足 ${s} ns`);
    }
    if (t - (released[ic.id] ?? -1e9) < spec.trem) result.violations.push(`${t} ns ${ic.id}: 解除回復時間 ${t - released[ic.id]} ns < ${spec.trem}`);
    st[ic.id] = ic.model.clock(v, st[ic.id] ?? 0);
    const out = ic.model.out(v, st[ic.id]);
    for (const p of ic.outs) schedule(p.net, t + spec.ckq, out[p.name]);
  };
  const apply = (net, v, t) => {
    if (val[net] === v) return;
    const rising = v === 1;
    val[net] = v;
    last[net] = t;
    result.toggles[net] = (result.toggles[net] ?? 0) + 1;
    for (const { ic, p } of readers[net] ?? []) {
      if (ic.model.clock) {
        if (isClock(p)) { if (rising) edge(ic, t); continue; }
        if (!ic.model.async.includes(p.name)) continue;
        if (clearOn(ic)) { st[ic.id] = 0; const out = ic.model.out(read(ic), 0); for (const o of ic.outs) schedule(o.net, t + SEQ[ic.part].clrq, out[o.name]); }
        else released[ic.id] = t;
        continue;
      }
      const out = ic.model.out(read(ic));
      for (const o of ic.outs) if (!(unit(p.name) && unit(o.name) && unit(p.name) !== unit(o.name)))
        schedule(o.net, t + DELAY[ic.part](p.name, o.name), out[o.name]);
    }
  };
  // 外部入力の予定
  const ext = [];
  cycles.forEach((c, k) => {
    const t0 = k * P;  // 立ち上がり k+1 の前の区間の始まり
    if (k) for (const [n, v] of Object.entries(word(c))) ext.push({ t: t0 + TIN + (c.skew?.[n.split('_')[1]] ?? 0), net: n, v });
    if (k) ext.push({ t: t0 + TIN, net: 'LOAD_n', v: c.load_n });
    ext.push({ t: t0 + P / 2, net: 'RCIN', v: c.rcin ?? 1 });
    if (c.inject) ext.push({ t: t0 + TIN, inject: c.inject });
    ext.push({ t: (k + 1) * P, net: 'CLK', v: 1, clk: true }, { t: (k + 1) * P + P / 2, net: 'CLK', v: 0 });
  });
  // 参照: クロック単位のモデル
  let ref = { q: [...start.q], s: { ...start.s } };
  const T = cycles.length * P + P / 2;
  for (;;) {
    const tp = Math.min(...Object.values(pending).map(q => q[0]?.t ?? Infinity)), te = ext[0]?.t ?? Infinity, t = Math.min(tp, te);
    if (t > T) break;
    // 同じ時刻では、クロックの立ち上がりを最後にする（同時の変化をホールドの違反として拾う）
    if (tp <= te && !(tp === te && !ext[0].clk)) {
      for (const [net, q] of Object.entries(pending)) if (q[0]?.t === t) apply(net, q.shift().v, t);
      continue;
    }
    const e = ext.shift();
    if (e.inject) {
      for (const [i, code] of Object.entries(e.inject)) {
        const ic = ics.find(x => x.id === `c${i}.U1`);
        st[ic.id] = code;
        const out = ic.model.out(read(ic), code);
        for (const o of ic.outs) schedule(o.net, t, out[o.name]);
        ref.q[i] = code;
      }
      continue;
    }
    if (e.clk) {  // 立ち上がりの直前の値を参照と比べ、参照を 1 クロック進める
      const k = e.t / P - 1, c = cycles[k], inp = { b: c.b, load_n: c.load_n, por_n: c.rcin ?? 1 };
      const o = unitOut(ref, inp), got = n => BITS.reduce((a, b) => a | (val[`${n}_${b}`] << BIT[b]), 0);
      const want = { Q0: o.q[0], Q1: o.q[1], R0: o.r[0], R1: o.r[1], C2: o.cout, FAULT: o.fault };
      const have = { Q0: got('Q0'), Q1: got('Q1'), R0: got('R0'), R1: got('R1'), C2: val.C2, FAULT: val.FAULT };
      for (const n of Object.keys(want)) if (want[n] !== have[n]) result.mismatches.push(`E${k + 1}（${e.t} ns）${n}: 期待 ${want[n]}、波形 ${have[n]}`);
      ref = unitStep(ref, inp);
      result.edges++;
    }
    apply(e.net, e.v, t);
  }
  return result;
}

// R17 の項目。b は [下位, 上位] のコンパクト符号。どの場面もリセットから始める
const d2 = n => [packDigit(n % 10), packDigit(Math.floor(n / 10))];
const BAD = 13;  // 1101: 陽で X=5（無効）
const reset = [{ b: d2(0), load_n: 1, rcin: 0 }, { b: d2(0), load_n: 1, rcin: 0 }];  // リセットをかけて、次の区間で解除
const run = (...cs) => [...reset, ...cs];
export const SCENES = {
  'リセットの解除から最初の書込み（E1〜E3）': run({ b: d2(9), load_n: 0 }, { b: d2(9), load_n: 0 }, { b: d2(9), load_n: 0 }, { b: d2(0), load_n: 1 }),
  'E1 で B が無効': run({ b: [BAD, 0], load_n: 0 }, { b: d2(9), load_n: 0 }, { b: d2(9), load_n: 0 }, { b: d2(9), load_n: 0 }),
  '09 + 01 = 10': run({ b: d2(9), load_n: 1 }, { b: d2(9), load_n: 1 }, { b: d2(9), load_n: 0 }, { b: d2(1), load_n: 0 }, { b: d2(0), load_n: 1 }),
  '99 + 01 = 00（COUT が H）': run({ b: d2(99), load_n: 1 }, { b: d2(99), load_n: 1 }, { b: d2(99), load_n: 0 }, { b: d2(1), load_n: 0 }, { b: d2(0), load_n: 1 }),
  ...Object.fromEntries([['下の桁', [BAD, 0]], ['上の桁', [0, BAD]], ['両方', [BAD, BAD]]].flatMap(([w, b]) => [0, 1].flatMap(load_n => [
    [`無効な B（${w}、LOAD_n=${load_n ? 'H' : 'L'}）`, run({ b: d2(12), load_n: 1 }, { b: d2(12), load_n: 1 }, { b: d2(12), load_n: 0 }, { b, load_n }, { b: d2(1), load_n: 0 }, { b: d2(1), load_n: 0 })],
    [`無効な A（${w}、LOAD_n=${load_n ? 'H' : 'L'}）`, run({ b: d2(12), load_n: 1 }, { b: d2(12), load_n: 1 }, { b: d2(12), load_n: 0 },
      { b: d2(1), load_n, inject: Object.fromEntries(b.map((x, i) => [i, x]).filter(([, x]) => x)) }, { b: d2(1), load_n: 0 }, { b: d2(1), load_n: 0 })],
  ]))),
  // B の下位桁を 3（011）から 4（100）へ、X2 を先に上げ X1・X0 を 15 ns 遅らせる（途中で 111 = 無効が 15 ns 立つ）
  '3→4 の途中の無効符号': run({ b: d2(3), load_n: 1 }, { b: d2(3), load_n: 1 }, { b: d2(3), load_n: 1 }, { b: d2(4), load_n: 1, skew: { X1: 15, X0: 15 } },
    { b: d2(4), load_n: 0 }, { b: d2(0), load_n: 1 }),
  // 五行の和の繰り上がり C5 と COUT が途中で動く足し算（4+4、49+51 など）を続けて書く
  'C5・COUT の途中の変化': run({ b: d2(44), load_n: 1 }, { b: d2(44), load_n: 1 }, { b: d2(44), load_n: 0 }, { b: d2(55), load_n: 0 }, { b: d2(1), load_n: 0 },
    { b: d2(49), load_n: 0 }, { b: d2(51), load_n: 0 }, { b: d2(0), load_n: 1 }),
};

if (process.argv[1]?.endsWith('wave.mjs')) {
  const periods = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [1000, 560];
  let bad = 0;
  for (const P of periods) {
    console.log(`クロック周期 ${P} ns`);
    const slack = {};
    for (const [name, cs] of Object.entries(SCENES)) {
      const r = simulate(cs, P);
      const ok = !r.violations.length && !r.mismatches.length;
      bad += ok ? 0 : 1;
      console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name}: 立ち上がり ${r.edges} 回`);
      for (const m of [...r.violations, ...r.mismatches].slice(0, 6)) console.log(`      ${m}`);
      if (/途中/.test(name)) console.log(`      変化の回数: ${['BAD0', 'WINH', 'FAULT', 'C1', 'C2'].map(n => `${n} ${r.toggles[n] ?? 0}`).join('、')}`);
      for (const [k, v] of Object.entries(r.slack)) if (!(slack[k]?.s <= v.s)) slack[k] = v;
    }
    console.log(`  セットアップの余裕の最小: ${Object.entries(slack).map(([k, v]) => `${k} ${v.s} ns（${v.at}）`).join('、')}`);
  }
  process.exit(bad ? 1 : 0);
}
