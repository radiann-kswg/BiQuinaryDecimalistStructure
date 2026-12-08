# digit 配線表

> `scripts/gen_card.py` による生成物。手で編集せず `card.json` を直して再生成する。

- 名称: 十進桁スライス（一桁ぶんの演算）
- 実装する役割: DIGIT
- 状態: draft
- 回路図: [`digit.kicad_sch`](digit.kicad_sch) / [`svg/digit.svg`](svg/digit.svg)

- 補足: 式（論理の仕様）の正本は docs/ELECTRICAL.md の 3 章（十進桁スライス）、部品のピン結線の正本はこの card.json。式を変えるときは、この結線と model/gates.mjs の digitSlice を同じ式に直す。
- 補足: 同じカードを桁の数だけ並べる。最下位桁の CIN には K を、上位桁の CIN には下位桁の COUT をつなぐ。K・MIR・INV・CE は全桁に共通。
- 補足: K の整形（LCING = K and not CE）は U9 の余りゲートでカードごとに作る。最下位桁では C0 = K or LCING = K になる。
- 補足: BAD は桁ごとの出力。同じ桁の cell カードの BAD へ入れる（全桁ぶんのまとめは common カード）。
- 補足: 使わないゲートの入力は GND へつなぐ（74HC の入力は開放にしない）。
- 補足: カードコネクタは暫定（2.54 mm ピッチの 2 × 12 ピンヘッダを想定）。基板の形を決めるときに確定する。
- 補足: model/verify.mjs が、この card.json の結線を IC の動作モデルでつないで評価し、ゲート単位のモデルと全入力（8192 通り）で照合する。

## U1 — 74x283（CD74HC283E）

- 役割: 五行の和（mX + B_X + C0）
- pinspec: `hw/pinspec/74x283.json`（SCHS176E / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | S1 | output | `S1` |
| 2 | B1 | input | `B_X1` |
| 3 | A1 | input | `MX1` |
| 4 | S0 | output | `S0` |
| 5 | A0 | input | `A_X0` |
| 6 | B0 | input | `B_X0` |
| 7 | CIN | input | `C0` |
| 8 | GND | ground | `GND` |
| 9 | COUT | output | （未接続: 和は最大 4+7+1=12 で 16 に届かないので使わない） |
| 10 | S3 | output | `S3` |
| 11 | B3 | input | `GND` |
| 12 | A3 | input | `GND` |
| 13 | S2 | output | `S2` |
| 14 | A2 | input | `MX2` |
| 15 | B2 | input | `B_X2` |
| 16 | VCC | power | `VCC` |

## U2 — 74x283（CD74HC283E）

- 役割: 補正（C5 のとき下位 3 ビットに 3 を足す）
- pinspec: `hw/pinspec/74x283.json`（SCHS176E / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | S1 | output | `R_X1` |
| 2 | B1 | input | `C5` |
| 3 | A1 | input | `S1` |
| 4 | S0 | output | `R_X0` |
| 5 | A0 | input | `S0` |
| 6 | B0 | input | `C5` |
| 7 | CIN | input | `GND` |
| 8 | GND | ground | `GND` |
| 9 | COUT | output | （未接続: 下位 3 ビットだけを使う） |
| 10 | S3 | output | （未接続: 下位 3 ビットだけを使う） |
| 11 | B3 | input | `GND` |
| 12 | A3 | input | `GND` |
| 13 | S2 | output | `R_X2` |
| 14 | A2 | input | `S2` |
| 15 | B2 | input | `GND` |
| 16 | VCC | power | `VCC` |

## U3 — 74x86（SN74HC86N）

- 役割: 補数器（MX1・MX2・MY）と陰陽の半加算（H）
- pinspec: `hw/pinspec/74x86.json`（SCLS100F / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `A_X1` |
| 2 | 1B | input | `M1` |
| 3 | 1Y | output | `MX1` |
| 4 | 2A | input | `A_X2` |
| 5 | 2B | input | `M2` |
| 6 | 2Y | output | `MX2` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | `MY` |
| 9 | 3A | input | `A_Y` |
| 10 | 3B | input | `INV` |
| 11 | 4Y | output | `H` |
| 12 | 4A | input | `MY` |
| 13 | 4B | input | `B_Y` |
| 14 | VCC | power | `VCC` |

## U4 — 74x86（SN74HC86N）

