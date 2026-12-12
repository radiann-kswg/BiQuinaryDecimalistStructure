// IC 単位の構造モデル。docs/ELECTRICAL.md の結線と一対一に対応させる。
// IC の振る舞いは各データシートの機能表による（出典は docs/ELECTRICAL.md）。
import { GETSUREI_F, GETSUREI_X, unpackDigit } from './decimal.mjs';
const bit = (v, i) => (v >> i) & 1;

// 74HC283: 4ビット全加算器
export const hc283 = (a, b, c0) => {
  const s = (a & 15) + (b & 15) + (c0 & 1);
  return { s: s & 15, c4: s >> 4 };
};
// 74HC138: 戻り値のビット i が Yi_n
export const hc138 = (sel, g1, g2a_n, g2b_n) =>
  (g1 && !g2a_n && !g2b_n ? ~(1 << (sel & 7)) : -1) & 255;
// 74HC139 の片側: 戻り値のビット i が Yi_n
export const hc139 = (sel, g_n) => (g_n ? -1 : ~(1 << (sel & 3))) & 15;
// 74HC148: in_n のビット i が入力 i。a_n は A2_n A1_n A0_n を並べた3ビット
export function hc148(in_n, ei_n) {
  if (ei_n) return { a_n: 7, gs_n: 1, eo_n: 1 };
  for (let k = 7; k >= 0; k--) if (!bit(in_n, k)) return { a_n: ~k & 7, gs_n: 0, eo_n: 1 };
  return { a_n: 7, gs_n: 1, eo_n: 0 };
}
// 74HC688: 戻り値は P=Q_n
export const hc688 = (p, q, oe_n) => Number(Boolean(oe_n) || (p & 255) !== (q & 255));

// 無効符号の検出（X が 5 以上）: 74HC32 と 74HC08 を1ゲートずつ
export const invalid = code => bit(code, 2) & (bit(code, 1) | bit(code, 0));

// 十進桁スライス。a は補数器を通る側、b は素通しの側（どちらもコンパクト符号）。
// mir: 五行の鏡映、inv: 陰陽の反転、ce: 繰り上がりを通す（算術で1）、lcin: 五行側へ入れる定数の1
export function digitSlice({ a, b, cin = 0, mir = 0, inv = 0, ce = 1, lcin = 0 }) {
  const [aY, aX2, aX1, aX0] = [3, 2, 1, 0].map(i => bit(a, i));
  const bY = bit(b, 3);
  // 補数器: 74HC86 ×3、74HC08 ×2、74HC02 ×1
  const mX1 = aX1 ^ (mir & aX0);
  const mX2 = aX2 ^ (mir & (1 ^ (aX1 | aX0)));
  const mY = aY ^ inv;
  // 五行の加算: U1 で和、c5 を検出（74HC32 ×2、74HC08 ×1）、U2 で下位3ビットに3を足す
  const u1 = hc283((mX2 << 2) | (mX1 << 1) | aX0, b & 7, cin | lcin);
  const c5 = bit(u1.s, 3) | (bit(u1.s, 2) & (bit(u1.s, 1) | bit(u1.s, 0)));
  const u2 = hc283(u1.s & 7, (c5 << 1) | c5, 0);
  // 陰陽の加算と繰り上がりの門: 74HC86 ×2、74HC08 ×4、74HC32 ×1
  const c5g = c5 & ce;
  const h = mY ^ bY;
  const y = h ^ c5g;
  const cout = ce & ((mY & bY) | (c5g & h));
  // 奇偶: 74HC86 ×1
  return { code: (y << 3) | (u2.s & 7), c5, cout, parity: y ^ bit(u2.s, 0) };
}

// 74HC02 の 1 ゲート
export const nor = (a, b) => 1 ^ (a | b);

// 桁セル（cell カード）の組合せ部。q は 74HC173 が持つ符号、bad は同じ桁の B の INVALID。
// lines_n は L で点灯する 2+5 線: ビット6 日_n、ビット5 月_n、ビット4..0 水_n..木_n。freq_n は L で書込みの停止を求める
export function cellOut(q, bad = 0) {
  const ainv = nor(nor(bit(q, 2), bit(q, 2)), nor(bit(q, 1), bit(q, 0)));  // 74HC02 ×3: レジスタの中身が無効
  const x_n = hc138(q & 7, 1, 0, 0) & 31;        // X=5..7 は未接続の Y5_n..Y7_n に当たり、五行は点かない
  const y_n = hc139(bit(q, 3), ainv) & 3;        // 無効符号では陰陽も点かない
  return { lines_n: (y_n << 5) | x_n, freq_n: nor(bad, ainv) };  // 74HC02 ×1
}
export const displayLines = code => cellOut(code).lines_n;

