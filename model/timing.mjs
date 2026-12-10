// 一桁ユニットの静的タイミング（R15）。card.json の結線をたどり、データシートの保証値（最大）で遅延を積算する。
//   node model/timing.mjs [桁数=2]
// VCC 4.5 V、−40〜85 ℃。負荷の配線予算と、保証されない最小遅延の扱いは docs/ELECTRICAL.md の 6 章。
import { loadUnit, unitCards } from './card.mjs';

import { DELAY, SEQ, unit } from './propagation.mjs';
export { DELAY, SEQ, unit } from './propagation.mjs';

export function timing(digits = 2, { loadCorrection = false } = {}) {
  const { ics } = loadUnit(unitCards(digits));
  const comb = ics.filter(ic => !SEQ[ic.part]), seq = ics.filter(ic => SEQ[ic.part]);
  const fanout = {};
  for (const ic of ics) for (const p of ic.ins) if (p.net && !['VCC', 'GND'].includes(p.net)) (fanout[p.net] ??= []).push(`${ic.id}.${p.name}`);
  const driven = new Set(ics.flatMap(ic => ic.outs.map(p => p.net)));
  const external = Object.keys(fanout).filter(n => !driven.has(n) && n !== 'CLK' && n !== 'RCIN');
  const loads = {};
  for (const ic of ics) for (const p of ic.outs) {
    // 1 入力 10 pF、配線等 10 pF。LED のある出力には別に最大 30 pF を割り当てる。
    const led = ic.part === '74x138' || ic.part === '74x139' || p.name === '~{3Q}' && ic.part === '74x175';
    const pf = 10 * (fanout[p.net]?.length ?? 0) + 10 + (led ? 30 : 0);
    const limit = ic.part === '74x173' ? 150 : 50;
    if (loadCorrection && pf > limit) throw new RangeError(`${p.net}: ${pf} pF > ${limit} pF（${ic.part}）`);
    loads[p.net] = { pf, limit };
  }
  // from: 'reg'（レジスタの出力から）か 'ext'（外部入力から）。到着時刻と、たどった経路を返す
  const run = from => {
    const at = {}, via = {};
    if (from === 'reg') for (const ic of seq) for (const p of ic.outs) {
      at[p.net] = loadCorrection && ic.part === '74x173' && loads[p.net].pf > 50 ? 39 : SEQ[ic.part].ckq;
      via[p.net] = `${ic.id} CK→${p.name}`;
    }
    else for (const n of external) { at[n] = 0; via[n] = `外部入力 ${n}`; }
    for (let changed = true, pass = 0; changed; pass++) {
      if (pass > comb.length + 1) throw new Error(`到着時刻が落ち着かない: ${Object.entries(at).filter(([, v]) => Number.isNaN(v) || v > 5000).slice(0, 5).map(([k, v]) => k + "=" + v)}`);
      changed = false;
      for (const ic of comb) for (const o of ic.outs) for (const i of ic.ins) {
        if (at[i.net] === undefined || (unit(i.name) && unit(o.name) && unit(i.name) !== unit(o.name))) continue;
        const t = at[i.net] + DELAY[ic.part](i.name, o.name);
        if (!(at[o.net] >= t)) { at[o.net] = t; via[o.net] = `${ic.id} ${i.net}→${o.net}`; changed = true; }
      }
    }
    const trace = n => { const out = []; for (let k = n; via[k]; ) { out.unshift(`${via[k]} @${at[k]}`); const m = via[k].match(/ (\S+)→/); if (!m || k === m[1]) break; k = m[1]; } return out; };
    const sinks = seq.flatMap(ic => ic.ins.filter(p => at[p.net] !== undefined && !/CLR|CK/.test(p.name))
      .map(p => ({ pin: `${ic.id}.${p.name}`, net: p.net, need: at[p.net] + SEQ[ic.part].setup(p.name) })));
    sinks.sort((a, b) => b.need - a.need);
    return { worst: sinks[0], trace: trace(sinks[0].net), sinks };
  };
  return { reg: run('reg'), ext: run('ext'), fanout, external, loads };
}

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('timing.mjs')) {
  const digits = Number(process.argv[2] ?? 2), t = timing(digits, { loadCorrection: true });
  for (const [k, label] of [['reg', 'レジスタ → レジスタ'], ['ext', '外部入力 → レジスタ']]) {
    console.log(`${label}: ${t[k].worst.need} ns（${t[k].worst.pin}、セットアップ込み）`);
    for (const s of t[k].trace) console.log(`    ${s}`);
    const kinds = {};  // 入力ピンの種類（D・G1・G2）ごとの最悪
    for (const x of t[k].sinks) { const kind = `${x.pin.split('.')[0][0]}.${x.pin.replace(/.*\./, '').replace(/\d(?=D)/, '')}`; kinds[kind] ??= x; }
    console.log(`    入力ピンの種類ごとの最悪: ${Object.values(kinds).map(x => `${x.pin}（${x.net}）${x.need} ns`).join('、')}`);
  }
  const corrected = Object.entries(t.loads).filter(([, load]) => load.pf > 50);
  console.log(`50 pF 超の IC 出力（負荷予算）: ${corrected.map(([n, load]) => `${n} ${load.pf} pF、${load.limit} pF 欄を使用`).join(' / ') || 'なし'}`);
  const largeInputs = [...t.external, 'CLK'].filter(n => t.fanout[n].length >= 5);
  console.log(`50 pF 超の外部駆動（負荷予算）: ${largeInputs.map(n => `${n} ${10 * t.fanout[n].length + 10} pF`).join(' / ') || 'なし'}`);
  console.log(`外部入力: ${t.external.join(' ')}`);
}
