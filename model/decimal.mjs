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

// 五行 X は相生順（木0 火1 土2 金3 水4）。相生は add5(x, 1)、相剋は add5(x, 2)。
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
