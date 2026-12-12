#!/usr/bin/env node
// 一桁ユニットの試作基板（hw/boards/digit-unit/card.json）を、digit・cell・common の card.json から組む。
//   node scripts/gen_unit_board.mjs          書き出す
//   node scripts/gen_unit_board.mjs --check  書き出さず、今あるファイルと同じかだけ確かめる
// 3 カードの結線は変えずに写し、カード間は model/card.mjs の unitCards(1) と同じにつなぐ。
// 足す回路（手動ステップ、入力スイッチ、5 V の入口、ジャンパ、拡張ピンヘッダ）はこのファイルに書く。
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = c => JSON.parse(readFileSync(`${root}hw/cards/${c}/card.json`, 'utf8'));
const BITS = ['Y', 'X2', 'X1', 'X0'];
const LINES = ['LY_MOON_n', 'LY_SUN_n', 'LX_WOOD_n', 'LX_FIRE_n', 'LX_EARTH_n', 'LX_METAL_n', 'LX_WATER_n'];
const POWER = new Set(['VCC', 'GND', 'NC']);

// カードごとの、外へ出るネットの付け替え。ここに無い外向きのネットは同じ名前、カードの中だけのネットは接頭辞を付ける。
const CARDS = [
  { card: 'digit', pre: 'DG_', map: { ...Object.fromEntries(BITS.map(b => [`A_${b}`, `Q_${b}`])), CIN: 'K' } },
  { card: 'cell', pre: 'CL_', map: { ...Object.fromEntries(BITS.map(b => [`D_${b}`, `R_${b}`])), FREQ_n: 'FREQ0_n' } },
  { card: 'common', pre: 'CM_', map: {} },
];
// 所有者が決めた実型番（2026-12-12。74HC173 は DIP を新しく買う）
const DEVICE = { '74x283': 'CD74HC283E', '74x86': 'SN74HC86N', '74x08': 'SN74HC08N', '74x32': 'SN74HC32N', '74x02': 'SN74HC02N',
  '74x173': 'CD74HC173E', '74x138': 'SN74HC138N', '74x139': 'SN74HC139N', '74x14': 'SN74HC14N', '74x175': '74HC175AP' };
const DIP = n => `Package_DIP:DIP-${n}_W7.62mm_Socket`;
const FOOTPRINT = {
  '74x283': DIP(16), '74x173': DIP(16), '74x138': DIP(16), '74x139': DIP(16), '74x175': DIP(16),
  '74x86': DIP(14), '74x08': DIP(14), '74x32': DIP(14), '74x02': DIP(14), '74x14': DIP(14),
  R: 'Resistor_SMD:R_0805_2012Metric', C: 'Capacitor_SMD:C_0805_2012Metric', LED: 'LED_SMD:LED_0805_2012Metric',
  D: 'Diode_SMD:D_SOD-123', RN: 'Resistor_THT:R_Array_SIP5', SW: 'Button_Switch_THT:SW_PUSH_6mm',
};

const expand = nets => Object.fromEntries(Object.entries(nets).flatMap(([key, text]) => {
  const m = /^(.*?)(\d+)\.\.(\d+)(.*)$/.exec(key);
  return m ? Array.from({ length: m[3] - m[2] + 1 }, (_, i) => [`${m[1]}${+m[2] + i}${m[4]}`, text]) : [[key, text]];
}));

const components = [], nets = {}, count = { J: 1 };  // J1 は拡張のピンヘッダ（connector）
const nextRef = prefix => `${prefix}${count[prefix] = (count[prefix] ?? 0) + 1}`;
const prefixOf = c => (c.part ? 'U' : { LED: 'D', SW: 'SW', RN: 'RN', CP: 'C' }[c.kind] ?? c.kind[0]);
let bulk = null;
for (const { card, pre, map } of CARDS) {
  const data = read(card), outer = new Set(data.connector.signals);
  const g = n => (POWER.has(n) ? n : map[n] ?? (outer.has(n) ? n : pre + n));
  for (const [n, text] of Object.entries(expand(data.nets))) nets[g(n)] ??= `${card}: ${text}`;
  for (const c of data.components) {
    if (c.kind === 'CP') { bulk ??= c; continue; }  // 電源の平滑は基板に 1 個だけ置く（下で足す）
    const out = { ...c, ref: nextRef(prefixOf(c)), from: `${card} ${c.ref}`,
      pins: Object.fromEntries(Object.entries(c.pins).map(([k, n]) => [k, g(n)])) };
    if (c.part) out.device = DEVICE[c.part];
    const fp = FOOTPRINT[c.part ?? c.kind];
    if (fp && !(c.kind === 'C' && c.value !== '0.1u')) out.footprint = fp;  // リセットの 10 µF は品を選んでから決める
    components.push(out);
  }
}

