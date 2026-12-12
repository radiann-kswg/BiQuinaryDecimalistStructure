// 二桁ユニットを、遅延を入れたデジタル素子で時間軸に動かす（要件 R17）。
//   node model/wave.mjs [クロック周期 ns ...]   既定は 1000 と 560
// 結線は card.json（model/card.mjs の loadUnit）、遅延は model/timing.mjs の保証値の最大（VCC 4.5 V、−40〜85 ℃、CL 50 pF）。
// 組合せ回路は同時刻の入力をまとめて評価し、変化した出力だけを各経路の遅延後に反映する。
// CLK の立ち上がりの時刻に到着した変化も記録し、セットアップ、ホールド、CLR の最小幅と解除回復時間を検査する。
// 捕捉前の R/COUT と、伝搬遅延経過後の Q/FAULT をクロック単位のモデルと照合する。
import { loadUnit, unitCards } from './card.mjs';
import { DELAY, SEQ, unit } from './propagation.mjs';
import { unitOut, unitStep } from './gates.mjs';
import { packDigit } from './decimal.mjs';

const BITS = ['Y', 'X2', 'X1', 'X0'], BIT = { Y: 3, X2: 2, X1: 1, X0: 0 };
const TIN = 30;  // 立ち上がりから外部入力（B・LOAD_n）が変わるまで。送り手のレジスタの CK→Q ほど
const CAPTURE_DELAY = Math.max(...Object.values(SEQ).map(s => s.ckq));
const isClock = p => p.attr?.includes('clock');

// 初期状態を settle で決め、以降は各 IC の入力変化から出力の変化を予約する。
function waveEngine(ics, val, st) {
  const initial = { ...val }, transitions = {};
  const readers = {};
  for (const ic of ics) for (const p of ic.ins) if (p.net) (readers[p.net] ??= []).push({ ic, p });
  const pending = {};
  const schedule = (net, t, v) => {
    const q = (pending[net] ??= []).filter(e => e.t < t);
    if ((q.at(-1)?.v ?? val[net]) !== v) q.push({ t, v });
    pending[net] = q;
  };
  const read = ic => Object.fromEntries(ic.ins.map(p => [p.name, val[p.net] ?? 0]));
  const drive = (ic, t, out) => {
    for (const p of ic.outs) schedule(p.net, t, out[p.name]);
  };
  const apply = (events, t) => {
    const updates = new Map(events.map(({ net, v }) => [net, v]));
    const affected = new Map();
    for (const [net, v] of updates) {
      if (val[net] === v) continue;
      for (const { ic, p } of readers[net] ?? []) {
        if (!affected.has(ic)) affected.set(ic, { before: read(ic), pins: [] });
        affected.get(ic).pins.push(p);
      }
    }
    for (const [net, v] of updates) {
      if (val[net] === v) continue;
      val[net] = v;
      (transitions[net] ??= []).push({ t, v });
    }
    for (const [ic, { before, pins }] of affected) {
      const now = read(ic);
      if (ic.model.clock) {
        const spec = SEQ[ic.part];
        if (!ic.model.clear(before) && ic.model.clear(now)) {
          st[ic.id] = 0;
          drive(ic, t + spec.clrq, ic.model.out(now, 0));
        } else if (pins.some(p => isClock(p) && now[p.name]) && !ic.model.clear(now)) {
          st[ic.id] = ic.model.clock(now, st[ic.id] ?? 0);
          drive(ic, t + spec.ckq, ic.model.out(now, st[ic.id]));
        }
        continue;
      }
      const oldOut = ic.model.out(before), newOut = ic.model.out(now);
      for (const o of ic.outs) {
        if (oldOut[o.name] === newOut[o.name]) continue;
        const paths = pins.filter(p => !(unit(p.name) && unit(o.name) && unit(p.name) !== unit(o.name)));
        const delay = Math.max(...paths.map(p => DELAY[ic.part](p.name, o.name)));
        if (!Number.isFinite(delay)) throw new Error(`${ic.id}.${o.name}: 遅延の定義がない`);
        schedule(o.net, t + delay, newOut[o.name]);
      }
    }
  };
  const nextTime = () => Math.min(...Object.values(pending).map(q => q[0]?.t ?? Infinity));
  const due = t => {
    const events = [];
    for (const [net, q] of Object.entries(pending)) if (q[0]?.t === t) events.push({ net, v: q.shift().v });
    return events;
  };
  return { initial, transitions, drive, read, apply, nextTime, due };
}

