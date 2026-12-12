import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {addDigit, add5, lose5, mir5, mul5, packDigit as p, parity, rel5, unpackDigit as u, validLines, win5, xorDigit} from './decimal.mjs';
import {fToX, genDigit, genX, GETSUREI_F, GETSUREI_X, loseX, mirX, ovcDigit, ovcX, relX, winX, xToF} from './decimal.mjs';
import {verifyCards} from './verify_cards.mjs';
import {getsureiDisplayLines, getsureiLines as gLines, getsureiLinesIn as gLinesIn} from './gates.mjs';
import {digitSlice, displayLines, invalid, linesOk, unitOut, unitStep, wordSlice, WIRE5, wire5Level, wire5Rx, wire5Taps, wire5Tx} from './gates.mjs';

const codes = Array.from({length:16}, (_, c) => c).filter(c => {
  try { return p(u(c)) === c; } catch { return false; }
});
assert.deepEqual(codes, [0,1,2,3,4,8,9,10,11,12]);
const all = Array.from({length:128}, (_, i) => i);
const good = all.filter(validLines);
assert.equal(good.length, 10);
assert.equal(all.filter(x => !validLines(x) && x.toString(2).replace(/0/g, '').length === 2).length, 11);
for (const x of good) for (let bit=0;bit<7;bit++) assert.equal(validLines(x ^ (1<<bit)),false);
let n1=0,n2=0;
for(let a=0;a<100;a++) for(let b=0;b<100;b++) for(let cin=0;cin<2;cin++){
  const lo=addDigit(p(a%10), p(b%10), cin);
  const hi=addDigit(p(Math.floor(a/10)), p(Math.floor(b/10)), lo.carry);
  assert.equal(100*hi.carry+10*u(hi.code)+u(lo.code),a+b+cin);
  if(a<10&&b<10){assert.equal(10*lo.carry+u(lo.code),a+b+cin);n1++}
  n2++;
}
for (const d of codes) {
  assert.equal(u(((1-(d>>3))<<3)|(4-(d&7))), 9-u(d));
  assert.equal(u(addDigit(d,p(1)).code),(u(d)+1)%10);
}

// 五行の論理演算（相生順）
const ix = s => [...s].map(c => '木火土金水'.indexOf(c));
for (const [a, b] of ['木火','火土','土金','金水','水木'].map(ix)) {
  assert.deepEqual([add5(a, 1), rel5(a, b), rel5(b, a)], [b, 1, 4]);
  assert.deepEqual([win5(a, b), lose5(a, b)], [b, a]);             // 相生の組は生じられる側が勝つ
}
for (const [a, b] of ['木土','土水','水火','火金','金木'].map(ix)) {
  assert.deepEqual([add5(a, 2), rel5(a, b), rel5(b, a)], [b, 2, 3]);
  assert.deepEqual([win5(a, b), lose5(a, b)], [a, b]);             // 相剋の組は剋す側が勝つ
}
const rotl5 = v => ((v << 1) | (v >> 4)) & 31;
const rev5 = v => [0,1,2,3,4].reduce((r, i) => r | (((v >> i) & 1) << (4 - i)), 0);
for (let a = 0; a < 5; a++) {
  assert.equal(rotl5(1 << a), 1 << add5(a, 1));                    // 2+5線: 相生は巡回
  assert.equal(rev5(1 << a), 1 << mir5(a));                        // 2+5線: 鏡映は逆順
  assert.equal(((+!a) << 2) | ((((a >> 1) ^ a) & 1) << 1) | (a & 1), mir5(a)); // 鏡映の3ビット論理
  for (let b = 0; b < 5; b++) {
    assert.equal(rel5(a, b), add5(add5(b, mir5(a)), 1));           // 関係 = 鏡映して+1
    assert.equal(mul5(2, add5(a, 1)), add5(mul5(2, a), 2));        // ×2 は相生を相剋へ写す
    assert.equal(mir5(Math.min(a, b)), Math.max(mir5(a), mir5(b))); // ド・モルガン則
    const t = rel5(b, a), t4 = mul5(mul5(t, t), mul5(t, t));
    assert.equal(rel5(t4, 1), Number(a === b));                    // 指示関数 1-(a-b)^4
    assert.deepEqual([win5(a, b), lose5(a, b)], [win5(b, a), lose5(b, a)]);   // 勝・負の交換律
    assert.deepEqual([win5(a, lose5(a, b)), lose5(a, win5(a, b))], [a, a]);   // 吸収律
    assert.equal(mir5(win5(a, b)), lose5(mir5(a), mir5(b)));       // 鏡映は勝と負を入れ替える
    assert.equal(win5(a, b), rel5(a, b) & 1 ? b : a);              // 関係の最下位ビットで選ぶ
  }
}

