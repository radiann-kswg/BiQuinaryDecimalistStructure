// 一桁ユニットの静的タイミング（R15）。card.json の結線をたどり、データシートの保証値（最大）で遅延を積算する。
//   node model/timing.mjs [桁数=2]
// 遅延は VCC 4.5 V、−40〜85 ℃、CL 50 pF の最大値。出典と読み方（目視か文字層か）は docs/ELECTRICAL.md の 6 章。
// 最小遅延は資料が保証しないので、保持時間の検査はここでは行わない（クロックのずれの条件として ELECTRICAL.md に書く）。
import { loadUnit, unitCards } from './card.mjs';

const any = d => () => d;
export const DELAY = {  // 型番 → (入力ピン名, 出力ピン名) → ns
  '74x02': any(23), '74x08': any(25), '74x32': any(25), '74x86': any(25), '74x14': any(31),
  '74x138': i => (/^[ABC]$/.test(i) ? 45 : 39),
  '74x139': any(44),
  '74x148': (i, o) => (i === '~{EI}' ? { '~{GS}': 36, '~{EO}': 41 }[o] ?? 49 : { '~{GS}': 48, '~{EO}': 38 }[o] ?? 45),
  '74x688': i => (i === '~{OE}' ? 30 : 53),
  '74x283': (i, o) => (i === 'CIN' ? { S0: 40, S1: 45, S2: 49, S3: 58, COUT: 49 }[o] : o === 'COUT' ? 49 : 53),
};
// ゲートの番号（1A・~{2G} の 1・2）。番号が違う入力と出力は同じパッケージでも別の回路
export const unit = n => n.replace('~{', '').match(/^\d(?=\D)/)?.[0];
// TC74HC173AP/AF・TC74HC175AP/AF の p.5（VCC 4.5 V、−40〜85 ℃、入力 tr=tf=6 ns）。単位は ns。
export const SEQ = {
  '74x173': { ckq: 29, setup: p => (/G/.test(p) ? 25 : 19), hold: 0, clrq: 29, trem: 5, clearWidth: 19, clockWidth: 19 },
  '74x175': { ckq: 35, setup: () => 19, hold: 0, clrq: 32, trem: 19, clearWidth: 19, clockWidth: 19 },
};

export function timing(digits = 2) {
  const { ics } = loadUnit(unitCards(digits));
  const comb = ics.filter(ic => !SEQ[ic.part]), seq = ics.filter(ic => SEQ[ic.part]);
  const fanout = {};
  for (const ic of ics) for (const p of ic.ins) if (p.net && !['VCC', 'GND'].includes(p.net)) (fanout[p.net] ??= []).push(`${ic.id}.${p.name}`);
  const driven = new Set(ics.flatMap(ic => ic.outs.map(p => p.net)));
  const external = Object.keys(fanout).filter(n => !driven.has(n) && n !== 'CLK' && n !== 'RCIN');
  // from: 'reg'（レジスタの出力から）か 'ext'（外部入力から）。到着時刻と、たどった経路を返す
  const run = from => {
    const at = {}, via = {};
    if (from === 'reg') for (const ic of seq) for (const p of ic.outs) { at[p.net] = SEQ[ic.part].ckq; via[p.net] = `${ic.id} CK→${p.name}`; }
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
  return { reg: run('reg'), ext: run('ext'), fanout, external };
}

if (process.argv[1]?.endsWith('timing.mjs')) {
  const digits = Number(process.argv[2] ?? 2), t = timing(digits);
  for (const [k, label] of [['reg', 'レジスタ → レジスタ'], ['ext', '外部入力 → レジスタ']]) {
    console.log(`${label}: ${t[k].worst.need} ns（${t[k].worst.pin}、セットアップ込み）`);
    for (const s of t[k].trace) console.log(`    ${s}`);
    const kinds = {};  // 入力ピンの種類（D・G1・G2）ごとの最悪
    for (const x of t[k].sinks) { const kind = `${x.pin.split('.')[0][0]}.${x.pin.replace(/.*\./, '').replace(/\d(?=D)/, '')}`; kinds[kind] ??= x; }
    console.log(`    入力ピンの種類ごとの最悪: ${Object.values(kinds).map(x => `${x.pin}（${x.net}）${x.need} ns`).join('、')}`);
  }
  const big = Object.entries(t.fanout).filter(([, v]) => v.length > 4).sort((a, b) => b[1].length - a[1].length);
  console.log(`入力が 5 本以上つながるネット（50 pF を超え得る）: ${big.map(([n, v]) => `${n} ${v.length}`).join('、') || 'なし'}`);
  console.log(`外部入力: ${t.external.join(' ')}`);
}