// ---- 足す回路 ----
const add = (prefix, c) => components.push({ ref: nextRef(prefix), from: '足す回路', ...c });
const R = (value, a, b, role) => add('R', { kind: 'R', value, role, pins: { 1: a, 2: b }, footprint: FOOTPRINT.R });
const C01 = role => add('C', { kind: 'C', value: '0.1u', role, pins: { 1: 'VCC', 2: 'GND' }, footprint: FOOTPRINT.C });
const header = (prefix, value, role, signals, footprint) => add(prefix, { kind: 'J', value, role,
  pins: Object.fromEntries(signals.map((s, i) => [i + 1, s])), ...(footprint ? { footprint } : {}) });

// 手動ステップ: 押すと STEP_RC が下がり、74HC14 の出力 STEP が立ち上がる
components.push({ ref: nextRef('U'), from: '足す回路', part: '74x14', device: DEVICE['74x14'], footprint: FOOTPRINT['74x14'],
  role: '手動ステップの整形（1 段）。残りの 5 ゲートは使わない',
  pins: { 1: 'STEP_RC', 2: 'STEP', 3: 'GND', 4: 'NC', 5: 'GND', 6: 'NC', 7: 'GND', 8: 'NC', 9: 'GND', 10: 'NC', 11: 'GND', 12: 'NC', 13: 'GND', 14: 'VCC' },
  nc: Object.fromEntries([4, 6, 8, 10, 12].map(k => [k, '使わないゲートの出力'])) });
C01('手動ステップの 74HC14 のパスコン（VCC ピンの近く）');
R('10k', 'VCC', 'STEP_SW', '手動ステップのプルアップ');
R('47k', 'STEP_SW', 'STEP_RC', '手動ステップの時定数と、74HC14 の入力の保護（sim/step.py の計算）');
add('C', { kind: 'C', value: '1u', role: '手動ステップの時定数（チャタリングの吸収）', pins: { 1: 'STEP_RC', 2: 'GND' }, footprint: FOOTPRINT.C });
add('SW', { kind: 'SW', value: '押しボタン', role: '手動ステップ（押すとクロックが 1 回立ち上がる）', pins: { 1: 'STEP_SW', 2: 'GND' }, footprint: FOOTPRINT.SW });
header('JP', 'CLK 切替', 'クロックの源の切替。1-2 で手動ステップ、2-3 で外部クロック', ['STEP', 'CLK', 'CLK_EXT'],
  'Connector_PinHeader_2.54mm:PinHeader_1x03_P2.54mm_Vertical');

// 入力スイッチ: ON で H。全部 OFF で B = 0、LOAD_n = L（毎回書き込む）
const INPUTS = [...BITS.map(b => `B_${b}`), 'K', 'MIR', 'INV', 'CE', 'LOAD_n'];
add('SW', { kind: 'J', value: 'DIP スイッチ 10 極', role: `入力（1〜9 番: ${INPUTS.join('、')}。10 番は予備）。ON で H`,
  pins: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, i < 10 ? 'VCC' : INPUTS[19 - i] ?? 'NC'])),
  nc: { 11: '予備の極' }, footprint: 'Button_Switch_THT:SW_DIP_SPSTx10_Slide_9.78x27.58mm_W7.62mm_P2.54mm' });
for (const n of INPUTS) R('10k', 'GND', n, `${n} のプルダウン（スイッチ OFF で L）`);