assert.deepEqual([rel5(...ix('木金')), rel5(...ix('火水'))], [3, 3]);  // 十字配置で向かい合う組は相剋（金剋木、水剋火）
assert.notEqual(win5(win5(0, 1), 2), win5(0, win5(1, 2)));         // 勝は結合律を満たさない（木・火・土）

// quint/（quint-logic サブモジュール）を取得してあれば、そのソフトウェア実装が上の定義と同じかを確かめる
const quintUrl = new URL('../quint/js/quint.js', import.meta.url);
let quintNote = 'quint-logic not checked out (skipped)';
if (existsSync(quintUrl)) {
  const q = await import(quintUrl);
  for (let a = 0; a < 5; a++) {
    assert.deepEqual([q.generate(a), q.overcome(a), q.overcomeBy(a), q.generatedBy(a), q.mirror(a)],
      [add5(a, 1), add5(a, 2), add5(a, 3), add5(a, 4), mir5(a)]);
    for (let b = 0; b < 5; b++) {
      assert.deepEqual([q.add(a, b), q.relation(a, b), q.multiply(a, b), q.min(a, b), q.max(a, b), q.prevail(a, b), q.succumb(a, b)],
        [add5(a, b), rel5(a, b), mul5(a, b), Math.min(a, b), Math.max(a, b), win5(a, b), lose5(a, b)]);
      // not・and・or は鏡映・小・大の別名、xor は Kleene 流の max(min(a, ¬b), min(¬a, b))（桁の XOR とは別物）
      assert.deepEqual([q.not(a), q.and(a, b), q.or(a, b), q.xor(a, b)],
        [mir5(a), Math.min(a, b), Math.max(a, b), Math.max(Math.min(a, mir5(b)), Math.min(mir5(a), b))]);
    }
  }
  quintNote = 'quint-logic agrees on 200 cases';
}

// 平衡 5 進の読み s = X−2 と符号つきの関係 r（docs/ARCHITECTURE.md「兄弟パッケージとの接点」）
const srel5 = (a, b) => (rel5(a, b) + 2) % 5 - 2;
for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) {
  const r = srel5(a, b);
  assert.deepEqual([Math.sign(r), Math.abs(r)], [[0, 1, 1, -1, -1][rel5(a, b)], [0, 1, 2, 2, 1][rel5(a, b)]]); // 符号が向き、絶対値が生（1）・剋（2）
  assert.equal(srel5(mir5(a), mir5(b)), -r || 0);                  // 鏡映は向きだけを逆にする
  assert.equal(win5(a, b) === b && a !== b, r === 1 || r === -2);  // B が勝つのは +1 と −2
}
// radix/（balanced-radix サブモジュール）を取得してあれば、平衡 5 進の演算と RAID 風の P が上の対応どおりかを確かめる
const radixUrl = new URL('../radix/js/balanced-radix.js', import.meta.url);
let radixNote = 'balanced-radix not checked out (skipped)';
if (existsSync(radixUrl)) {
  const R = await import(radixUrl);
  const one = x => R.fromUnsigned(5, [x]), sOf = w => w.digits[0], xOf = w => R.toUnsigned(w)[0];
  let n = 0;
  for (let a = 0; a < 5; a++) {
    assert.equal(sOf(one(a)), a - 2);                                // 土が 0
    assert.equal(xOf(R.negate(one(a))), mir5(a));                    // 鏡映 = 符号反転
    assert.equal(xOf(R.add(one(a), one(3)).word), add5(a, 1));       // 相生 = 1（s で）を足して桁上げを捨てる
    for (let b = 0; b < 5; b++, n++) {
      assert.deepEqual([xOf(R.and(one(a), one(b))), xOf(R.or(one(a), one(b)))], [Math.min(a, b), Math.max(a, b)]);
      assert.equal(xOf(R.add(one(a), one(b)).word), (a + b + 3) % 5); // 平衡の和は土が単位元
      assert.equal(sOf(R.subtract(one(b), one(a)).word), srel5(a, b)); // 差 sB−sA が符号つきの関係
    }
  }
  for (const cols of [[0, 3], [4, 1, 2], [2, 2, 4, 0], [3, 1, 4, 1, 0]]) {   // P の五行は ΣX − 2(n−1)
    const sum = cols.reduce((t, c) => t + c, 0);
    const p = R.parity(cols.map(one));
    assert.equal(xOf(p), ((sum - 2 * (cols.length - 1)) % 5 + 5) % 5);
    cols.forEach((c, k) => assert.equal(xOf(R.recover(cols.map((d, i) => (i === k ? null : one(d))), p, null)[k]), c)); // 1 列の復元
    n++;
  }
  radixNote = `balanced-radix agrees on ${n} cases`;
}

