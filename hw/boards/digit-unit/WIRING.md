# digit-unit 配線表

> `scripts/gen_card.py` による生成物。手で編集せず `card.json` を直して再生成する。

- 名称: 一桁ユニットの試作基板（digit + cell + common + 手動ステップ・入力スイッチ・5 V の入口）
- 実装する役割: 
- 状態: draft
- 回路図: [`digit-unit.kicad_sch`](digit-unit.kicad_sch) / [`svg/digit-unit.svg`](svg/digit-unit.svg)

- 補足: scripts/gen_unit_board.mjs が hw/cards/ の digit・cell・common から組む。手で編集しない。
- 補足: 3 カードの結線は写しただけで変えていない（各部品の from が元のカードと参照名）。カード間は model/card.mjs の unitCards(1) と同じ。
- 補足: 違い: 47 µF は 3 個を 1 個にまとめた。IC の device は所有者が決めた実型番。
- 補足: 足す回路は実機で未確認。scripts/check_unit_board.mjs がデジタルの部分を unitCards(1) と照合する。手動ステップの時定数は sim/step.py の計算（74HC14 のしきい値の上下限と部品の許容差）で、SPICE はかけていない。入口は未検証。
- 補足: 74HC173 は CD74HC173E を想定（上流の照合は東芝 TC74HC173AP の資料。TI の資料との読み合わせは未了）。

## U1 — 74x283（CD74HC283E）

- 役割: 五行の和（mX + B_X + C0）
- pinspec: `hw/pinspec/74x283.json`（SCHS176E / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | S1 | output | `DG_S1` |
| 2 | B1 | input | `B_X1` |
| 3 | A1 | input | `DG_MX1` |
| 4 | S0 | output | `DG_S0` |
| 5 | A0 | input | `Q_X0` |
| 6 | B0 | input | `B_X0` |
| 7 | CIN | input | `DG_C0` |
| 8 | GND | ground | `GND` |
| 9 | COUT | output | （未接続: 和は最大 4+7+1=12 で 16 に届かないので使わない） |
| 10 | S3 | output | `DG_S3` |
| 11 | B3 | input | `GND` |
| 12 | A3 | input | `GND` |
| 13 | S2 | output | `DG_S2` |
| 14 | A2 | input | `DG_MX2` |
| 15 | B2 | input | `B_X2` |
| 16 | VCC | power | `VCC` |

## U2 — 74x283（CD74HC283E）

- 役割: 補正（C5 のとき下位 3 ビットに 3 を足す）
- pinspec: `hw/pinspec/74x283.json`（SCHS176E / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | S1 | output | `R_X1` |
| 2 | B1 | input | `DG_C5` |
| 3 | A1 | input | `DG_S1` |
| 4 | S0 | output | `R_X0` |
| 5 | A0 | input | `DG_S0` |
| 6 | B0 | input | `DG_C5` |
| 7 | CIN | input | `GND` |
| 8 | GND | ground | `GND` |
| 9 | COUT | output | （未接続: 下位 3 ビットだけを使う） |
| 10 | S3 | output | （未接続: 下位 3 ビットだけを使う） |
| 11 | B3 | input | `GND` |
| 12 | A3 | input | `GND` |
| 13 | S2 | output | `R_X2` |
| 14 | A2 | input | `DG_S2` |
| 15 | B2 | input | `GND` |
| 16 | VCC | power | `VCC` |

## U3 — 74x86（SN74HC86N）

- 役割: 補数器（MX1・MX2・MY）と陰陽の半加算（H）
- pinspec: `hw/pinspec/74x86.json`（SCLS100F / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `Q_X1` |
| 2 | 1B | input | `DG_M1` |
| 3 | 1Y | output | `DG_MX1` |
| 4 | 2A | input | `Q_X2` |
| 5 | 2B | input | `DG_M2` |
| 6 | 2Y | output | `DG_MX2` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | `DG_MY` |
| 9 | 3A | input | `Q_Y` |
| 10 | 3B | input | `INV` |
| 11 | 4Y | output | `DG_H` |
| 12 | 4A | input | `DG_MY` |
| 13 | 4B | input | `B_Y` |
| 14 | VCC | power | `VCC` |

## U4 — 74x86（SN74HC86N）

- 役割: 陰陽の和（R_Y）と奇偶（PAR）
- pinspec: `hw/pinspec/74x86.json`（SCLS100F / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `DG_H` |
| 2 | 1B | input | `DG_C5G` |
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
| 2 | 1B | input | `Q_X0` |
| 3 | 1Y | output | `DG_M1` |
| 4 | 2A | input | `MIR` |
| 5 | 2B | input | `DG_N_A10` |
| 6 | 2Y | output | `DG_M2` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | `DG_S210` |
| 9 | 3A | input | `DG_S2` |
| 10 | 3B | input | `DG_S10` |
| 11 | 4Y | output | `DG_C5G` |
| 12 | 4A | input | `DG_C5` |
| 13 | 4B | input | `CE` |
| 14 | VCC | power | `VCC` |

## U6 — 74x08（SN74HC08N）

