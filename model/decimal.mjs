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
