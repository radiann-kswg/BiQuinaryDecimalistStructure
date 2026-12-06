import assert from 'node:assert/strict';
import {addDigit, packDigit as p, unpackDigit as u, validLines} from './decimal.mjs';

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
console.log(`PASS: ${n1} single-digit and ${n2} two-digit sums, 16 compact codes, 128 line states, 70 flips`);