- 役割: 桁上げ（G・P・COUT）と無効符号の検出（BAD）
- pinspec: `hw/pinspec/74x08.json`（XBLW SN74HC08 (XBLW Version 2.0) / 照合日 2026-11-27 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `DG_MY` |
| 2 | 1B | input | `B_Y` |
| 3 | 1Y | output | `DG_G` |
| 4 | 2A | input | `DG_C5G` |
| 5 | 2B | input | `DG_H` |
| 6 | 2Y | output | `DG_P` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | `COUT` |
| 9 | 3A | input | `CE` |
| 10 | 3B | input | `DG_GP` |
| 11 | 4Y | output | `BAD` |
| 12 | 4A | input | `B_X2` |
| 13 | 4B | input | `DG_BX10` |
| 14 | VCC | power | `VCC` |

## U7 — 74x32（SN74HC32N）

- 役割: C0、C5 検出、桁上げのまとめ（GP）
- pinspec: `hw/pinspec/74x32.json`（SCLS200F / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `K` |
| 2 | 1B | input | `DG_LCING` |
| 3 | 1Y | output | `DG_C0` |
| 4 | 2A | input | `DG_S1` |
| 5 | 2B | input | `DG_S0` |
| 6 | 2Y | output | `DG_S10` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | `DG_C5` |
| 9 | 3A | input | `DG_S3` |
| 10 | 3B | input | `DG_S210` |
| 11 | 4Y | output | `DG_GP` |
| 12 | 4A | input | `DG_G` |
| 13 | 4B | input | `DG_P` |
| 14 | VCC | power | `VCC` |

## U8 — 74x32（SN74HC32N）

- 役割: 無効符号の検出（BX10）
- pinspec: `hw/pinspec/74x32.json`（SCLS200F / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `B_X1` |
| 2 | 1B | input | `B_X0` |
| 3 | 1Y | output | `DG_BX10` |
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
| 1 | 1Y | output | `DG_N_A10` |
| 2 | 1A | input | `Q_X1` |
| 3 | 1B | input | `Q_X0` |
| 4 | 2Y | output | `DG_K_n` |
| 5 | 2A | input | `K` |
| 6 | 2B | input | `K` |
| 7 | GND | ground | `GND` |
| 8 | 3A | input | `DG_K_n` |
| 9 | 3B | input | `CE` |
| 10 | 3Y | output | `DG_LCING` |
| 11 | 4A | input | `GND` |
| 12 | 4B | input | `GND` |
| 13 | 4Y | output | （未接続: 使わないゲートの出力） |
| 14 | VCC | power | `VCC` |

## U10 — 74x173（CD74HC173E）

- 役割: 一桁の保持（1Q〜4Q = X0・X1・X2・Y）
- pinspec: `hw/pinspec/74x173.json`（TC74HC173AP/AF / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | ~{M}（L アクティブ） | input | `GND` |
| 2 | ~{N}（L アクティブ） | input | `GND` |
| 3 | 1Q | tri_state | `Q_X0` |
| 4 | 2Q | tri_state | `Q_X1` |
| 5 | 3Q | tri_state | `Q_X2` |
| 6 | 4Q | tri_state | `Q_Y` |
| 7 | CK | input | `CLK` |
| 8 | GND | ground | `GND` |
| 9 | ~{G1}（L アクティブ） | input | `LOAD_n` |
| 10 | ~{G2}（L アクティブ） | input | `WINH` |
| 11 | 4D | input | `R_Y` |
| 12 | 3D | input | `R_X2` |
| 13 | 2D | input | `R_X1` |
| 14 | 1D | input | `R_X0` |
| 15 | CLR | input | `CLR` |
| 16 | VCC | power | `VCC` |

## U11 — 74x138（SN74HC138N）

- 役割: 五行の復号（Y0_n〜Y4_n = 木〜水）
- pinspec: `hw/pinspec/74x138.json`（SCLS107G / 照合日 2026-11-28 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | A | input | `Q_X0` |
| 2 | B | input | `Q_X1` |
| 3 | C | input | `Q_X2` |
| 4 | ~{G2A}（L アクティブ） | input | `GND` |
| 5 | ~{G2B}（L アクティブ） | input | `GND` |
| 6 | G1 | input | `VCC` |
| 7 | ~{Y7}（L アクティブ） | output | （未接続: X が 7 は無効符号。線を出さない） |
| 8 | GND | ground | `GND` |
| 9 | ~{Y6}（L アクティブ） | output | （未接続: X が 6 は無効符号。線を出さない） |
| 10 | ~{Y5}（L アクティブ） | output | （未接続: X が 5 は無効符号。線を出さない） |
| 11 | ~{Y4}（L アクティブ） | output | `LX_WATER_n` |
| 12 | ~{Y3}（L アクティブ） | output | `LX_METAL_n` |
| 13 | ~{Y2}（L アクティブ） | output | `LX_EARTH_n` |
| 14 | ~{Y1}（L アクティブ） | output | `LX_FIRE_n` |
| 15 | ~{Y0}（L アクティブ） | output | `LX_WOOD_n` |
| 16 | VCC | power | `VCC` |