- 役割: 陰陽の和（R_Y）と奇偶（PAR）
- pinspec: `hw/pinspec/74x86.json`（SCLS100F / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `H` |
| 2 | 1B | input | `C5G` |
| 3 | 1Y | output | `R_Y` |
| 4 | 2A | input | `R_Y` |
| 5 | 2B | input | `R_X0` |
| 6 | 2Y | output | `PAR` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | （未接続: 使わないゲートの出力） |
| 9 | 3A | input | `GND` |
| 10 | 3B | input | `GND` |
| 11 | 4Y | output | （未接続: 使わないゲートの出力） |
| 12 | 4A | input | `GND` |
| 13 | 4B | input | `GND` |
| 14 | VCC | power | `VCC` |

## U5 — 74x08（SN74HC08N）

- 役割: 鏡映の項（M1・M2）、C5 検出、繰り上がりの門（C5G）
- pinspec: `hw/pinspec/74x08.json`（XBLW SN74HC08 (XBLW Version 2.0) / 照合日 2026-11-27 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `MIR` |
| 2 | 1B | input | `A_X0` |
| 3 | 1Y | output | `M1` |
| 4 | 2A | input | `MIR` |
| 5 | 2B | input | `N_A10` |
| 6 | 2Y | output | `M2` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | `S210` |
| 9 | 3A | input | `S2` |
| 10 | 3B | input | `S10` |
| 11 | 4Y | output | `C5G` |
| 12 | 4A | input | `C5` |
| 13 | 4B | input | `CE` |
| 14 | VCC | power | `VCC` |

## U6 — 74x08（SN74HC08N）

- 役割: 桁上げ（G・P・COUT）と無効符号の検出（BAD）
- pinspec: `hw/pinspec/74x08.json`（XBLW SN74HC08 (XBLW Version 2.0) / 照合日 2026-11-27 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `MY` |
| 2 | 1B | input | `B_Y` |
| 3 | 1Y | output | `G` |
| 4 | 2A | input | `C5G` |
| 5 | 2B | input | `H` |
| 6 | 2Y | output | `P` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | `COUT` |
| 9 | 3A | input | `CE` |
| 10 | 3B | input | `GP` |
| 11 | 4Y | output | `BAD` |
| 12 | 4A | input | `B_X2` |
| 13 | 4B | input | `BX10` |
| 14 | VCC | power | `VCC` |

## U7 — 74x32（SN74HC32N）

- 役割: C0、C5 検出、桁上げのまとめ（GP）
- pinspec: `hw/pinspec/74x32.json`（SCLS200F / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `CIN` |
| 2 | 1B | input | `LCING` |
| 3 | 1Y | output | `C0` |
| 4 | 2A | input | `S1` |
| 5 | 2B | input | `S0` |
| 6 | 2Y | output | `S10` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | `C5` |
| 9 | 3A | input | `S3` |
| 10 | 3B | input | `S210` |
| 11 | 4Y | output | `GP` |
| 12 | 4A | input | `G` |
| 13 | 4B | input | `P` |
| 14 | VCC | power | `VCC` |

## U8 — 74x32（SN74HC32N）

- 役割: 無効符号の検出（BX10）
- pinspec: `hw/pinspec/74x32.json`（SCLS200F / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `B_X1` |
| 2 | 1B | input | `B_X0` |
| 3 | 1Y | output | `BX10` |
| 4 | 2A | input | `GND` |
| 5 | 2B | input | `GND` |
| 6 | 2Y | output | （未接続: 使わないゲートの出力） |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | （未接続: 使わないゲートの出力） |
| 9 | 3A | input | `GND` |
| 10 | 3B | input | `GND` |
| 11 | 4Y | output | （未接続: 使わないゲートの出力） |
| 12 | 4A | input | `GND` |
| 13 | 4B | input | `GND` |
| 14 | VCC | power | `VCC` |

## U9 — 74x02（SN74HC02N）

- 役割: 鏡映の項（N_A10）と K の整形（K_n・LCING）
- pinspec: `hw/pinspec/74x02.json`（SCLS076G / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1Y | output | `N_A10` |
| 2 | 1A | input | `A_X1` |
| 3 | 1B | input | `A_X0` |
| 4 | 2Y | output | `K_n` |
| 5 | 2A | input | `K` |
| 6 | 2B | input | `K` |
| 7 | GND | ground | `GND` |
| 8 | 3A | input | `K_n` |
| 9 | 3B | input | `CE` |
| 10 | 3Y | output | `LCING` |
| 11 | 4A | input | `GND` |
| 12 | 4B | input | `GND` |
| 13 | 4Y | output | （未接続: 使わないゲートの出力） |
| 14 | VCC | power | `VCC` |