// 2+5 線の検査（L で能動の線を受ける）。戻り値 1 で正常
export function linesOk(lines_n) {
  const x_n = lines_n & 31;
  const enc = hc148(0b11100000 | x_n, 0);        // 入力 5..7 は H に固定
  const dec = hc138(enc.a_n, 1, 0, 0);           // A_n をそのまま選択入力へ: 入力 k なら Y(7-k)_n が L
  const q = [0, 1, 2, 3, 4].reduce((r, k) => r | (bit(dec, 7 - k) << k), 0b11100000);
  const p = x_n | ((bit(lines_n, 5) ^ bit(lines_n, 6)) << 5) | 0b11000000;
  return 1 ^ hc688(p, q, 0);
}

// 月令配当の表示（docs/ELECTRICAL.md「月令配当の表示」）。回路の素子ではなく、出口での線の置換。
// 下位 5 線のビット X をビット f[X] へ移し、上位 2 線（月_n・日_n）を保つ。極性によらないので負論理のまま渡す。
// 置換のあとのビット 4..0 は 水_n 金_n 土_n 火_n 木_n（月令の行）。0..127 の整数以外は、7 ビットへ切り詰める前に RangeError
function permuteLines(lines_n, table) {
  if (!Number.isInteger(lines_n) || lines_n < 0 || lines_n > 127) throw new RangeError('2+5 lines');
  return (lines_n & 0x60) | [0, 1, 2, 3, 4].reduce((r, i) => r | (bit(lines_n, i) << table[i]), 0);
}
export const getsureiLines = lines_n => permuteLines(lines_n, GETSUREI_F);     // 出口: 余り X の線 → 月令の行の線
export const getsureiLinesIn = lines_n => permuteLines(lines_n, GETSUREI_X);   // 入力側: 月令の行の線 → 余り X の線
// コンパクト符号から月令の表示線まで。displayLines と違い、無効な符号と範囲外は RangeError
export function getsureiDisplayLines(code) {
  unpackDigit(code);
  return getsureiLines(displayLines(code));
}

// 表示段（show カード）。code は外の出力ラッチが持つ符号（4 ビット）、valid はその有効フラグ。
// lok は「受けた 2+5 線は正常」（check カードの LFREQ_n か、このカードの aok）。省くと aok をつないだ構成。
// shx_n はもう一方の桁の sh_n（一桁だけなら 0）。
// rx_n は置換の前の 2+5 線（cell と同じ並び。灯はつながない）、lamps_n は灯（月令の並び。L で点灯、消灯は 0x7F）
export function showOut({ code, valid, lok, shx_n = 0 }) {
  const ainv = nor(nor(bit(code, 2), bit(code, 2)), nor(bit(code, 1), bit(code, 0)));  // 74HC02 ×3
  const aok = nor(ainv, ainv);                                                         // 74HC02 ×1
  const rx_n = ((hc139(bit(code, 3), ainv) & 3) << 5) | (hc138(code & 7, 1, 0, 0) & 31);
  const sel = hc139((valid & 1) | (((lok ?? aok) & 1) << 1), 0);  // 74HC139 のもう片側: 選択 A = VALID、B = LOK
  const sh_n = bit(sel, 3), derr_n = bit(sel, 1);
  // 74HC541: OE1_n = SH_n、OE2_n = SHX_n。Hi-Z の出力は灯が消えるので 1 として扱う。出力から灯への配線が月令の置換
  return { rx_n, aok, sh_n, derr_n, lamps_n: sh_n | shx_n ? 0x7f : getsureiLines(rx_n) };
}

// 74HC173: クロックの立ち上がり 1 回ぶんの次の Q。出力制御 M・N は L 固定として省く
export const hc173 = (q, d, g1_n, g2_n, clr) => (clr ? 0 : g1_n | g2_n ? q : d & 15);

// 語（n 桁）。a・b は下位桁からのコンパクト符号の配列。
// k: 1 を足す。算術（ce=1）では最下位桁へ、論理（ce=0）では各桁へ入る
export function wordSlice({ a, b, mir = 0, inv = 0, ce = 1, k = 0 }) {
  const lcin = nor(nor(k, k), ce);               // 74HC02 ×2（全桁で共有）: K を論理のときだけ各桁の LCIN へ
  let cin = k;                                   // 最下位桁の CIN は K をそのまま
  const digits = a.map((ai, i) => {
    const r = digitSlice({ a: ai, b: b[i], cin, mir, inv, ce, lcin });
    cin = r.cout;
    return r.code;
  });
  return { digits, cout: cin, bad: b.map(invalid) };  // bad は桁ごと。同じ桁の桁セルへ入る
}