// RAID 風の保守: P は全列の桁の XOR、失われた 1 列は残りの桁の XOR S と P の関係で戻る（桁スライスの関係モード）
let raid = 0;
for (let m = 0; m < 1000; m++) {                                    // 十進桁 3 列の全 1000 通り
  const ds = [m % 10, Math.floor(m / 10) % 10, Math.floor(m / 100)].map(p), P = ds.reduce(xorDigit);
  for (let k = 0; k < 3; k++, raid++) {
    const S = ds.filter((_, i) => i !== k).reduce(xorDigit);
    assert.equal(digitSlice({a: S, b: P, mir: 1, ce: 0, lcin: 1}).code, ds[k]);
  }
}

// 奇偶の読みと桁の論理演算、283二段の加算式
for (let a = 0; a < 10; a++) {
  const A = p(a);
  assert.equal(parity(A), a % 2);
  assert.equal((5 * parity(A) + 6 * (A & 7)) % 10, a);
  assert.equal(u(xorDigit(A, p(5))), (a + 5) % 10);                // 転 = 5 との XOR
  assert.equal(parity(p(9 - a)), 1 - parity(A));                   // 九の補数で奇偶も反転
  for (let b = 0; b < 10; b++) {
    const B = p(b), s = p((a + b) % 10), m = p((a * b) % 10);
    assert.deepEqual([parity(s), s & 7], [parity(A) ^ parity(B), add5(A & 7, B & 7)]);
    assert.deepEqual([parity(m), m & 7], [parity(A) & parity(B), mul5(A & 7, B & 7)]);
    for (let cin = 0; cin < 2; cin++) {
      const r = addDigit(A, B, cin);
      const s5 = (A & 7) + (B & 7) + cin;                          // 一段目の4ビット和 S3..S0
      const c5 = (s5 >> 3) | ((s5 >> 2) & ((s5 >> 1) | s5) & 1);   // S3 or (S2 and (S1 or S0))
      const x = ((s5 & 7) + 3 * c5) & 7;                           // 二段目: 下位3ビットに+3
      const y = (A >> 3) ^ (B >> 3) ^ c5, cout = ((A >> 3) & (B >> 3)) | (c5 & ((A >> 3) ^ (B >> 3)));
      assert.deepEqual([(y << 3) | x, c5, cout], [r.code, r.halfCarry, r.carry]);
      if (!cin) assert.equal(xorDigit(A, B), r.code ^ (c5 << 3));  // 算術との差は c5 だけ
    }
  }
}

// IC 単位の構造モデル（gates.mjs）と正本モデルの照合
for (let c = 0; c < 16; c++) {
  assert.equal(invalid(c), Number(!codes.includes(c)));
  const lit = ~displayLines(c) & 127;                               // 点灯している線
  if (invalid(c)) assert.equal(lit, 0);                             // 無効符号は全消灯
  else assert.equal(lit, ((c >> 3 ? 2 : 1) << 5) | (1 << (c & 7)));
}
for (const x of all) assert.equal(linesOk(~x & 127), Number(validLines(x)));
for (const A of codes) for (const B of codes) {
  for (let cin = 0; cin < 2; cin++) {                               // 十進加算
    const g = digitSlice({a: A, b: B, cin}), r = addDigit(A, B, cin);
    assert.deepEqual([g.code, g.c5, g.cout, g.parity], [r.code, r.halfCarry, r.carry, parity(r.code)]);
  }
  const x = digitSlice({a: A, b: B, ce: 0});                        // 桁の XOR
  assert.deepEqual([x.code, x.cout], [xorDigit(A, B), 0]);
  const r = digitSlice({a: A, b: B, mir: 1, ce: 0, lcin: 1});       // 関係 XB−XA、陰陽は XOR
  assert.deepEqual([r.code, r.cout], [((A ^ B) & 8) | rel5(A & 7, B & 7), 0]);
}
for (const A of codes) {
  const Y = A & 8, X = A & 7, op = o => digitSlice({a: A, b: 0, ce: 0, ...o}).code;
  assert.equal(digitSlice({a: A, b: p(1), ce: 0}).code, Y | add5(X, 1));  // 相生
  assert.equal(digitSlice({a: A, b: p(2), ce: 0}).code, Y | add5(X, 2));  // 相剋
  assert.equal(op({lcin: 1}), Y | add5(X, 1));                      // 相生は lcin でも同じ
  assert.equal(digitSlice({a: A, b: p(4), ce: 0}).code, Y | add5(X, 4));  // 生じる元
  assert.equal(digitSlice({a: A, b: p(3), ce: 0}).code, Y | add5(X, 3));  // 剋す元
  assert.equal(op({mir: 1}), Y | mir5(X));                          // 鏡映
  assert.equal(op({inv: 1}), (Y ^ 8) | X);                          // 転
  assert.equal(u(op({mir: 1, inv: 1})), 9 - u(A));                  // 九の補数
}
for (let a = 0; a < 100; a++) for (let b = 0; b < 100; b++) {       // 二桁の十進減算 b−a
  const lo = digitSlice({a: p(a % 10), b: p(b % 10), cin: 1, mir: 1, inv: 1});
  const hi = digitSlice({a: p(Math.floor(a / 10)), b: p(Math.floor(b / 10)), cin: lo.cout, mir: 1, inv: 1});
  assert.equal(10 * u(hi.code) + u(lo.code), (b - a + 100) % 100);
  assert.equal(hi.cout, Number(b >= a));
}