## 受動部品

| 参照名 | 種類 | 値 | 1 番 | 2 番 | 役割 |
|---|---|---|---|---|---|
| C1 | C | 0.1u | `VCC` | `GND` | U1 のパスコン（VCC ピンの近く） |
| C2 | C | 0.1u | `VCC` | `GND` | U2 のパスコン（VCC ピンの近く） |
| C3 | C | 0.1u | `VCC` | `GND` | U3 のパスコン（VCC ピンの近く） |
| C4 | C | 0.1u | `VCC` | `GND` | U4 のパスコン（VCC ピンの近く） |
| C5 | C | 0.1u | `VCC` | `GND` | U5 のパスコン（VCC ピンの近く） |
| C6 | C | 0.1u | `VCC` | `GND` | U6 のパスコン（VCC ピンの近く） |
| C7 | C | 0.1u | `VCC` | `GND` | U7 のパスコン（VCC ピンの近く） |
| C8 | C | 0.1u | `VCC` | `GND` | U8 のパスコン（VCC ピンの近く） |
| C9 | C | 0.1u | `VCC` | `GND` | U9 のパスコン（VCC ピンの近く） |
| C10 | CP | 47u/16V | `VCC` | `GND` | カードの電源の平滑（接続口の近く） |

## J1 — カードコネクタ（暫定 2 × 12（24 極）。VCC 2・GND 2）

| 端子 | 信号 |
|---:|---|
| 1 | `VCC` |
| 2 | `GND` |
| 3 | `A_Y` |
| 4 | `A_X2` |
| 5 | `A_X1` |
| 6 | `A_X0` |
| 7 | `B_Y` |
| 8 | `B_X2` |
| 9 | `B_X1` |
| 10 | `B_X0` |
| 11 | `CIN` |
| 12 | `K` |
| 13 | `MIR` |
| 14 | `INV` |
| 15 | `CE` |
| 16 | `R_Y` |
| 17 | `R_X2` |
| 18 | `R_X1` |
| 19 | `R_X0` |
| 20 | `COUT` |
| 21 | `PAR` |
| 22 | `BAD` |
| 23 | `GND` |
| 24 | `VCC` |

## ネット一覧