## U12 — 74x139（SN74HC139N）

- 役割: 陰陽の復号（片側だけ使う。AINV で止める）
- pinspec: `hw/pinspec/74x139.json`（SCLS108E / 照合日 2026-11-28 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | ~{1G}（L アクティブ） | input | `CL_AINV` |
| 2 | 1A | input | `Q_Y` |
| 3 | 1B | input | `GND` |
| 4 | ~{1Y0}（L アクティブ） | output | `LY_MOON_n` |
| 5 | ~{1Y1}（L アクティブ） | output | `LY_SUN_n` |
| 6 | ~{1Y2}（L アクティブ） | output | （未接続: 選択 B を L に固定しているので出ない） |
| 7 | ~{1Y3}（L アクティブ） | output | （未接続: 選択 B を L に固定しているので出ない） |
| 8 | GND | ground | `GND` |
| 9 | ~{2Y3}（L アクティブ） | output | （未接続: 使わない側の出力） |
| 10 | ~{2Y2}（L アクティブ） | output | （未接続: 使わない側の出力） |
| 11 | ~{2Y1}（L アクティブ） | output | （未接続: 使わない側の出力） |
| 12 | ~{2Y0}（L アクティブ） | output | （未接続: 使わない側の出力） |
| 13 | 2B | input | `GND` |
| 14 | 2A | input | `GND` |
| 15 | ~{2G}（L アクティブ） | input | `VCC` |
| 16 | VCC | power | `VCC` |

## U13 — 74x02（SN74HC02N）

- 役割: レジスタの無効符号の検出（NX2・N10・AINV）と停止の要求（FREQ_n）
- pinspec: `hw/pinspec/74x02.json`（SCLS076G / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1Y | output | `CL_NX2` |
| 2 | 1A | input | `Q_X2` |
| 3 | 1B | input | `Q_X2` |
| 4 | 2Y | output | `CL_N10` |
| 5 | 2A | input | `Q_X1` |
| 6 | 2B | input | `Q_X0` |
| 7 | GND | ground | `GND` |
| 8 | 3A | input | `CL_NX2` |
| 9 | 3B | input | `CL_N10` |
| 10 | 3Y | output | `CL_AINV` |
| 11 | 4A | input | `BAD` |
| 12 | 4B | input | `CL_AINV` |
| 13 | 4Y | output | `FREQ0_n` |
| 14 | VCC | power | `VCC` |

## U14 — 74x14（SN74HC14N）

- 役割: リセットの整形（POR・POR_n）と WINH の反転
- pinspec: `hw/pinspec/74x14.json`（XBLW SN74HC14 (XBLW Version 2.0) / 照合日 2026-11-27 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `CM_RCIN` |
| 2 | 1Y | output | `CM_POR` |
| 3 | 2A | input | `CM_POR` |
| 4 | 2Y | output | `POR_n` |
| 5 | 3A | input | `CM_OKALL` |
| 6 | 3Y | output | `WINH` |
| 7 | GND | ground | `GND` |
| 8 | 4Y | output | （未接続: 使わないゲートの出力） |
| 9 | 4A | input | `GND` |
| 10 | 5Y | output | （未接続: 使わないゲートの出力） |
| 11 | 5A | input | `GND` |
| 12 | 6Y | output | （未接続: 使わないゲートの出力） |
| 13 | 6A | input | `GND` |
| 14 | VCC | power | `VCC` |

## U15 — 74x175（74HC175AP）

- 役割: 解除の同期（1・2 段目）と FAULT の保持（3 段目）
- pinspec: `hw/pinspec/74x175.json`（TC74HC175AP/AF / 照合日 2026-12-08 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | ~{CLR}（L アクティブ） | input | `POR_n` |
| 2 | 1Q | output | `CM_SYNC1` |
| 3 | ~{1Q} | output | （未接続: 反転出力は使わない） |
| 4 | 1D | input | `VCC` |
| 5 | 2D | input | `CM_SYNC1` |
| 6 | ~{2Q} | output | `CLR` |
| 7 | 2Q | output | `RUN` |
| 8 | GND | ground | `GND` |
| 9 | CK | input | `CLK` |
| 10 | 3Q | output | `FAULT` |
| 11 | ~{3Q} | output | `CM_FAULT_n` |
| 12 | 3D | input | `WINH` |
| 13 | 4D | input | `GND` |
| 14 | ~{4Q} | output | （未接続: 使わないフリップフロップ） |
| 15 | 4Q | output | （未接続: 使わないフリップフロップ） |
| 16 | VCC | power | `VCC` |

## U16 — 74x08（SN74HC08N）

