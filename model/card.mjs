// hw/cards/<card>/card.json の結線どおりに IC の動作モデルをつないで評価する。
// 組合せ回路は settle、順序回路は tick（共通クロックの立ち上がり 1 回）で進める。
import { cards, parts } from './card-data.generated.mjs';

const gate = f => ({ out: v => ({ '1Y': f(v['1A'], v['1B']), '2Y': f(v['2A'], v['2B']), '3Y': f(v['3A'], v['3B']), '4Y': f(v['4A'], v['4B']) }) });
const word = (v, names) => { let r = 0; for (let i = 0; i < names.length; i++) r |= v[names[i]] << i; return r; };
const bits = (x, names, inv = 0, o = {}) => { for (let i = 0; i < names.length; i++) o[names[i]] = ((x >> i) & 1) ^ inv; return o; };
const pinNames = (pre, post = '') => [1, 2, 3, 4].map(i => `${pre}${i}${post}`);
const Q4 = pinNames('', 'Q'), D4 = pinNames('', 'D'), Q4n = pinNames('~{', 'Q}');
const A4 = ['A0', 'A1', 'A2', 'A3'], B4 = ['B0', 'B1', 'B2', 'B3'], S4 = ['S0', 'S1', 'S2', 'S3'];

// 型番 → 動作モデル。v はピン名（pinspec の name）→ 値、q は内部状態。
//   out(v, q): 出力ピン名 → 値   clock(v, q): クロックの立ち上がり後の q
//   clear(v): 非同期クリアが効いていれば true   async: 出力がクロックを待たずに従う入力ピン
const MODELS = {
  '74x86': gate((a, b) => a ^ b),
  '74x08': gate((a, b) => a & b),
  '74x32': gate((a, b) => a | b),
  '74x02': gate((a, b) => 1 ^ (a | b)),
  '74x14': { out: v => Object.fromEntries([1, 2, 3, 4, 5, 6].map(i => [`${i}Y`, 1 ^ v[`${i}A`]])) },
  '74x283': { out: v => {
    const s = word(v, A4) + word(v, B4) + v.CIN;
    return bits(s, S4, 0, { COUT: s >> 4 });
  } },
  '74x138': { out: v => {
    const on = v.G1 & (1 ^ v['~{G2A}']) & (1 ^ v['~{G2B}']), sel = word(v, ['A', 'B', 'C']);
    return Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(i => [`~{Y${i}}`, Number(!(on && sel === i))]));
  } },
  '74x139': { out: v => Object.fromEntries([1, 2].flatMap(h => [0, 1, 2, 3].map(i =>
    [`~{${h}Y${i}}`, Number(v[`~{${h}G}`] || word(v, [`${h}A`, `${h}B`]) !== i)]))) },
  '74x148': { out: v => {
    const k = v['~{EI}'] ? -1 : [7, 6, 5, 4, 3, 2, 1, 0].find(i => !v[`~{${i}}`]) ?? -1;
    return { ...bits(k < 0 ? 0 : k, ['~{A0}', '~{A1}', '~{A2}'], 1), '~{GS}': Number(k < 0), '~{EO}': Number(v['~{EI}'] || k >= 0) };
  } },
  // 3 ステートの出力は、Hi-Z のとき 1 として扱う（このカード群では LED の陰極だけを引くので、Hi-Z は消灯）
  '74x541': { out: v => Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(i => [`Y${i}`, v['~{OE1}'] | v['~{OE2}'] | v[`A${i}`]])) },
  '74x688': { out: v => ({ '~{P=Q}': Number(v['~{OE}'] || [0, 1, 2, 3, 4, 5, 6, 7].some(i => v[`P${i}`] !== v[`Q${i}`])) }) },
  '74x173': {  // 出力制御 M・N は L 固定の使い方だけを扱う
    out: (v, q) => { if (v['~{M}'] | v['~{N}']) throw new Error('74x173: M・N が L でない'); return bits(q, Q4); },
    clock: (v, q) => (v['~{G1}'] | v['~{G2}'] ? q : word(v, D4)),
    clear: v => v.CLR === 1, async: ['CLR', '~{M}', '~{N}'],
  },
  '74x175': {
    out: (v, q) => bits(q, Q4n, 1, bits(q, Q4)),
    clock: v => word(v, D4),
    clear: v => v['~{CLR}'] === 0, async: ['~{CLR}'],
  },
};
const SHARED = new Set(['VCC', 'GND', 'CLK']);  // どのカードでも同じ線