// 制御の全組み合わせ（MIR・INV・CE・K の 16 通り）が定義どおりに動く。二桁、全 100×100
const cmp = (c, mir, inv) => (c ^ (inv << 3)) & 8 | (mir ? mir5(c & 7) : c & 7);
const word = v => [p(v % 10), p(Math.floor(v / 10))], val = d => 10 * u(d[1]) + u(d[0]);
for (let ctl = 0; ctl < 16; ctl++) {
  const [mir, inv, ce, k] = [3, 2, 1, 0].map(i => (ctl >> i) & 1);
  for (let a = 0; a < 100; a++) for (let b = 0; b < 100; b++) {
    const A = word(a), B = word(b), w = wordSlice({a: A, b: B, mir, inv, ce, k});
    const Ac = A.map(c => cmp(c, mir, inv));
    assert.deepEqual(w.bad, [0, 0]);
    if (ce) {                                                       // 算術: B + 補数器を通した A + K
      const s = b + val(Ac) + k;
      assert.deepEqual([val(w.digits), w.cout], [s % 100, Math.floor(s / 100)]);
    } else {                                                        // 論理: 桁ごとに (Y の XOR, X の和 + K)、桁上げ無し
      assert.deepEqual([w.digits, w.cout], [Ac.map((c, i) => ((c ^ B[i]) & 8) | add5(add5(c & 7, B[i] & 7), k)), 0]);
    }
  }
}
// 安全側: 有効な A と有効な B からは、桁スライスの制御線をどう組み合わせても有効な符号しか出ない
let masked = 0;
for (const A of codes) for (let B = 0; B < 16; B++) for (let c = 0; c < 32; c++) {
  const [mir, inv, ce, cin, lcin] = [4, 3, 2, 1, 0].map(i => (c >> i) & 1);
  const r = digitSlice({a: A, b: B, cin, mir, inv, ce, lcin});
  if (!invalid(B)) assert.equal(invalid(r.code), 0);
  else if (!invalid(r.code)) masked++;                              // 無効な B が有効に見える結果を作る場合がある
}
assert.ok(masked > 0);                                              // だから結果ではなく B の側で止める
// 一桁ユニット（二桁ぶん）: リセット、書込み、無効符号での停止と FAULT の保持
const RUN = {sync1: 1, run: 1, fault: 0};
{ // リセットで全桁が 0、FAULT も解除。解除はクロック 2 回のあとで、全桁が同じ立ち上がりから書ける（R4）
  let st = unitStep({q: [7, 15], s: {sync1: 1, run: 1, fault: 1}}, {b: [1, 1], por_n: 0});
  assert.deepEqual(st, {q: [0, 0], s: {sync1: 0, run: 0, fault: 0}});
  st = unitStep(st, {b: [1, 1]}); assert.deepEqual([st.q, st.s.run], [[0, 0], 0]);
  st = unitStep(st, {b: [1, 1]}); assert.deepEqual([st.q, st.s.run], [[0, 0], 1]);
  st = unitStep(st, {b: [1, 1]}); assert.deepEqual(st, {q: [1, 1], s: RUN});
}
let unitCases = 0;
for (let a = 0; a < 100; a += 7) for (let B0 = 0; B0 < 16; B0++) for (let B1 = 0; B1 < 16; B1++) for (let ctl = 0; ctl < 32; ctl++) {
  const [load_n, mir, inv, ce, k] = [4, 3, 2, 1, 0].map(i => (ctl >> i) & 1), A = word(a), b = [B0, B1];
  const bad = invalid(B0) | invalid(B1), inp = {b, load_n, mir, inv, ce, k};
  const o = unitOut({q: A, s: RUN}, inp), n = unitStep({q: A, s: RUN}, inp);
  assert.deepEqual([o.winh, o.fault, o.clr], [bad, 0, 0]);
  assert.deepEqual(n.q, bad || load_n ? A : o.r);                   // 無効な B か LOAD_n が H なら保持（R2・R5）
  assert.ok(n.q.every(c => !invalid(c)));
  assert.equal(n.s.fault, bad);                                     // 有効な A と B からは FAULT にならない（R6）
  const f = unitStep({q: A, s: {...RUN, fault: 1}}, inp);           // FAULT の間は書けず、FAULT も続く（R5）
  assert.deepEqual(f, {q: A, s: {...RUN, fault: 1}});
  unitCases++;
}
for (let Q0 = 0; Q0 < 16; Q0++) for (let Q1 = 0; Q1 < 16; Q1++) {    // レジスタの中身が無効なら、有効な B でも止まる（D9）
  const bad = invalid(Q0) | invalid(Q1), n = unitStep({q: [Q0, Q1], s: RUN}, {b: [1, 2], ce: 0});
  assert.equal(n.s.fault, bad);
  if (bad) assert.deepEqual(n.q, [Q0, Q1]);
}
// 実験: 五行 1 線（docs/WIRE5.md）。名目値では、送った五行だけが受信側で能動になる
const w5r = Array(6).fill(WIRE5.r), w5taps = wire5Taps(WIRE5.ladder);
for (let x = 0; x < 8; x++) {
  const v = wire5Level(wire5Tx(x), w5r, WIRE5.rg), rx = wire5Rx(v, w5taps);
  assert.ok(Math.abs(v - (Math.min(x, 5) + 1) / 11) < 1e-12);       // 木〜水は 1/11〜5/11、無効符号は 6/11
  assert.deepEqual(rx, x < 5 ? {lines_n: displayLines(x) & 31, wbad: 0} : {lines_n: 31, wbad: 1});
}
for (const v of [0, 1]) assert.deepEqual(wire5Rx(v, w5taps), {lines_n: 31, wbad: 1});  // 断線・GND 短絡と VCC 短絡
// 誤差の見積り。部品を決めたら実物の値に合わせる
const W5 = {
  tol: 0.01,    // 抵抗の許容差
  ron: 165,     // 74HC 出力の抵抗の上限 [Ω]（4 mA で 0.66 V の降下に相当）
  vos: 0.012,   // コンパレータのしきい値のずれ [V]（オフセットと入力バイアス電流のぶん）
  vcc: 4.75,    // VCC の下限 [V]
};
// 分圧は各抵抗について単調なので、最悪値は許容差の両端の組み合わせ（2^7 通り）に出る
const corners = (nom, lo, hi, f) => {
  let min = Infinity, max = -Infinity;
  for (let m = 0; m < 1 << nom.length; m++) {
    const v = f(nom.map((r, i) => (m >> i) & 1 ? hi(r, i) : lo(r, i)));
    min = Math.min(min, v), max = Math.max(max, v);
  }
  return [min, max];
};
const down = r => r * (1 - W5.tol), up = r => r * (1 + W5.tol);
const w5th = [0, 1, 2, 3, 4, 5].map(k => corners(WIRE5.ladder, down, up, l => wire5Taps(l)[k]));
const w5lv = [1, 2, 3, 4, 5, 6].map(n => corners([...w5r, WIRE5.rg], down,
  (r, i) => up(r) + (i > 0 && i < 6 ? W5.ron : 0),                  // 1 本目は VCC 直結、7 本目は終端
  rs => wire5Level(wire5Tx(Math.min(n - 1, 5)), rs.slice(0, 6), rs[6])));