- 役割: 停止の要求のまとめ（OK01・OK23・OKIN・OKALL）
- pinspec: `hw/pinspec/74x08.json`（XBLW SN74HC08 (XBLW Version 2.0) / 照合日 2026-11-27 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `FREQ0_n` |
| 2 | 1B | input | `FREQ1_n` |
| 3 | 1Y | output | `CM_OK01` |
| 4 | 2A | input | `FREQ2_n` |
| 5 | 2B | input | `FREQ3_n` |
| 6 | 2Y | output | `CM_OK23` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | `CM_OKIN` |
| 9 | 3A | input | `CM_OK01` |
| 10 | 3B | input | `CM_OK23` |
| 11 | 4Y | output | `CM_OKALL` |
| 12 | 4A | input | `CM_OKIN` |
| 13 | 4B | input | `CM_FAULT_n` |
| 14 | VCC | power | `VCC` |

## U17 — 74x14（SN74HC14N）

- 役割: 手動ステップの整形（1 段）。残りの 5 ゲートは使わない
- pinspec: `hw/pinspec/74x14.json`（XBLW SN74HC14 (XBLW Version 2.0) / 照合日 2026-11-27 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `STEP_RC` |
| 2 | 1Y | output | `STEP` |
| 3 | 2A | input | `GND` |
| 4 | 2Y | output | （未接続: 使わないゲートの出力） |
| 5 | 3A | input | `GND` |
| 6 | 3Y | output | （未接続: 使わないゲートの出力） |
| 7 | GND | ground | `GND` |
| 8 | 4Y | output | （未接続: 使わないゲートの出力） |
| 9 | 4A | input | `GND` |
| 10 | 5Y | output | （未接続: 使わないゲートの出力） |
| 11 | 5A | input | `GND` |
| 12 | 6Y | output | （未接続: 使わないゲートの出力） |
| 13 | 6A | input | `GND` |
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
| R1 | R | 1k | `VCC` | `CL_LA_MOON` | 月の LED の電流制限 |
| R2 | R | 1k | `VCC` | `CL_LA_SUN` | 日の LED の電流制限 |
| R3 | R | 1k | `VCC` | `CL_LA_WOOD` | 木の LED の電流制限 |
| R4 | R | 1k | `VCC` | `CL_LA_FIRE` | 火の LED の電流制限 |
| R5 | R | 1k | `VCC` | `CL_LA_EARTH` | 土の LED の電流制限 |
| R6 | R | 1k | `VCC` | `CL_LA_METAL` | 金の LED の電流制限 |
| R7 | R | 1k | `VCC` | `CL_LA_WATER` | 水の LED の電流制限 |
| D1 | LED | 月 | `CL_LA_MOON` | `LY_MOON_n` | 月の表示 |
| D2 | LED | 日 | `CL_LA_SUN` | `LY_SUN_n` | 日の表示 |
| D3 | LED | 木 | `CL_LA_WOOD` | `LX_WOOD_n` | 木の表示 |
| D4 | LED | 火 | `CL_LA_FIRE` | `LX_FIRE_n` | 火の表示 |
| D5 | LED | 土 | `CL_LA_EARTH` | `LX_EARTH_n` | 土の表示 |
| D6 | LED | 金 | `CL_LA_METAL` | `LX_METAL_n` | 金の表示 |
| D7 | LED | 水 | `CL_LA_WATER` | `LX_WATER_n` | 水の表示 |
| C10 | C | 0.1u | `VCC` | `GND` | U1 のパスコン（VCC ピンの近く） |
| C11 | C | 0.1u | `VCC` | `GND` | U2 のパスコン（VCC ピンの近く） |
| C12 | C | 0.1u | `VCC` | `GND` | U3 のパスコン（VCC ピンの近く） |
| C13 | C | 0.1u | `VCC` | `GND` | U4 のパスコン（VCC ピンの近く） |
| R8 | R | 100k | `VCC` | `CM_RC` | リセットの時定数（C1 の充電） |
| C14 | C | 10u | `CM_RC` | `GND` | リセットの時定数（10 µF ±20 % 以内。積層セラミックなら直流バイアスでの目減りを含めて −20 % に収まる品。D11） |
| D8 | D | 1N4148 | `CM_RC` | `VCC` | 電源が落ちたときの C1 の放電 |
| SW1 | SW | 押しボタン | `CM_RC` | `CM_SWR` | 手動リセット |
| R9 | R | 100 | `CM_SWR` | `GND` | 手動リセットの放電電流の制限 |
| R10 | R | 10k | `CM_RC` | `CM_RCIN` | 74HC14 の入力の保護 |
| R11 | R | 10k | `CLK` | `GND` | CLK のプルダウン |
| R12 | R | 1k | `VCC` | `CM_LA_FAULT` | FAULT の LED の電流制限 |
| D9 | LED | FAULT | `CM_LA_FAULT` | `CM_FAULT_n` | FAULT の表示 |
| C15 | C | 0.1u | `VCC` | `GND` | U1 のパスコン（VCC ピンの近く） |
| C16 | C | 0.1u | `VCC` | `GND` | U2 のパスコン（VCC ピンの近く） |
| C17 | C | 0.1u | `VCC` | `GND` | U3 のパスコン（VCC ピンの近く） |
| C18 | C | 0.1u | `VCC` | `GND` | 手動ステップの 74HC14 のパスコン（VCC ピンの近く） |
| R13 | R | 10k | `VCC` | `STEP_SW` | 手動ステップのプルアップ |
| R14 | R | 47k | `STEP_SW` | `STEP_RC` | 手動ステップの時定数と、74HC14 の入力の保護（sim/step.py の計算） |
| C19 | C | 1u | `STEP_RC` | `GND` | 手動ステップの時定数（チャタリングの吸収） |
| SW2 | SW | 押しボタン | `STEP_SW` | `GND` | 手動ステップ（押すとクロックが 1 回立ち上がる） |
| R15 | R | 10k | `GND` | `B_Y` | B_Y のプルダウン（スイッチ OFF で L） |
| R16 | R | 10k | `GND` | `B_X2` | B_X2 のプルダウン（スイッチ OFF で L） |
| R17 | R | 10k | `GND` | `B_X1` | B_X1 のプルダウン（スイッチ OFF で L） |
| R18 | R | 10k | `GND` | `B_X0` | B_X0 のプルダウン（スイッチ OFF で L） |
| R19 | R | 10k | `GND` | `K` | K のプルダウン（スイッチ OFF で L） |
| R20 | R | 10k | `GND` | `MIR` | MIR のプルダウン（スイッチ OFF で L） |
| R21 | R | 10k | `GND` | `INV` | INV のプルダウン（スイッチ OFF で L） |
| R22 | R | 10k | `GND` | `CE` | CE のプルダウン（スイッチ OFF で L） |
| R23 | R | 10k | `GND` | `LOAD_n` | LOAD_n のプルダウン（スイッチ OFF で L） |
| J2 | USBC | USB Type-C（電源だけ） | `VIN` | `USB_CC1` | 5 V の入口 |
| R24 | R | 5.1k | `GND` | `USB_CC1` | USB Type-C の CC1（5 V の給電を受ける側の表示） |
| R25 | R | 5.1k | `GND` | `USB_CC2` | USB Type-C の CC2 |
| F1 | F | 500 mA（自己復帰型） | `VIN` | `VCC` | 入口の過電流の保護 |
| C20 | CP | 47u/16V | `VCC` | `GND` | 基板の電源の平滑（入口の近く。3 カードの 47 µF は 1 個にまとめた） |