// card は登録名、または既知の IC で組んだ利用側の card.json オブジェクト。
// nets に無いネットは `${name}.${ネット名}` になる（name が空ならそのまま）。VCC・GND・CLK は共通。
export function loadUnit(instances) {
  const ics = [], pull = {}, leds = new Set(), series = [];
  for (const { card, name = '', nets = {} } of instances) {
    const components = typeof card === 'string' && Object.hasOwn(cards, card) ? cards[card] : card?.components;
    if (!Array.isArray(components)) throw new RangeError('Unknown card: ' + card);
    const g = n => nets[n] ?? (SHARED.has(n) || !name ? n : `${name}.${n}`);
    for (const c of components) {
      if (c.kind === 'R' || c.kind === 'RN') {  // 電源へつながる抵抗は、駆動元の無いネットのレベルを決める
        const [com, ...rest] = Object.keys(c.pins).sort((a, b) => a - b).map(k => g(c.pins[k]));
        if (c.kind === 'R') series.push([com, rest[0]]);
        for (const n of rest) for (const [a, b] of [[com, n], [n, com]]) if (a === 'VCC' || a === 'GND') pull[b] = Number(a === 'VCC');
      }
      if (c.kind === 'LED') for (const n of Object.values(c.pins)) leds.add(g(n));
      if (!c.part) continue;
      const model = MODELS[c.part];
      if (!model) throw new Error(`${c.ref}: ${c.part} の動作モデルが無い`);
      const pins = Object.entries(parts[c.part]).map(([num, p]) => {
        if (!c.pins[num]) throw new Error(`${name}.${c.ref}.${num}: ピン結線が無い`);
        return { ...p, net: c.pins[num] === 'NC' ? null : g(c.pins[num]) };
      });
      const ck = pins.find(p => p.attr?.includes('clock'));
      if (ck && ck.net !== 'CLK') throw new Error(`${name}${c.ref}: クロック入力が共通クロック CLK でない（${ck.net}）`);
      ics.push({ id: `${name}.${c.ref}`, part: c.part, model, ins: pins.filter(p => p.dir === 'input'),
        outs: pins.filter(p => (p.dir === 'output' || p.dir === 'tri_state') && p.net !== null) });
    }
  }
  // 出力 → 抵抗 → LED → GND の吐き出し駆動でも、出力に LED 枝の負荷を数える。
  const signal = n => n !== 'VCC' && n !== 'GND';
  for (const [a, b] of series) if (signal(a) && signal(b) && (leds.has(a) || leds.has(b))) {
    leds.add(a); leds.add(b);
  }
  // 出力が従う入力の順に並べ替える（1 巡で値が落ち着くようにする。帰還があれば settle が検出する）
  const maker = new Map(), order = [], seen = new Set();
  for (const ic of ics) for (const p of ic.outs) {  // 1 本のネットを駆動する出力は 1 つだけ（例外の設計は無い）
    if (maker.has(p.net)) throw new Error(`${p.net}: ${maker.get(p.net).id} と ${ic.id} が同時に駆動する`);
    maker.set(p.net, ic);
  }
  const visit = ic => {
    if (seen.has(ic)) return;
    seen.add(ic);
    for (const p of ic.ins) if ((!ic.model.async || ic.model.async.includes(p.name)) && maker.has(p.net)) visit(maker.get(p.net));
    order.push(ic);
  };
  ics.forEach(visit);
  ics.splice(0, ics.length, ...order);
  const seq = ics.filter(ic => ic.model.clock);
  const read = (ic, net) => { const v = {}; for (const p of ic.ins) v[p.name] = net[p.net] ?? 0; return v; };
  // inputs: 外から与えるネット → 0/1。state: 順序回路の IC の id → 内部状態（非同期クリアが効いていれば 0 に書き換える）
  function settle(inputs, state = {}) {
    for (const n of Object.keys(inputs ?? {})) {
      const driver = maker.get(n);
      if (driver) throw new Error(`${n}: 外部入力と ${driver.id} が同時に駆動する`);
    }
    const net = { ...pull, GND: 0, VCC: 1, ...inputs };
    for (let pass = 0; pass <= ics.length + 1; pass++) {
      let changed = false;
      for (const ic of ics) {
        const v = read(ic, net);
        const out = ic.model.out(v, ic.model.clear?.(v) ? 0 : state[ic.id] ?? 0);
        for (const p of ic.outs) if (net[p.net] !== out[p.name]) { net[p.net] = out[p.name]; changed = true; }
      }
      if (!changed) {
        for (const ic of ics) for (const p of ic.ins) if (net[p.net] === undefined) throw new Error(`${ic.id}: 入力 ${p.net} に駆動元が無い`);
        for (const ic of seq) if (ic.model.clear(read(ic, net))) state[ic.id] = 0;  // 値が落ち着いてから状態へ書く
        return net;
      }
    }
    throw new Error('値が落ち着かない（帰還がある）');
  }
  // クロックの立ち上がり 1 回。立ち上がりの前の値で次の状態を決める。戻り値は立ち上がりの前に落ち着いたネット
  function tick(inputs, state) {
    const net = settle(inputs, state);
    const next = seq.map(ic => { const v = read(ic, net); return [ic.id, ic.model.clear(v) ? 0 : ic.model.clock(v, state[ic.id] ?? 0)]; });
    for (const [id, q] of next) state[id] = q;
    settle(inputs, state);  // 立ち上がりのあとも非同期クリアが効いている IC を 0 にする
    return net;
  }
  return { settle, tick, ics, leds };
}
export const loadCard = card => loadUnit([{ card }]);