| ネット | 用途 | 接続先 |
|---|---|---|
| `A_X0` | A の五行。入力 | U1.5（A0）、U5.2（1B）、U9.3（1B）、J1（コネクタ） |
| `A_X1` | A の五行。入力 | U3.1（1A）、U9.2（1A）、J1（コネクタ） |
| `A_X2` | A の五行。入力 | U3.4（2A）、J1（コネクタ） |
| `A_Y` | A の陰陽（補数器を通る側）。入力 | U3.9（3A）、J1（コネクタ） |
| `BAD` | B が無効符号（X が 5 以上）のとき H。出力 | U6.11（4Y）、J1（コネクタ） |
| `BX10` | B_X1 or B_X0 | U6.13（4B）、U8.3（1Y） |
| `B_X0` | B の五行。入力 | U1.6（B0）、U8.2（1B）、J1（コネクタ） |
| `B_X1` | B の五行。入力 | U1.2（B1）、U8.1（1A）、J1（コネクタ） |
| `B_X2` | B の五行。入力 | U1.15（B2）、U6.12（4A）、J1（コネクタ） |
| `B_Y` | B の陰陽（素通しの側）。入力 | U3.13（4B）、U6.2（1B）、J1（コネクタ） |
| `C0` | 五行の加算の桁上げ入力（CIN or LCING） | U1.7（CIN）、U7.3（1Y） |
| `C5` | 五行の和が 5 以上（半桁の繰り上がり） | U2.2（B1）、U2.6（B0）、U5.12（4A）、U7.8（3Y） |
| `C5G` | C5 and CE。陰陽側へ渡す繰り上がり | U4.2（1B）、U5.11（4Y）、U6.4（2A） |
| `CE` | H で繰り上がりを通す（算術）。L で C5 と COUT を止める（論理）。入力 | U5.13（4B）、U6.9（3A）、U9.9（3B）、J1（コネクタ） |
| `CIN` | 桁上げ入力。最下位桁は K、上位桁は下位桁の COUT。入力 | U7.1（1A）、J1（コネクタ） |
| `COUT` | 次の十進桁への桁上げ。出力 | U6.8（3Y）、J1（コネクタ） |
| `G` | MY and B_Y | U6.3（1Y）、U7.12（4A） |
| `GND` | グラウンド | U1.8（GND）、U1.11（B3）、U1.12（A3）、U2.7（CIN）、U2.8（GND）、U2.11（B3）、U2.12（A3）、U2.15（B2）、U3.7（GND）、U4.7（GND）、U4.9（3A）、U4.10（3B）、U4.12（4A）、U4.13（4B）、U5.7（GND）、U6.7（GND）、U7.7（GND）、U8.4（2A）、U8.5（2B）、U8.7（GND）、U8.9（3A）、U8.10（3B）、U8.12（4A）、U8.13（4B）、U9.7（GND）、U9.11（4A）、U9.12（4B）、C1.2（2）、C2.2（2）、C3.2（2）、C4.2（2）、C5.2（2）、C6.2（2）、C7.2（2）、C8.2（2）、C9.2（2）、C10.2（-）、J1（コネクタ）、J1（コネクタ） |
| `GP` | G or P | U6.10（3B）、U7.11（4Y） |
| `H` | MY xor B_Y | U3.11（4Y）、U4.1（1A）、U6.5（2B） |
| `INV` | H で A の陰陽を反転する。入力 | U3.10（3B）、J1（コネクタ） |
| `K` | 1 を足す。算術では最下位桁へ、論理では各桁へ入る。入力 | U9.5（2A）、U9.6（2B）、J1（コネクタ） |
| `K_n` | K の反転 | U9.4（2Y）、U9.8（3A） |
| `LCING` | K and not CE。論理のときだけ五行の加算へ入る 1 | U7.2（1B）、U9.10（3Y） |
| `M1` | MIR and A_X0。鏡映で X1 を反転する条件 | U3.2（1B）、U5.3（1Y） |
| `M2` | MIR and N_A10。鏡映で X2 を反転する条件 | U3.5（2B）、U5.6（2Y） |
| `MIR` | H で A の五行を鏡映する（4−X）。入力 | U5.1（1A）、U5.4（2A）、J1（コネクタ） |
| `MX1` | 補数器を通した A の五行（X0 はそのまま） | U1.3（A1）、U3.3（1Y） |
| `MX2` | 補数器を通した A の五行（X0 はそのまま） | U1.14（A2）、U3.6（2Y） |
| `MY` | 補数器を通した A の陰陽 | U3.8（3Y）、U3.12（4A）、U6.1（1A） |
| `N_A10` | nor(A_X1, A_X0)。A の五行が 0（木）か 4（水）のとき H | U5.5（2B）、U9.1（1Y） |
| `P` | C5G and H | U6.6（2Y）、U7.13（4B） |
| `PAR` | 結果の奇偶（R_Y xor R_X0）。出力 | U4.6（2Y）、J1（コネクタ） |
| `R_X0` | 結果の五行。出力 | U2.4（S0）、U4.5（2B）、J1（コネクタ） |
| `R_X1` | 結果の五行。出力 | U2.1（S1）、J1（コネクタ） |
| `R_X2` | 結果の五行。出力 | U2.13（S2）、J1（コネクタ） |
| `R_Y` | 結果の陰陽。出力 | U4.3（1Y）、U4.4（2A）、J1（コネクタ） |
| `S0` | 五行の和（0〜9。無効な B では 12 まで） | U1.4（S0）、U2.5（A0）、U7.5（2B） |
| `S1` | 五行の和（0〜9。無効な B では 12 まで） | U1.1（S1）、U2.3（A1）、U7.4（2A） |
| `S10` | S1 or S0 | U5.10（3B）、U7.6（2Y） |
| `S2` | 五行の和（0〜9。無効な B では 12 まで） | U1.13（S2）、U2.14（A2）、U5.9（3A） |
| `S210` | S2 and S10 | U5.8（3Y）、U7.10（3B） |
| `S3` | 五行の和（0〜9。無効な B では 12 まで） | U1.10（S3）、U7.9（3A） |
| `VCC` | 5 V 電源 | U1.16（VCC）、U2.16（VCC）、U3.14（VCC）、U4.14（VCC）、U5.14（VCC）、U6.14（VCC）、U7.14（VCC）、U8.14（VCC）、U9.14（VCC）、C1.1（1）、C2.1（1）、C3.1（1）、C4.1（1）、C5.1（1）、C6.1（1）、C7.1（1）、C8.1（1）、C9.1（1）、C10.1（+）、J1（コネクタ）、J1（コネクタ） |

## 検査結果

- 警告なし