## 集合抵抗（共通端子型）

| 参照名 | 値 | 1 番（共通） | 2 番〜（素子） | 役割 |
|---|---|---|---|---|
| RN1 | 10k x4 | `GND` | 2: `FREQ0_n`、3: `FREQ1_n`、4: `FREQ2_n`、5: `FREQ3_n` | FREQ0_n〜FREQ3_n のプルダウン |

## J1 — カードコネクタ（拡張と観測（2.54 mm の 2 × 15）。暫定）

| 端子 | 信号 |
|---:|---|
| 1 | `VCC` |
| 2 | `GND` |
| 3 | `Q_Y` |
| 4 | `Q_X2` |
| 5 | `Q_X1` |
| 6 | `Q_X0` |
| 7 | `R_Y` |
| 8 | `R_X2` |
| 9 | `R_X1` |
| 10 | `R_X0` |
| 11 | `COUT` |
| 12 | `PAR` |
| 13 | `BAD` |
| 14 | `FREQ0_n` |
| 15 | `WINH` |
| 16 | `CLR` |
| 17 | `RUN` |
| 18 | `FAULT` |
| 19 | `POR_n` |
| 20 | `CLK` |
| 21 | `CLK_EXT` |
| 22 | `LY_MOON_n` |
| 23 | `LY_SUN_n` |
| 24 | `LX_WOOD_n` |
| 25 | `LX_FIRE_n` |
| 26 | `LX_EARTH_n` |
| 27 | `LX_METAL_n` |
| 28 | `LX_WATER_n` |
| 29 | `GND` |
| 30 | `GND` |

## ネット一覧