// 表示段などのカード群に端子変化を時刻順に与える。遅延は 50 pF 欄。
// 同時に変わる入力は一度に渡す。CLK はデータが整定した別の時刻に与える。
export function cardWave(circuit, inputs, state = {}) {
  const st = { ...state }, val = circuit.settle(inputs, st);
  const { initial, transitions, apply, nextTime, due } = waveEngine(circuit.ics, val, st);
  let time = -1;
  function advance(t, changes = {}) {
    if (!Number.isFinite(t) || t < 0 || t <= time) throw new RangeError('時刻は非負、昇順で指定する');
    const events = Object.entries(changes).map(([net, v]) => {
      if (!Object.hasOwn(inputs, net) || (v !== 0 && v !== 1)) throw new RangeError('端子または値が不正: ' + net);
      return { net, v };
    });
    for (let k = nextTime(); k < t; k = nextTime()) apply(due(k), k);
    apply([...events, ...due(t)], t);
    time = t;
    return { ...val };
  }
  return { initial, transitions, advance };
}

// cycles: 立ち上がりごとの入力 { b: [下位, 上位], load_n, rcin, skew, inject, probe }
//   rcin: 74HC14 の入力（L でリセット）。前の立ち上がりから P/2 で変える
//   skew: B のビットごとの遅れ ns（{ X2: 0, X1: 10 } など）。途中の一瞬の無効符号を作る
//   inject: 前の立ち上がりから TIN でレジスタの中身を書き換える（故障の注入）{ 桁: 符号 }
export function simulate(cycles, P, start = { q: [packDigit(7), packDigit(2)], s: { sync1: 1, run: 1, fault: 1 } }) {
  if (!Number.isSafeInteger(P) || P <= 0) throw new RangeError('周期は正の整数 ns で指定する');
  const { settle, ics } = loadUnit(unitCards(2));
  const fixed = { MIR: 0, INV: 0, CE: 1, K: 0, FREQ2_n: 1, FREQ3_n: 1 };
  const word = c => Object.fromEntries(c.b.flatMap((d, i) => BITS.map(n => [`B${i}_${n}`, (d >> BIT[n]) & 1])));
  const st = { 'c0.U1': start.q[0], 'c1.U1': start.q[1], 'm.U2': start.s.sync1 | (start.s.run << 1) | (start.s.fault << 2) };
  const val = settle({ ...fixed, ...word(cycles[0]), LOAD_n: cycles[0].load_n, RCIN: 1, CLK: 0 }, st);
  const result = { violations: [], mismatches: [], slack: {}, clearPulses: {}, edges: 0, observations: {} };
  const { initial, transitions, read, drive, apply, nextTime, due } = waveEngine(ics, val, st);
  // 外部入力の予定
  const ext = [];
  cycles.forEach((c, k) => {
    const t0 = k * P;  // 立ち上がり k+1 の前の区間の始まり
    if (k) for (const [n, v] of Object.entries(word(c))) ext.push({ t: t0 + TIN + (c.skew?.[n.split('_')[1]] ?? 0), net: n, v });
    if (k) ext.push({ t: t0 + TIN, net: 'LOAD_n', v: c.load_n });
    ext.push({ t: t0 + P / 2, net: 'RCIN', v: c.rcin ?? 1 });
    if (c.inject) ext.push({ t: t0 + TIN, inject: c.inject });
    ext.push({ t: (k + 1) * P, net: 'CLK', v: 1, cycle: k }, { t: (k + 1) * P + P / 2, net: 'CLK', v: 0 });
  });
  ext.sort((a, b) => a.t - b.t);
  // 同時刻の入力・伝搬出力を適用したあとで、CLK の立ち上がりを取り込む。
  let ref = { q: [...start.q], s: { ...start.s } };
  const edges = [];
  const T = cycles.length * P + Math.max(P / 2, CAPTURE_DELAY);
  for (;;) {
    const tp = nextTime(), te = ext[0]?.t ?? Infinity, t = Math.min(tp, te);
    if (t > T) break;
    const events = [];
    let clock;
    while (ext[0]?.t === t) {
      const e = ext.shift();
      if (e.inject) {
        const q = [...ref.q];
        for (const [i, code] of Object.entries(e.inject)) {
          const ic = ics.find(x => x.id === `c${i}.U1`);
          st[ic.id] = code;
          drive(ic, t, ic.model.out(read(ic), code));
          q[i] = code;
        }
        ref = { ...ref, q };
      } else if (e.cycle !== undefined) {
        clock = e;
      } else {
        events.push(e);
      }
    }
    apply([...events, ...due(t)], t);
    if (clock) {
      const c = cycles[clock.cycle], inp = { b: c.b, load_n: c.load_n, por_n: c.rcin ?? 1 };
      const before = unitOut(ref, inp);
      ref = unitStep(ref, inp);
      edges.push({ t, before, after: ref });
      apply([clock], t);
    }
  }

  const changes = net => transitions[net] ?? [];
  const at = (net, t) => changes(net).findLast(e => e.t <= t)?.v ?? initial[net];
  const codeAt = (net, t) => BITS.reduce((code, b) => code | (at(`${net}_${b}`, t) << BIT[b]), 0);
  for (const [index, { t, before, after }] of edges.entries()) {
    const label = `立ち上がり ${index + 1}（${t} ns）`;
    const observed = [
      ['捕捉前 Q0', codeAt('Q0', t), before.q[0]], ['捕捉前 Q1', codeAt('Q1', t), before.q[1]],
      ['捕捉前 FAULT', at('FAULT', t), before.fault], ['R0', codeAt('R0', t), before.r[0]],
      ['R1', codeAt('R1', t), before.r[1]], ['COUT', at('C2', t), before.cout],
      ['捕捉後 Q0', codeAt('Q0', t + SEQ['74x173'].ckq), after.q[0]],
      ['捕捉後 Q1', codeAt('Q1', t + SEQ['74x173'].ckq), after.q[1]],
      ['捕捉後 FAULT', at('FAULT', t + SEQ['74x175'].ckq), after.s.fault],
    ];
    for (const [net, value, expected] of observed) {
      if (value !== expected) result.mismatches.push(`${label} ${net}: 期待 ${expected}、波形 ${value}`);
    }
  }
  result.edges = edges.length;
  for (const ic of ics.filter(ic => ic.model.clock)) {
    const spec = SEQ[ic.part], clear = ic.ins.find(p => ic.model.async.includes(p.name) && p.name.includes('CLR'));
    const asserted = v => ic.model.clear({ [clear.name]: v });
    let clearStart = asserted(initial[clear.net]) ? 0 : null;
    const pulses = [];
    for (const { t, v } of changes(clear.net)) {
      if (asserted(v)) clearStart = t;
      else if (clearStart !== null) {
        pulses.push({ from: clearStart, to: t, width: t - clearStart });
        if (t - clearStart < spec.clearWidth) result.violations.push(`${ic.id}.${clear.name}: パルス幅 ${t - clearStart} ns < ${spec.clearWidth} ns`);
        clearStart = null;
      }
    }
    result.clearPulses[ic.id] = pulses;
    const pins = ic.ins.filter(p => !isClock(p) && !ic.model.async.includes(p.name) && !['VCC', 'GND'].includes(p.net));
    for (const { t } of edges) {
      const released = changes(clear.net).findLast(e => e.t <= t && !asserted(e.v));
      if (!asserted(at(clear.net, t)) && released && t - released.t < spec.trem)
        result.violations.push(`${t} ns ${ic.id}.${clear.name}: 解除回復時間 ${t - released.t} ns < ${spec.trem} ns`);
      for (const p of pins) {
        const before = changes(p.net).findLast(e => e.t <= t);
        const after = changes(p.net).find(e => e.t >= t);
        if (before) {
          const s = t - before.t - spec.setup(p.name), kind = `${ic.part} ${p.name.replace(/\d(?=D)/, '')}`;
          if (!(result.slack[kind]?.s <= s)) result.slack[kind] = { s, at: `${ic.id}.${p.name}（${p.net}）@${t}` };
          if (s < 0) result.violations.push(`${t} ns ${ic.id}.${p.name}（${p.net}）: セットアップ不足 ${s} ns`);
        }
        if (after && (after.t === t || after.t - t < spec.hold))
          result.violations.push(`${t} ns ${ic.id}.${p.name}（${p.net}）: ホールド窓内で ${after.t} ns に変化`);
      }
    }
  }
  if (P / 2 < Math.max(...Object.values(SEQ).map(s => s.clockWidth)))
    result.violations.push(`CLK の H/L 幅 ${P / 2} ns: 最小パルス幅不足`);

  for (const [index, c] of cycles.entries()) {
    if (!c.probe) continue;
    const from = index * P, to = (index + 1) * P;
    const nets = c.probe === 'invalid' ? ['BAD0', 'WINH'] : ['d0.C5', 'C1', 'C2'];
    for (const net of nets) {
      const pulse = changes(net).filter(e => from < e.t && e.t < to);
      if (at(net, from) !== 0 || pulse.length < 2 || pulse[0].v !== 1 || pulse.at(-1).v !== 0 || at(net, to) !== 0)
        result.mismatches.push(`${net}: ${from}〜${to} ns に L→H→L の過渡を観測できない`);
      result.observations[net] = pulse;
    }
    if (at('FAULT', from) !== 0 || changes('FAULT').some(e => e.t >= from && e.v === 1))
      result.mismatches.push('過渡から試験終了までに FAULT が H になった');
  }
  result.transitions = transitions;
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
  '3→4 の途中の無効符号': run({ b: d2(3), load_n: 1 }, { b: d2(3), load_n: 1 }, { b: d2(3), load_n: 1 }, { b: d2(4), load_n: 1, skew: { X1: 15, X0: 15 }, probe: 'invalid' },
    { b: d2(4), load_n: 0 }, { b: d2(0), load_n: 1 }),
  // A=97 を保持して B=02→01 と変える途中で B=03 を作る。繰上がりは一時 H となり、最終結果の 98 では L に戻る。
  'C5・COUT の途中の変化': run({ b: d2(97), load_n: 1 }, { b: d2(97), load_n: 1 }, { b: d2(97), load_n: 0 },
    { b: d2(2), load_n: 1 }, { b: d2(1), load_n: 0, skew: { X1: 50 }, probe: 'carry' }, { b: d2(0), load_n: 1 }),
};

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('wave.mjs')) {
  const args = process.argv.slice(2);
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    console.log('使い方: node model/wave.mjs [クロック周期 ns ...]（既定 1000、560）');
    process.exit(0);
  }
  const periods = args.length ? args.map(Number) : [1000, 560];
  if (periods.some(p => !Number.isSafeInteger(p) || p <= 0)) {
    console.error('クロック周期は正の整数 ns で指定する');
    process.exit(2);
  }
  let bad = 0;
  for (const P of periods) {
    console.log(`クロック周期 ${P} ns`);
    const slack = {}, widths = {};
    for (const [name, cs] of Object.entries(SCENES)) {
      const r = simulate(cs, P);
      const ok = !r.violations.length && !r.mismatches.length;
      bad += ok ? 0 : 1;
      console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name}: 立ち上がり ${r.edges} 回`);
      for (const m of [...r.violations, ...r.mismatches].slice(0, 6)) console.log(`      ${m}`);
      for (const [net, trace] of Object.entries(r.observations)) console.log(`      ${net}: ${trace.map(e => `${e.t} ns=${e.v}`).join('、')}`);
      for (const [k, v] of Object.entries(r.slack)) if (!(slack[k]?.s <= v.s)) slack[k] = v;
      for (const [k, pulses] of Object.entries(r.clearPulses)) widths[k] = Math.min(widths[k] ?? Infinity, ...pulses.map(p => p.width));
    }
    console.log(`  セットアップの余裕の最小: ${Object.entries(slack).map(([k, v]) => `${k} ${v.s} ns（${v.at}）`).join('、')}`);
    console.log(`  CLR パルス幅の最小: ${Object.entries(widths).map(([k, v]) => `${k} ${v} ns`).join('、')}`);
  }
  process.exit(bad ? 1 : 0);
}