let w5margin = Math.min(w5th[0][0], 1 - w5th[5][1]);                // 0 V と VCC から最寄りのしきい値まで
w5lv.forEach(([lo, hi], i) => {                                     // i+1 段の電圧と、その上下のしきい値
  w5margin = Math.min(w5margin, lo - w5th[i][1], i < 5 ? w5th[i + 1][0] - hi : Infinity);
});
w5margin = w5margin * W5.vcc - W5.vos;
assert.ok(w5margin > 0.05, `five-level wire margin ${w5margin}`);    // 残りは GND の電位差と雑音のぶん
// 月令配当（docs/ARCHITECTURE.md「月令の五行配当」）。期待値は実装から計算し直さず、固定した表で書く
let gk = 0;                                                         // 月令の検査件数
const eq = (actual, expected) => { assert.deepEqual(actual, expected); gk++; };
const bad = (f, ...args) => { assert.throws(() => f(...args), RangeError); gk++; };
const five = [0, 1, 2, 3, 4], ten = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const GYO = '木火土金水', ROW = '土水火木金';                       // F の順の行名、X の順の行名
eq([GETSUREI_F, GETSUREI_X], [[2, 4, 1, 0, 3], [3, 2, 0, 4, 1]]);
eq([Object.isFrozen(GETSUREI_F), Object.isFrozen(GETSUREI_X)], [true, true]);
eq(ten.map(d => GYO[xToF(p(d) & 7)]).join(''), '土水火木金土水火木金');  // 0土 1水 2火 3木 4金 5土 6水 7火 8木 9金
eq(ten.map(d => xToF(p(d) & 7)), [2, 4, 1, 0, 3, 2, 4, 1, 0, 3]);
eq(ten.map(d => u((p(d) & 8) | fToX(xToF(p(d) & 7)))), ten);        // 全 10 桁の順逆の往復
eq([five.map(x => fToX(xToF(x))), five.map(f => xToF(fToX(f)))], [five, five]);
eq([fToX(0), 5 + fToX(0), p(5 + fToX(0))], [3, 8, 0xB]);            // 日・木は F=0 → X=3 → d=8 → code=0xB
for (const f of [xToF, fToX, genX, ovcX, mirX]) for (const v of [-1, 5, 1.5, '1', undefined]) bad(f, v);
for (const f of [relX, winX, loseX]) { bad(f, 5, 0); bad(f, 0, '1'); }
for (const f of [genDigit, ovcDigit]) for (const c of [5, 6, 7, 13, 14, 15, 16, -1]) bad(f, c);
// 相生・相剋を X の順に。相生は 土→金、水→木、火→土、木→火、金→水、相剋は 土→水、水→火、火→金、木→土、金→木
eq([five.map(genX), five.map(ovcX), five.map(mirX)], [[4, 3, 0, 2, 1], [1, 2, 4, 0, 3], [0, 3, 4, 1, 2]]);
const orbit = (f, d) => [0, 1, 2, 3, 4].reduce(r => [...r, u(f(p(r.at(-1))))], [d]);
eq(orbit(genDigit, 8), [8, 7, 5, 9, 6, 8]);                         // 相生の 5 周期（日側）木→火→土→金→水
eq(orbit(genDigit, 3), [3, 2, 0, 4, 1, 3]);                         // 相生の 5 周期（月側）
eq(orbit(ovcDigit, 8), [8, 5, 6, 7, 9, 8]);                         // 相剋の 5 周期（日側）木→土→水→火→金
eq(orbit(ovcDigit, 3), [3, 0, 1, 2, 4, 3]);                         // 相剋の 5 周期（月側）
eq(ten.map(d => [genDigit(p(d)) >> 3, ovcDigit(p(d)) >> 3]), ten.map(d => [+(d >= 5), +(d >= 5)]));  // Y を保つ
// 行の全 25 組。添字は X（土0 水1 火2 木3 金4）。関係は 0 比和 / 1 a が b を生む / 2 a が b を剋す / 3 b が a を剋す / 4 b が a を生む
const REL_X = [[0, 2, 4, 3, 1], [3, 0, 2, 1, 4], [1, 3, 0, 4, 2], [2, 4, 1, 0, 3], [4, 1, 3, 2, 0]];
const WIN_X = [[0, 0, 0, 3, 4], [0, 1, 1, 3, 1], [0, 1, 2, 2, 2], [3, 3, 2, 3, 4], [4, 1, 2, 4, 4]];
const LOSE_X = [[0, 1, 2, 0, 0], [1, 1, 2, 1, 4], [2, 2, 2, 3, 4], [0, 1, 3, 3, 3], [0, 4, 4, 3, 4]];
for (const a of five) for (const b of five) eq([relX(a, b), winX(a, b), loseX(a, b)], [REL_X[a][b], WIN_X[a][b], LOSE_X[a][b]]);
// 同じ 25 組を行名から照合する（行名と X の対応の取り違えを、上の表とは独立に検出する）
const rx = s => [...s].map(c => ROW.indexOf(c));
for (const c of ROW) eq([relX(...rx(c + c)), winX(...rx(c + c)), loseX(...rx(c + c))], [0, ...rx(c + c)]);
for (const [a, b] of ['木火', '火土', '土金', '金水', '水木'].map(rx)) {   // 相生の組は生じられる側が勝つ
  eq([genX(a), relX(a, b), relX(b, a)], [b, 1, 4]);
  eq([winX(a, b), loseX(a, b), winX(b, a), loseX(b, a)], [b, a, b, a]);
}
for (const [a, b] of ['木土', '土水', '水火', '火金', '金木'].map(rx)) {   // 相剋の組は剋す側が勝つ
  eq([ovcX(a), relX(a, b), relX(b, a)], [b, 2, 3]);
  eq([winX(a, b), loseX(a, b), winX(b, a), loseX(b, a)], [a, b, a, b]);
}
eq(rx('土水火木金'), five);
eq([...'土水火木金'].map(c => ROW[mirX(ROW.indexOf(c))]).join(''), '土木金水火');  // 土を軸に 木↔水、火↔金
// 演算の区別: 十進加算・桁の XOR・九の補数は X のまま
eq([u(addDigit(p(8), p(1)).code), u(genDigit(p(8))), u(ovcDigit(p(8)))], [9, 7, 5]);  // 8 の INC は 9、相生は 7、相剋は 5
eq([addDigit(p(4), p(1)), addDigit(p(9), p(1))],
  [{code: 8, halfCarry: 1, carry: 0}, {code: 0, halfCarry: 1, carry: 1}]);   // 4→5、9→0（桁上げ 1）