// 共通部（common カード）。s は 74HC175 の 3 個のフリップフロップ { sync1, run, fault }。
// freq_n は停止の要求 4 本（L で要求。使わない入力は H）
const RESET = { sync1: 0, run: 0, fault: 0 };
export function commonOut(s, freq_n) {
  const f = i => freq_n[i] ?? 1;
  const okall = (f(0) & f(1)) & (f(2) & f(3)) & (1 ^ s.fault);  // 74HC08 ×4。FAULT は反転出力から
  return { winh: 1 ^ okall, clr: 1 ^ s.run, fault: s.fault };   // WINH は 74HC14 ×1、CLR は RUN の反転出力
}
// クロックの立ち上がり 1 回。por_n が L の間は非同期に 0（74HC14 の 2 段を通ったリセット）
export const commonStep = (s, freq_n, por_n = 1) =>
  (por_n ? { sync1: 1, run: s.sync1, fault: commonOut(s, freq_n).winh } : RESET);

// 一桁ユニットを n 桁ぶん並べたもの（digit・cell を桁の数だけ、common を 1 枚）。
// state は { q: 桁ごとの符号（下位から）, s: 共通部 }。in の b は下位桁からのコンパクト符号の配列
const unitNow = ({ q, s }, { b, mir = 0, inv = 0, ce = 1, k = 0, por_n = 1 }) => {
  const s0 = por_n ? s : RESET;                  // リセットは非同期にかかる
  const q0 = s0.run ? q : q.map(() => 0);        // CLR が H の間、74HC173 は非同期に 0
  const w = wordSlice({ a: q0, b, mir, inv, ce, k });
  const cells = q0.map((qi, i) => cellOut(qi, w.bad[i]));
  return { s0, q0, w, cells, c: commonOut(s0, cells.map(c => c.freq_n)) };
};
export function unitOut(state, input) {
  const { q0, w, cells, c } = unitNow(state, input);
  return { q: q0, r: w.digits, cout: w.cout, lines_n: cells.map(c => c.lines_n), ...c };
}
export function unitStep(state, input) {
  const { s0, q0, w, cells, c } = unitNow(state, input);
  const s = commonStep(s0, cells.map(c => c.freq_n), input.por_n ?? 1);
  // LOAD_n を G1_n、WINH を G2_n、CLR を CLR へ。立ち上がりのあとも CLR が H なら 0 のまま
  return { q: q0.map((qi, i) => (s.run ? hc173(qi, w.digits[i], input.load_n ?? 0, c.winh, c.clr) : 0)), s };
}

// ---- 実験: 五行 1 線（docs/WIRE5.md）。演算の核には使わない ----
// 線の電圧は 7 段。1〜5 段が木〜水、0 段（断線・GND 短絡）と 6 段（無効符号・VCC 短絡）は異常。
// 抵抗の名目値 [Ω]。r: 送信の 6 本、rg: 受信側の終端、ladder: 受信のしきい値ラダー（GND 側から）
export const WIRE5 = { r: 10e3, rg: 2e3, ladder: [1e3, 2e3, 2e3, 2e3, 2e3, 2e3, 11e3] };
// 送信の論理（74HC32 ×4、74HC08 ×3）。戻り値は抵抗 6 本の駆動 [VCC 直結, T1, T2, T3, T4, TB]。
// T1..T4 は「X が 1・2・3・4 以上」、TB は無効符号（X が 5 以上）のときだけ H
export function wire5Tx(x) {
  const [x2, x1, x0] = [2, 1, 0].map(i => bit(x, i));
  const bx10 = x1 | x0;
  return [1, x2 | bx10, x2 | x1, x2 | (x1 & x0), x2 & x2, x2 & bx10];
}
// 線の電圧（VCC に対する比）。drive: 6 本の駆動、r: 送信抵抗 6 本、rg: 終端
export function wire5Level(drive, r, rg) {
  const g = r.map(v => 1 / v);
  return g.reduce((s, gi, i) => s + gi * drive[i], 0) / (g.reduce((s, gi) => s + gi, 0) + 1 / rg);
}
// 受信のしきい値 6 点（VCC に対する比）。ladder は GND 側からの抵抗 7 本
export function wire5Taps(ladder) {
  const total = ladder.reduce((s, v) => s + v, 0);
  let acc = 0;
  return ladder.slice(0, 6).map(v => (acc += v) / total);
}
// 受信（コンパレータ 6、74HC86 ×6）。偶数番のコンパレータは入力を入れ替えて反転出力にするので、
// 隣どうしの XOR がそのまま L で能動の五行線になる。vos は各コンパレータのしきい値のずれ。
// 戻り値: lines_n はビット 4..0 が 水_n..木_n、wbad は線が 0 段か 6 段のとき 1
export function wire5Rx(v, taps, vos = [0, 0, 0, 0, 0, 0]) {
  const c = taps.map((t, i) => Number(v > t + vos[i]) ^ (i & 1));
  const lines_n = [0, 1, 2, 3, 4].reduce((r, k) => r | ((c[k] ^ c[k + 1]) << k), 0);
  return { lines_n, wbad: c[0] ^ c[5] };
}
