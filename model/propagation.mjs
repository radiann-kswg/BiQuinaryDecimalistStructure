const any = d => () => d;
export const DELAY = {  // 型番 → (入力ピン名, 出力ピン名) → ns
  '74x02': any(23), '74x08': any(25), '74x32': any(25), '74x86': any(25), '74x14': any(31),
  '74x138': i => (/^[ABC]$/.test(i) ? 45 : 39),
  '74x139': any(44),
  '74x148': (i, o) => (i === '~{EI}' ? { '~{GS}': 36, '~{EO}': 41 }[o] ?? 49 : { '~{GS}': 48, '~{EO}': 38 }[o] ?? 45),
  '74x688': i => (i === '~{OE}' ? 30 : 53),
  '74x541': i => (/OE/.test(i) ? 38 : 29),  // SN74HC541（SCLS305E p.7）。OE は許可・禁止とも 38
  '74x283': (i, o) => (i === 'CIN' ? { S0: 40, S1: 45, S2: 49, S3: 58, COUT: 49 }[o] : o === 'COUT' ? 49 : 53),
};
// ゲートの番号（1A・~{2G} の 1・2）。番号が違う入力と出力は同じパッケージでも別の回路
export const unit = n => n.replace('~{', '').match(/^\d(?=\D)/)?.[0];
// TC74HC173AP/AF・TC74HC175AP/AF の p.5（VCC 4.5 V、−40〜85 ℃、入力 tr=tf=6 ns）。単位は ns。
export const SEQ = {
  '74x173': { ckq: 29, setup: p => (/G/.test(p) ? 25 : 19), hold: 0, clrq: 29, trem: 5, clearWidth: 19, clockWidth: 19 },
  '74x175': { ckq: 35, setup: () => 19, hold: 0, clrq: 32, trem: 19, clearWidth: 19, clockWidth: 19 },
};