| ネット | 用途 | 接続先 |
|---|---|---|
| `BAD` | digit: B が無効符号（X が 5 以上）のとき H。出力 | U6.11（4Y）、U13.11（4A）、J1（コネクタ） |
| `B_X0` | digit: B の五行。入力 | U1.6（B0）、U8.2（1B）、SW3.17（17）、R18.2（2） |
| `B_X1` | digit: B の五行。入力 | U1.2（B1）、U8.1（1A）、SW3.18（18）、R17.2（2） |
| `B_X2` | digit: B の五行。入力 | U1.15（B2）、U6.12（4A）、SW3.19（19）、R16.2（2） |
| `B_Y` | digit: B の陰陽（素通しの側）。入力 | U3.13（4B）、U6.2（1B）、SW3.20（20）、R15.2（2） |
| `CE` | digit: H で繰り上がりを通す（算術）。L で C5 と COUT を止める（論理）。入力 | U5.13（4B）、U6.9（3A）、U9.9（3B）、SW3.13（13）、R22.2（2） |
| `CLK` | cell: 共通クロック。立ち上がりで書き込む。入力 | U10.7（CK）、U15.9（CK）、R11.1（1）、JP1.2（2）、J1（コネクタ） |
| `CLK_EXT` | 足す回路: 外部クロックの入力（ピンヘッダ） | JP1.3（3）、J1（コネクタ） |
| `CLR` | cell: H でレジスタを 0（月・木）にする。common カードから。入力 | U10.15（CLR）、U15.6（~{2Q}）、J1（コネクタ） |
| `CL_AINV` | cell: レジスタの中身が無効符号（X が 5 以上）のとき H。陰陽の復号も止める | U12.1（~{1G}）、U13.10（3Y）、U13.12（4B） |
| `CL_LA_EARTH` | cell: 土の LED のアノード（抵抗の先） | R5.2（2）、D5.1（A） |
| `CL_LA_FIRE` | cell: 火の LED のアノード（抵抗の先） | R4.2（2）、D4.1（A） |
| `CL_LA_METAL` | cell: 金の LED のアノード（抵抗の先） | R6.2（2）、D6.1（A） |
| `CL_LA_MOON` | cell: 月の LED のアノード（抵抗の先） | R1.2（2）、D1.1（A） |
| `CL_LA_SUN` | cell: 日の LED のアノード（抵抗の先） | R2.2（2）、D2.1（A） |
| `CL_LA_WATER` | cell: 水の LED のアノード（抵抗の先） | R7.2（2）、D7.1（A） |
| `CL_LA_WOOD` | cell: 木の LED のアノード（抵抗の先） | R3.2（2）、D3.1（A） |
| `CL_N10` | cell: nor(Q_X1, Q_X0) | U13.4（2Y）、U13.9（3B） |
| `CL_NX2` | cell: Q_X2 の反転 | U13.1（1Y）、U13.8（3A） |
| `CM_FAULT_n` | common: FAULT の反転。LED を引き込む | U15.11（~{3Q}）、U16.13（4B）、D9.2（K） |
| `CM_LA_FAULT` | common: FAULT の LED のアノード（抵抗の先） | R12.2（2）、D9.1（A） |
| `CM_OK01` | common: FREQ0_n and FREQ1_n | U16.3（1Y）、U16.9（3A） |
| `CM_OK23` | common: FREQ2_n and FREQ3_n | U16.6（2Y）、U16.10（3B） |
| `CM_OKALL` | common: 停止の要求が無く、FAULT も L のとき H | U14.5（3A）、U16.11（4Y） |
| `CM_OKIN` | common: 停止の要求が 1 つも無いとき H | U16.8（3Y）、U16.12（4A） |
| `CM_POR` | common: POR_n の反転（74HC14 の 1 段目） | U14.2（1Y）、U14.3（2A） |
| `CM_RC` | common: リセットの時定数の節点（R1・C1） | R8.2（2）、C14.1（1）、D8.1（A）、SW1.1（1）、R10.1（1） |
| `CM_RCIN` | common: 74HC14 の入力（R3 の先） | U14.1（1A）、R10.2（2） |
| `CM_SWR` | common: SW1 と R2 の間 | SW1.2（2）、R9.1（1） |
| `CM_SYNC1` | common: 解除の同期 1 段目 | U15.2（1Q）、U15.5（2D） |
| `COUT` | digit: 次の十進桁への桁上げ。出力 | U6.8（3Y）、J1（コネクタ） |
| `DG_BX10` | digit: B_X1 or B_X0 | U6.13（4B）、U8.3（1Y） |
| `DG_C0` | digit: 五行の加算の桁上げ入力（CIN or LCING） | U1.7（CIN）、U7.3（1Y） |
| `DG_C5` | digit: 五行の和が 5 以上（半桁の繰り上がり） | U2.2（B1）、U2.6（B0）、U5.12（4A）、U7.8（3Y） |
| `DG_C5G` | digit: C5 and CE。陰陽側へ渡す繰り上がり | U4.2（1B）、U5.11（4Y）、U6.4（2A） |
| `DG_G` | digit: MY and B_Y | U6.3（1Y）、U7.12（4A） |
| `DG_GP` | digit: G or P | U6.10（3B）、U7.11（4Y） |
| `DG_H` | digit: MY xor B_Y | U3.11（4Y）、U4.1（1A）、U6.5（2B） |
| `DG_K_n` | digit: K の反転 | U9.4（2Y）、U9.8（3A） |
| `DG_LCING` | digit: K and not CE。論理のときだけ五行の加算へ入る 1 | U7.2（1B）、U9.10（3Y） |
| `DG_M1` | digit: MIR and A_X0。鏡映で X1 を反転する条件 | U3.2（1B）、U5.3（1Y） |
| `DG_M2` | digit: MIR and N_A10。鏡映で X2 を反転する条件 | U3.5（2B）、U5.6（2Y） |
| `DG_MX1` | digit: 補数器を通した A の五行（X0 はそのまま） | U1.3（A1）、U3.3（1Y） |
| `DG_MX2` | digit: 補数器を通した A の五行（X0 はそのまま） | U1.14（A2）、U3.6（2Y） |
| `DG_MY` | digit: 補数器を通した A の陰陽 | U3.8（3Y）、U3.12（4A）、U6.1（1A） |
| `DG_N_A10` | digit: nor(A_X1, A_X0)。A の五行が 0（木）か 4（水）のとき H | U5.5（2B）、U9.1（1Y） |
| `DG_P` | digit: C5G and H | U6.6（2Y）、U7.13（4B） |
| `DG_S0` | digit: 五行の和（0〜9。無効な B では 12 まで） | U1.4（S0）、U2.5（A0）、U7.5（2B） |
| `DG_S1` | digit: 五行の和（0〜9。無効な B では 12 まで） | U1.1（S1）、U2.3（A1）、U7.4（2A） |
| `DG_S10` | digit: S1 or S0 | U5.10（3B）、U7.6（2Y） |
| `DG_S2` | digit: 五行の和（0〜9。無効な B では 12 まで） | U1.13（S2）、U2.14（A2）、U5.9（3A） |
| `DG_S210` | digit: S2 and S10 | U5.8（3Y）、U7.10（3B） |
| `DG_S3` | digit: 五行の和（0〜9。無効な B では 12 まで） | U1.10（S3）、U7.9（3A） |
| `FAULT` | common: 無効符号を検出したあと、リセットまで H。出力 | U15.10（3Q）、J1（コネクタ） |
| `FREQ0_n` | cell: L で書込みの停止を求める（B か、レジスタの中身が無効）。出力 | U13.13（4Y）、U16.1（1A）、RN1.2（2）、J1（コネクタ） |
| `FREQ1_n` | common: L で書込みの停止を求める（cell カード・check カードから）。入力 | U16.2（1B）、RN1.3（3）、JP2.2（2） |
| `FREQ2_n` | common: L で書込みの停止を求める（cell カード・check カードから）。入力 | U16.4（2A）、RN1.4（4）、JP2.4（4） |
| `FREQ3_n` | common: L で書込みの停止を求める（cell カード・check カードから）。入力 | U16.5（2B）、RN1.5（5）、JP2.6（6） |
| `GND` | グラウンド | U1.8（GND）、U1.11（B3）、U1.12（A3）、U2.7（CIN）、U2.8（GND）、U2.11（B3）、U2.12（A3）、U2.15（B2）、U3.7（GND）、U4.7（GND）、U4.9（3A）、U4.10（3B）、U4.12（4A）、U4.13（4B）、U5.7（GND）、U6.7（GND）、U7.7（GND）、U8.4（2A）、U8.5（2B）、U8.7（GND）、U8.9（3A）、U8.10（3B）、U8.12（4A）、U8.13（4B）、U9.7（GND）、U9.11（4A）、U9.12（4B）、C1.2（2）、C2.2（2）、C3.2（2）、C4.2（2）、C5.2（2）、C6.2（2）、C7.2（2）、C8.2（2）、C9.2（2）、U10.1（~{M}）、U10.2（~{N}）、U10.8（GND）、U11.4（~{G2A}）、U11.5（~{G2B}）、U11.8（GND）、U12.3（1B）、U12.8（GND）、U12.13（2B）、U12.14（2A）、U13.7（GND）、C10.2（2）、C11.2（2）、C12.2（2）、C13.2（2）、U14.7（GND）、U14.9（4A）、U14.11（5A）、U14.13（6A）、U15.8（GND）、U15.13（4D）、U16.7（GND）、C14.2（2）、R9.2（2）、R11.2（2）、RN1.1（COM）、C15.2（2）、C16.2（2）、C17.2（2）、U17.3（2A）、U17.5（3A）、U17.7（GND）、U17.9（4A）、U17.11（5A）、U17.13（6A）、C18.2（2）、C19.2（2）、SW2.2（2）、R15.1（1）、R16.1（1）、R17.1（1）、R18.1（1）、R19.1（1）、R20.1（1）、R21.1（1）、R22.1（1）、R23.1（1）、J2.4（GND）、J2.5（SHIELD）、R24.1（1）、R25.1（1）、J3.2（2）、C20.2（-）、J1（コネクタ）、J1（コネクタ）、J1（コネクタ） |
| `INV` | digit: H で A の陰陽を反転する。入力 | U3.10（3B）、SW3.14（14）、R21.2（2） |
| `K` | digit: 桁上げ入力。最下位桁は K、上位桁は下位桁の COUT。入力 | U7.1（1A）、U9.5（2A）、U9.6（2B）、SW3.16（16）、R19.2（2） |
| `LOAD_n` | cell: L で書込みを指示する（74HC173 の G1_n）。入力 | U10.9（~{G1}）、SW3.12（12）、R23.2（2） |
| `LX_EARTH_n` | cell: 土の線。L で能動（LED が点く）。出力 | U11.13（~{Y2}）、D5.2（K）、J1（コネクタ） |
| `LX_FIRE_n` | cell: 火の線。L で能動（LED が点く）。出力 | U11.14（~{Y1}）、D4.2（K）、J1（コネクタ） |
| `LX_METAL_n` | cell: 金の線。L で能動（LED が点く）。出力 | U11.12（~{Y3}）、D6.2（K）、J1（コネクタ） |
| `LX_WATER_n` | cell: 水の線。L で能動（LED が点く）。出力 | U11.11（~{Y4}）、D7.2（K）、J1（コネクタ） |
| `LX_WOOD_n` | cell: 木の線。L で能動（LED が点く）。出力 | U11.15（~{Y0}）、D3.2（K）、J1（コネクタ） |
| `LY_MOON_n` | cell: 月の線。L で能動（LED が点く）。出力 | U12.4（~{1Y0}）、D1.2（K）、J1（コネクタ） |
| `LY_SUN_n` | cell: 日の線。L で能動（LED が点く）。出力 | U12.5（~{1Y1}）、D2.2（K）、J1（コネクタ） |
| `MIR` | digit: H で A の五行を鏡映する（4−X）。入力 | U5.1（1A）、U5.4（2A）、SW3.15（15）、R20.2（2） |
| `PAR` | digit: 結果の奇偶（R_Y xor R_X0）。出力 | U4.6（2Y）、J1（コネクタ） |
| `POR_n` | common: 電源投入と手動リセットで L（クロックに合わせる前のリセット）。出力 | U14.4（2Y）、U15.1（~{CLR}）、J1（コネクタ） |
| `Q_X0` | digit: A の五行。入力 | U1.5（A0）、U5.2（1B）、U9.3（1B）、U10.3（1Q）、U11.1（A）、U13.6（2B）、J1（コネクタ） |
| `Q_X1` | digit: A の五行。入力 | U3.1（1A）、U9.2（1A）、U10.4（2Q）、U11.2（B）、U13.5（2A）、J1（コネクタ） |
| `Q_X2` | digit: A の五行。入力 | U3.4（2A）、U10.5（3Q）、U11.3（C）、U13.2（1A）、U13.3（1B）、J1（コネクタ） |
| `Q_Y` | digit: A の陰陽（補数器を通る側）。入力 | U3.9（3A）、U10.6（4Q）、U12.2（1A）、J1（コネクタ） |
| `RUN` | common: リセットの解除が済んで H。CLR の反転。出力 | U15.7（2Q）、J1（コネクタ） |
| `R_X0` | digit: 結果の五行。出力 | U2.4（S0）、U4.5（2B）、U10.14（1D）、J1（コネクタ） |
| `R_X1` | digit: 結果の五行。出力 | U2.1（S1）、U10.13（2D）、J1（コネクタ） |
| `R_X2` | digit: 結果の五行。出力 | U2.13（S2）、U10.12（3D）、J1（コネクタ） |
| `R_Y` | digit: 結果の陰陽。出力 | U4.3（1Y）、U4.4（2A）、U10.11（4D）、J1（コネクタ） |
| `STEP` | 足す回路: 手動ステップの出力（押すと立ち上がる） | U17.2（1Y）、JP1.1（1） |
| `STEP_RC` | 足す回路: 手動ステップの時定数の節点（74HC14 の入力） | U17.1（1A）、R14.2（2）、C19.1（1） |
| `STEP_SW` | 足す回路: 手動ステップの押しボタンの節点 | R13.2（2）、R14.1（1）、SW2.1（1） |
| `USB_CC1` | 足す回路: USB Type-C の CC1 | J2.2（CC1）、R24.2（2） |
| `USB_CC2` | 足す回路: USB Type-C の CC2 | J2.3（CC2）、R25.2（2） |
| `VCC` | 5 V 電源 | U1.16（VCC）、U2.16（VCC）、U3.14（VCC）、U4.14（VCC）、U5.14（VCC）、U6.14（VCC）、U7.14（VCC）、U8.14（VCC）、U9.14（VCC）、C1.1（1）、C2.1（1）、C3.1（1）、C4.1（1）、C5.1（1）、C6.1（1）、C7.1（1）、C8.1（1）、C9.1（1）、U10.16（VCC）、U11.6（G1）、U11.16（VCC）、U12.15（~{2G}）、U12.16（VCC）、U13.14（VCC）、R1.1（1）、R2.1（1）、R3.1（1）、R4.1（1）、R5.1（1）、R6.1（1）、R7.1（1）、C10.1（1）、C11.1（1）、C12.1（1）、C13.1（1）、U14.14（VCC）、U15.4（1D）、U15.16（VCC）、U16.14（VCC）、R8.1（1）、D8.2（K）、R12.1（1）、C15.1（1）、C16.1（1）、C17.1（1）、U17.14（VCC）、C18.1（1）、R13.1（1）、SW3.1（1）、SW3.2（2）、SW3.3（3）、SW3.4（4）、SW3.5（5）、SW3.6（6）、SW3.7（7）、SW3.8（8）、SW3.9（9）、SW3.10（10）、JP2.1（1）、JP2.3（3）、JP2.5（5）、F1.2（2）、C20.1（+）、J1（コネクタ） |
| `VIN` | 足す回路: ヒューズの手前の 5 V | J2.1（VBUS）、J3.1（1）、F1.1（1） |
| `WINH` | cell: H で書込みを止める（74HC173 の G2_n）。common カードから。入力 | U10.10（~{G2}）、U14.6（3Y）、U15.12（3D）、J1（コネクタ） |

## 検査結果

- 警告なし