// 使わない停止の要求: ジャンパで VCC へ（common の RN1 が GND へ引いているので、外すと停止の要求になる）
header('JP', 'FREQ1〜3', '使わない FREQ1_n〜FREQ3_n を VCC へつなぐジャンパ（3 個とも挿す）',
  ['VCC', 'FREQ1_n', 'VCC', 'FREQ2_n', 'VCC', 'FREQ3_n'], 'Connector_PinHeader_2.54mm:PinHeader_2x03_P2.54mm_Vertical');

// 5 V の入口: USB Type-C（電源だけ）と 2 ピンのピンヘッダ。同時にはつながない
add('J', { kind: 'USBC', value: 'USB Type-C（電源だけ）', role: '5 V の入口', pins: { 1: 'VIN', 2: 'USB_CC1', 3: 'USB_CC2', 4: 'GND', 5: 'GND' } });
R('5.1k', 'GND', 'USB_CC1', 'USB Type-C の CC1（5 V の給電を受ける側の表示）');
R('5.1k', 'GND', 'USB_CC2', 'USB Type-C の CC2');
header('J', '5 V 入力', '安定化電源からの 5 V（1 番が +5 V、2 番が GND）', ['VIN', 'GND'], 'Connector_PinHeader_2.54mm:PinHeader_1x02_P2.54mm_Vertical');
add('F', { kind: 'F', value: '500 mA（自己復帰型）', role: '入口の過電流の保護', pins: { 1: 'VIN', 2: 'VCC' } });
add('C', { kind: bulk.kind, value: bulk.value, pins: bulk.pins, role: '基板の電源の平滑（入口の近く。3 カードの 47 µF は 1 個にまとめた）' });

Object.assign(nets, {
  STEP_SW: '足す回路: 手動ステップの押しボタンの節点', STEP_RC: '足す回路: 手動ステップの時定数の節点（74HC14 の入力）',
  STEP: '足す回路: 手動ステップの出力（押すと立ち上がる）', CLK_EXT: '足す回路: 外部クロックの入力（ピンヘッダ）',
  VIN: '足す回路: ヒューズの手前の 5 V', USB_CC1: '足す回路: USB Type-C の CC1', USB_CC2: '足す回路: USB Type-C の CC2',
});

const board = {
  card: 'digit-unit',
  title: '一桁ユニットの試作基板（digit + cell + common + 手動ステップ・入力スイッチ・5 V の入口）',
  status: 'draft',
  notes: [
    'scripts/gen_unit_board.mjs が hw/cards/ の digit・cell・common から組む。手で編集しない。',
    '3 カードの結線は写しただけで変えていない（各部品の from が元のカードと参照名）。カード間は model/card.mjs の unitCards(1) と同じ。',
    '違い: 47 µF は 3 個を 1 個にまとめた。IC の device は所有者が決めた実型番。',
    '足す回路は実機で未確認。scripts/check_unit_board.mjs がデジタルの部分を unitCards(1) と照合する。手動ステップの時定数は sim/step.py の計算（74HC14 のしきい値の上下限と部品の許容差）で、SPICE はかけていない。入口は未検証。',
    '74HC173 は CD74HC173E を想定（上流の照合は東芝 TC74HC173AP の資料。TI の資料との読み合わせは未了）。',
  ],
  connector: { ref: 'J1', note: '拡張と観測（2.54 mm の 2 × 15）。暫定', value: '拡張 2x15',
    signals: ['VCC', 'GND', ...BITS.map(b => `Q_${b}`), ...BITS.map(b => `R_${b}`), 'COUT', 'PAR', 'BAD', 'FREQ0_n',
      'WINH', 'CLR', 'RUN', 'FAULT', 'POR_n', 'CLK', 'CLK_EXT', ...LINES, 'GND', 'GND'] },
  nets, components,
};
const text = JSON.stringify(board, null, 2) + '\n', path = `${root}hw/boards/digit-unit/card.json`;
if (process.argv.includes('--check')) {
  if (readFileSync(path, 'utf8') !== text) { console.error('hw/boards/digit-unit/card.json が古い'); process.exit(1); }
} else writeFileSync(path, text);
console.log(`digit-unit: IC ${components.filter(c => c.part).length} 個、部品 ${components.length} 個`);