eq([addDigit(p(8), p(7)), xorDigit(p(8), p(7))], [{code: 8, halfCarry: 1, carry: 1}, 0]);  // 8+7=15、桁の XOR は 0
eq(ten.map(d => u(((1 - (p(d) >> 3)) << 3) | (4 - (p(d) & 7)))), [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);  // 九の補数は 9−d
eq(five.map(x => genX(x) === add5(x, 1)), [false, false, false, false, false]);  // 相生は X+1 ではない
eq(five.map(x => ovcX(x) === add5(x, 2)), [false, false, true, true, false]);    // 相剋は X+2 ではない（X=2・3 だけ値が重なる）
eq(five.map(x => mirX(x) === 4 - x), [false, true, false, true, false]);         // 鏡映は 4−X ではない
// 奇偶は P = Y xor (X&1) のまま。F の下位ビットで読むと誤る（6 は日・水で偶数）
eq(ten.map(d => parity(p(d))), [0, 1, 0, 1, 0, 1, 0, 1, 0, 1]);
eq([parity(p(6)), (p(6) >> 3) ^ (xToF(p(6) & 7) & 1)], [0, 1]);
// 2+5 線: 月令の表示は、下位 5 線のビット X をビット f[X] へ置換し、上位 2 線を保つ（出口での線の置換）
const getsureiLines = (v, f = GETSUREI_F) => (v & 0x60) | five.reduce((r, x) => r | (((v >> x) & 1) << f[x]), 0);
for (const v of all) eq(validLines(getsureiLines(v)), validLines(v));      // 全 128 状態で妥当性は変わらない
eq(all.filter(v => validLines(getsureiLines(v))).length, 10);
// 正論理、bit0 木・1 火・2 土・3 金・4 水・5 月・6 日。d=0..9 の点灯位置（表から手計算した固定値）
const LINES_POS = [0x24, 0x30, 0x22, 0x21, 0x28, 0x44, 0x50, 0x42, 0x41, 0x48];
// Issue #2 の負論理 7 ビット列（bit6 から 日・月・水・金・土・火・木）
const LINES_NEG = [0x5B, 0x4F, 0x5D, 0x5E, 0x57, 0x3B, 0x2F, 0x3D, 0x3E, 0x37];
const linesOf = d => (d >= 5 ? 0x40 : 0x20) | (1 << (d % 5));      // 現行の 2+5 線（正論理）
eq(ten.map(d => getsureiLines(linesOf(d))), LINES_POS);
eq(LINES_NEG.map(v => v ^ 0x7F), LINES_POS);
eq(ten.map(d => getsureiLines(displayLines(p(d)) ^ 0x7F) ^ 0x7F), LINES_NEG);  // 既存の表示出力に置換を掛けた値
eq([displayLines(p(8)), linesOf(8) ^ 0x7F], [0x37, 0x37]);          // 既存の出力は変えない（8 は 0x37 のまま）
eq(ten.map(d => 'x木火土金水'[1 + Math.log2(LINES_POS[d] & 31)] + '月日'[LINES_POS[d] >> 6]).join(' '),
  '土月 水月 火月 木月 金月 土日 水日 火日 木日 金日');             // 行名と点灯位置の独立な照合
// 誤配線の検出: 置換なし・逆向きの置換・二重の置換は、どれも妥当性検査を通るが固定値と食い違う
for (const wrong of [v => v, v => getsureiLines(v, GETSUREI_X), v => getsureiLines(getsureiLines(v))]) {
  eq(ten.every(d => validLines(wrong(linesOf(d)))), true);
  assert.notDeepEqual(ten.map(d => wrong(linesOf(d))), LINES_POS); gk++;
}
// 表示の出口（model/gates.mjs の getsureiLines・getsureiLinesIn・getsureiDisplayLines）。上のローカル関数は独立した照合として残す
for (const v of all) {
  eq([gLines(v), gLinesIn(gLines(v)), gLines(gLinesIn(v))], [getsureiLines(v), v, v]);   // ローカル実装と一致、順逆の往復は恒等
  eq([linesOk(gLines(v)), linesOk(gLinesIn(v))], [linesOk(v), linesOk(v)]);              // 検査の結果は置換の前後で変わらない
}
eq(ten.map(d => getsureiDisplayLines(p(d))), LINES_NEG);            // d=0..9 の月令出力（負論理）
eq(ten.map(d => gLinesIn(LINES_NEG[d])), ten.map(d => displayLines(p(d))));  // 入力側の逆変換で既存の線へ戻る
eq(ten.map(d => displayLines(p(d))), [0x5E, 0x5D, 0x5B, 0x57, 0x4F, 0x3E, 0x3D, 0x3B, 0x37, 0x2F]);  // 既存の出力 10 値は不変
eq([gLines(0x7F), gLinesIn(0x7F), linesOk(0x7F)], [0x7F, 0x7F, 0]); // 空表示は置換しても 0x7F で、検査は通らない
for (const f of [gLines, gLinesIn]) for (const v of [128, -1, 1.5, '1', undefined, 0x80 | displayLines(0)]) bad(f, v);
for (const c of [5, 6, 7, 13, 14, 15, 16, -1, 1.5]) bad(getsureiDisplayLines, c);
eq([displayLines(16), displayLines(0), linesOk(0x80 | displayLines(0))], [0x5E, 0x5E, 1]);  // 既存の関数は範囲外を切り詰める（現状の固定）
for (const wrong of [d => displayLines(p(d)), d => gLinesIn(displayLines(p(d))), d => gLines(getsureiDisplayLines(p(d)))]) {
  eq(ten.every(d => linesOk(wrong(d))), true);                      // 置換なし・逆向き・二重は検査を通るが
  assert.notDeepEqual(ten.map(wrong), LINES_NEG); gk++;             // 固定値と食い違う
}
// quint/ があれば、quint-logic を F で使うと月令の操作と一致することを確かめる
let getsureiNote = 'quint-logic not checked out (skipped)';
if (existsSync(quintUrl)) {
  const q = await import(quintUrl);
  for (const a of five) {
    eq([q.generate(xToF(a)), q.overcome(xToF(a)), q.mirror(xToF(a))], [xToF(genX(a)), xToF(ovcX(a)), xToF(mirX(a))]);
    for (const b of five) eq([q.relation(xToF(a), xToF(b)), q.prevail(xToF(a), xToF(b)), q.succumb(xToF(a), xToF(b))],
      [relX(a, b), xToF(winX(a, b)), xToF(loseX(a, b))]);
  }
  getsureiNote = 'quint-logic agrees through F';
}
console.log(`PASS: ${n1} single-digit and ${n2} two-digit sums, 16 compact codes, 128 line states, 70 flips, five-phase logic, parity view, adder equations, gate-level slice, 16 control combinations, ${unitCases} unit steps, ${verifyCards()}, ${raid} RAID-style recoveries, five-level wire (worst-case margin ${Math.round(w5margin * 1000)} mV), ${quintNote}, ${radixNote}, ${gk} getsurei checks (${getsureiNote})`);
