export function packDigit(d) {
  if (!Number.isInteger(d) || d < 0 || d > 9) throw new RangeError('decimal digit');
  return (d >= 5 ? 8 : 0) | (d % 5);
}

export function unpackDigit(code) {
  if (!Number.isInteger(code) || code < 0 || code > 15 || (code & 7) > 4)
    throw new RangeError('invalid compact digit');
  return 5 * (code >> 3) + (code & 7);
}

export function validLines(lines) {
  return Number.isInteger(lines) && lines >= 0 && lines < 128 &&
    [1, 2].includes(lines >> 5) && [1, 2, 4, 8, 16].includes(lines & 31);
}

export function addDigit(a, b, cin = 0) {
  unpackDigit(a);
  unpackDigit(b);
  if (cin !== 0 && cin !== 1) throw new RangeError('carry');
  const s5 = (a & 7) + (b & 7) + cin;
  const c5 = Number(s5 >= 5);
  const s2 = (a >> 3) + (b >> 3) + c5;
  return { code: ((s2 & 1) << 3) | (s5 - 5 * c5), halfCarry: c5, carry: s2 >> 1 };
}

// 現行方式（既定）では X を相生順の番号（木0 火1 土2 金3 水4）としても読み、相生は add5(x, 1)、相剋は add5(x, 2)。
// 月令配当では X は余りのままにし、下の「月令配当」の変換を通してから五行の演算に渡す。
const phase = x => {
  if (!Number.isInteger(x) || x < 0 || x > 4) throw new RangeError('phase');
  return x;
};
export const add5 = (a, b) => (phase(a) + phase(b)) % 5;
export const rel5 = (a, b) => (phase(b) - phase(a) + 5) % 5; // 0比和 1 aがbを生む 2 aがbを剋す 3 bがaを剋す 4 bがaを生む
export const mul5 = (a, b) => (phase(a) * phase(b)) % 5;
export const mir5 = x => 4 - phase(x);
// 勝・負: 関係が奇数（a が b を生む、b が a を剋す）なら b が勝つ
export const win5 = (a, b) => rel5(a, b) % 2 ? b : a;
export const lose5 = (a, b) => rel5(a, b) % 2 ? a : b;

// 奇偶 P = d mod 2 = Y xor X0
export function parity(code) {
  unpackDigit(code);
  return (code >> 3) ^ (code & 1);
}

// 桁の XOR: 繰り上がり c5 と cout を止めた和（陰陽は XOR、五行は和）
export function xorDigit(a, b) {
  unpackDigit(a);
  unpackDigit(b);
  return ((a ^ b) & 8) | add5(a & 7, b & 7);
}

// 月令配当（docs/ARCHITECTURE.md「月令の五行配当」）。現行方式とは別の読みで、同じ利用側で混在させない。
// 余り X=0..4 の行は 土・水・火・木・金（d=5 土/0、6 水/1、7 火/2、8 木/3、9 金/4）。
// 五行の演算には相生順の番号 F（木0 火1 土2 金3 水4）を渡す。十進加算・桁の XOR・奇偶は X のまま。
export const GETSUREI_F = Object.freeze([2, 4, 1, 0, 3]);         // X → F
export const GETSUREI_X = Object.freeze([3, 2, 0, 4, 1]);         // F → X
export const xToF = x => GETSUREI_F[phase(x)];                    // 0..4 の整数以外は RangeError（剰余で丸めない）
export const fToX = f => GETSUREI_X[phase(f)];
export const genX = x => fToX((xToF(x) + 1) % 5);                 // 相生。X 順に [4, 3, 0, 2, 1]
export const ovcX = x => fToX((xToF(x) + 2) % 5);                 // 相剋。X 順に [1, 2, 4, 0, 3]
export const relX = (a, b) => rel5(xToF(a), xToF(b));             // 関係の番号 0..4（行ではないので X へ戻さない）
export const winX = (a, b) => fToX(win5(xToF(a), xToF(b)));
export const loseX = (a, b) => fToX(lose5(xToF(a), xToF(b)));
export const mirX = x => fToX(mir5(xToF(x)));                     // 土を軸とする鏡映。九の補数の 4−X とは別
// 桁の相生・相剋: Y（bit3）を保ち、X だけを進める。無効な符号は RangeError
export function genDigit(code) {
  unpackDigit(code);
  return (code & 8) | genX(code & 7);
}
export function ovcDigit(code) {
  unpackDigit(code);
  return (code & 8) | ovcX(code & 7);
}