// 表示段（show）を桁の数だけ足すときのつなぎ方。unitCards とは別のカード群で、外の出力ラッチの符号 Oi_Y… と VALID を受ける。
// 桁 i のネットは Oi_Y（表示する符号）、Pi_LX_WOOD_n（置換の前の 2+5 線）、Gi_GL_EARTH_n（灯）、SHi_n、DERRi_n、LOKi。
// check: true で桁ごとに check を付け、その LFREQ_n を LOKi へ入れる。false では AOK を LOKi へつなぐ。
// 二桁では SH_n と SHX_n をたすきにつなぐ。一桁では SHX_n を外から L にする（三桁以上は未設計）
export const GLAMPS = ['GL_MOON_n', 'GL_SUN_n', 'GL_WOOD_n', 'GL_FIRE_n', 'GL_EARTH_n', 'GL_METAL_n', 'GL_WATER_n'];
export function showCards(digits, { check = true } = {}) {
  if (digits !== 1 && digits !== 2) throw new RangeError('showCards: 1 or 2 digits');
  return Array.from({ length: digits }, (_, i) => [
    { card: 'show', name: `s${i}`, nets: {
      ...Object.fromEntries(BITS.map(b => [`S_${b}`, `O${i}_${b}`])),
      ...Object.fromEntries(LINES.map(l => [l, `P${i}_${l}`])), ...Object.fromEntries(GLAMPS.map(l => [l, `G${i}_${l}`])),
      VALID: 'VALID', SH_n: `SH${i}_n`, SHX_n: digits === 2 ? `SH${1 - i}_n` : 'SHX_n', DERR_n: `DERR${i}_n`,
      [check ? 'LOK' : 'AOK']: `LOK${i}`, ...(check ? {} : { LOK: `LOK${i}` }) } },
    ...(check ? [{ card: 'check', name: `k${i}`, nets: { ...Object.fromEntries(LINES.map(l => [l, `P${i}_${l}`])), LFREQ_n: `LOK${i}` } }] : []),
  ]).flat();
}

// n 桁の一桁ユニット（digit・cell を桁の数だけ、common を 1 枚）のつなぎ方。
// 桁 i のネットは Qi_Y（レジスタ）、Ri_Y（結果）、Bi_Y（外から入る B）、Ci（桁上げ）、Li_LX_WOOD_n（2+5 線）など
const BITS = ['Y', 'X2', 'X1', 'X0'];
const LINES = ['LY_MOON_n', 'LY_SUN_n', 'LX_WOOD_n', 'LX_FIRE_n', 'LX_EARTH_n', 'LX_METAL_n', 'LX_WATER_n'];
export const unitCards = digits => [
  ...Array.from({ length: digits }, (_, i) => [
    { card: 'digit', name: `d${i}`, nets: {
      ...Object.fromEntries(BITS.flatMap(b => [[`A_${b}`, `Q${i}_${b}`], [`R_${b}`, `R${i}_${b}`], [`B_${b}`, `B${i}_${b}`]])),
      CIN: i ? `C${i}` : 'K', COUT: `C${i + 1}`, BAD: `BAD${i}`, K: 'K', MIR: 'MIR', INV: 'INV', CE: 'CE' } },
    { card: 'cell', name: `c${i}`, nets: {
      ...Object.fromEntries(BITS.flatMap(b => [[`Q_${b}`, `Q${i}_${b}`], [`D_${b}`, `R${i}_${b}`]])),
      ...Object.fromEntries(LINES.map(l => [l, `L${i}_${l}`])),
      BAD: `BAD${i}`, FREQ_n: `FREQ${i}_n`, LOAD_n: 'LOAD_n', WINH: 'WINH', CLR: 'CLR' } },
  ]).flat(),
  { card: 'common', name: 'm', nets: Object.fromEntries(['FREQ0_n', 'FREQ1_n', 'FREQ2_n', 'FREQ3_n', 'WINH', 'CLR', 'FAULT', 'RCIN'].map(x => [x, x])) },
];
