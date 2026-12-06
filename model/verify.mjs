import assert from 'node:assert/strict';
import {addDigit, add5, mir5, mul5, packDigit as p, parity, rel5, unpackDigit as u, validLines, xorDigit} from './decimal.mjs';
import {digitSlice, displayLines, invalid, linesOk, regStep, wordSlice} from './gates.mjs';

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
}
for (const [a, b] of ['木土','土水','水火','火金','金木'].map(ix)) {
  assert.deepEqual([add5(a, 2), rel5(a, b), rel5(b, a)], [b, 2, 3]);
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
  }
}

assert.deepEqual([rel5(...ix('木金')), rel5(...ix('火水'))], [3, 3]);  // 十字配置で向かい合う組は相剋（金剋木、水剋火）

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
    assert.equal(w.bad, 0);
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
// レジスタ A: クリアで 0。有効な値からは、どんな B・制御でも次の値は有効。無効な B では書き換わらない
assert.deepEqual(regStep([7, 15], {digits: [5, 6], bad: 0}, 0, 1), [0, 0]);
for (let a = 0; a < 100; a += 7) for (let B0 = 0; B0 < 16; B0++) for (let B1 = 0; B1 < 16; B1++) for (let ctl = 0; ctl < 16; ctl++) {
  const [mir, inv, ce, k] = [3, 2, 1, 0].map(i => (ctl >> i) & 1), A = word(a);
  const w = wordSlice({a: A, b: [B0, B1], mir, inv, ce, k}), q = regStep(A, w, 0);
  assert.equal(w.bad, invalid(B0) | invalid(B1));
  assert.deepEqual(q, w.bad ? A : w.digits);
  assert.ok(q.every(c => !invalid(c)));
  assert.deepEqual(regStep(A, w, 1), A);                            // LOAD_n が H なら保持
}
console.log(`PASS: ${n1} single-digit and ${n2} two-digit sums, 16 compact codes, 128 line states, 70 flips, five-phase logic, parity view, adder equations, gate-level slice, 16 control combinations, guarded register`);
