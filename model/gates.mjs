// IC 単位の構造モデル。docs/ELECTRICAL.md の結線と一対一に対応させる。
// IC の振る舞いは各データシートの機能表による（出典は docs/ELECTRICAL.md）。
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

// 表示の復号。戻り値は L で点灯する 2+5 線: ビット6 日_n、ビット5 月_n、ビット4..0 水_n..木_n
export function displayLines(code) {
  const x_n = hc138(code & 7, 1, 0, 0) & 31;     // X=5..7 は未接続の Y5_n..Y7_n に当たり、五行は点かない
  const y_n = hc139(bit(code, 3), invalid(code)) & 3;
  return (y_n << 5) | x_n;
}

// 2+5 線の検査（L で能動の線を受ける）。戻り値 1 で正常
export function linesOk(lines_n) {
  const x_n = lines_n & 31;
  const enc = hc148(0b11100000 | x_n, 0);        // 入力 5..7 は H に固定
  const dec = hc138(enc.a_n, 1, 0, 0);           // A_n をそのまま選択入力へ: 入力 k なら Y(7-k)_n が L
  const q = [0, 1, 2, 3, 4].reduce((r, k) => r | (bit(dec, 7 - k) << k), 0b11100000);
  const p = x_n | ((bit(lines_n, 5) ^ bit(lines_n, 6)) << 5) | 0b11000000;
  return 1 ^ hc688(p, q, 0);
}

// 74HC02 の 1 ゲート
export const nor = (a, b) => 1 ^ (a | b);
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
  const bad = b.reduce((r, c) => r | invalid(c), 0);  // 桁ごとの INVALID を 74HC32 でまとめる
  return { digits, cout: cin, bad };
}

// レジスタ A（桁ごとに 74HC173）のクロック 1 回。LOAD_n を G1_n、BAD を G2_n、CLR を CLR へ
export const regStep = (q, w, load_n, clr = 0) => q.map((qi, i) => hc173(qi, w.digits[i], load_n, w.bad, clr));
