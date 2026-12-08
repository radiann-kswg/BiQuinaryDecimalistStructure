# cell 配線表

> `scripts/gen_card.py` による生成物。手で編集せず `card.json` を直して再生成する。

- 名称: 桁セル（一桁ぶんの保持と表示）
- 実装する役割: CELL
- 状態: draft
- 回路図: [`cell.kicad_sch`](cell.kicad_sch) / [`svg/cell.svg`](svg/cell.svg)

- 補足: 結線の正本は docs/ELECTRICAL.md の 4 章。式を変えるときは model/gates.mjs の cellOut も同じ結線に直す。
- 補足: 同じカードを桁の数だけ並べる。D には digit カードの R、Q は digit カードの A へ戻す。BAD には同じ桁の digit カードの BAD を入れる。
- 補足: CLK・LOAD_n・WINH・CLR は全桁に共通。WINH と CLR は common カードから受ける。FREQ_n は桁ごとに common カードの FREQ0_n〜FREQ3_n へ渡す。
- 補足: 74HC173 の出力制御 M_n・N_n は GND に固定する（出力は常に有効）。
- 補足: LED は線ごとに VCC 側へ抵抗と直列に置き、復号器の出力で引き込む。抵抗値は VF の低い色（赤・黄・緑）で 1 kΩ、高い色（白・青）で 680 Ω（docs/ELECTRICAL.md 4 章）。card.json の値は 1 kΩ で、色を決めたら置き換える。
- 補足: 使わないゲートと復号器の入力は VCC か GND へつなぐ（74HC の入力は開放にしない）。
- 補足: カードコネクタは暫定（2.54 mm ピッチの 2 × 13 ピンヘッダを想定）。基板の形を決めるときに確定する。
- 補足: model/verify.mjs が、この card.json の結線を IC の動作モデルでつないで評価し、ゲート単位のモデルと全状態・全入力で照合する。

## U1 — 74x173（TC74HC173AP（東芝の資料で照合。所持品は SOP の TC74HC173AF。実型番は未決））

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
| 11 | 4D | input | `D_Y` |
| 12 | 3D | input | `D_X2` |
| 13 | 2D | input | `D_X1` |
| 14 | 1D | input | `D_X0` |
| 15 | CLR | input | `CLR` |
| 16 | VCC | power | `VCC` |

## U2 — 74x138（SN74HC138N）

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

## U3 — 74x139（SN74HC139N）

- 役割: 陰陽の復号（片側だけ使う。AINV で止める）
- pinspec: `hw/pinspec/74x139.json`（SCLS108E / 照合日 2026-11-28 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | ~{1G}（L アクティブ） | input | `AINV` |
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

## U4 — 74x02（SN74HC02N）

- 役割: レジスタの無効符号の検出（NX2・N10・AINV）と停止の要求（FREQ_n）
- pinspec: `hw/pinspec/74x02.json`（SCLS076G / 照合日 2026-12-06 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1Y | output | `NX2` |
| 2 | 1A | input | `Q_X2` |
| 3 | 1B | input | `Q_X2` |
| 4 | 2Y | output | `N10` |
| 5 | 2A | input | `Q_X1` |
| 6 | 2B | input | `Q_X0` |
| 7 | GND | ground | `GND` |
| 8 | 3A | input | `NX2` |
| 9 | 3B | input | `N10` |
| 10 | 3Y | output | `AINV` |
| 11 | 4A | input | `BAD` |
| 12 | 4B | input | `AINV` |
| 13 | 4Y | output | `FREQ_n` |
| 14 | VCC | power | `VCC` |

## 受動部品

| 参照名 | 種類 | 値 | 1 番 | 2 番 | 役割 |
|---|---|---|---|---|---|
| R1 | R | 1k | `VCC` | `LA_MOON` | 月の LED の電流制限 |
| R2 | R | 1k | `VCC` | `LA_SUN` | 日の LED の電流制限 |
| R3 | R | 1k | `VCC` | `LA_WOOD` | 木の LED の電流制限 |
| R4 | R | 1k | `VCC` | `LA_FIRE` | 火の LED の電流制限 |
| R5 | R | 1k | `VCC` | `LA_EARTH` | 土の LED の電流制限 |
| R6 | R | 1k | `VCC` | `LA_METAL` | 金の LED の電流制限 |
| R7 | R | 1k | `VCC` | `LA_WATER` | 水の LED の電流制限 |
| D1 | LED | 月 | `LA_MOON` | `LY_MOON_n` | 月の表示 |
| D2 | LED | 日 | `LA_SUN` | `LY_SUN_n` | 日の表示 |
| D3 | LED | 木 | `LA_WOOD` | `LX_WOOD_n` | 木の表示 |
| D4 | LED | 火 | `LA_FIRE` | `LX_FIRE_n` | 火の表示 |
| D5 | LED | 土 | `LA_EARTH` | `LX_EARTH_n` | 土の表示 |
| D6 | LED | 金 | `LA_METAL` | `LX_METAL_n` | 金の表示 |
| D7 | LED | 水 | `LA_WATER` | `LX_WATER_n` | 水の表示 |
| C1 | C | 0.1u | `VCC` | `GND` | U1 のパスコン（VCC ピンの近く） |
| C2 | C | 0.1u | `VCC` | `GND` | U2 のパスコン（VCC ピンの近く） |
| C3 | C | 0.1u | `VCC` | `GND` | U3 のパスコン（VCC ピンの近く） |
| C4 | C | 0.1u | `VCC` | `GND` | U4 のパスコン（VCC ピンの近く） |
| C5 | CP | 47u/16V | `VCC` | `GND` | カードの電源の平滑（接続口の近く） |

## J1 — カードコネクタ（暫定 2 × 13（26 極）。VCC 2・GND 2）

| 端子 | 信号 |
|---:|---|
| 1 | `VCC` |
| 2 | `GND` |
| 3 | `D_Y` |
| 4 | `D_X2` |
| 5 | `D_X1` |
| 6 | `D_X0` |
| 7 | `Q_Y` |
| 8 | `Q_X2` |
| 9 | `Q_X1` |
| 10 | `Q_X0` |
| 11 | `CLK` |
| 12 | `LOAD_n` |
| 13 | `WINH` |
| 14 | `CLR` |
| 15 | `BAD` |
| 16 | `FREQ_n` |
| 17 | `LY_MOON_n` |
| 18 | `LY_SUN_n` |
| 19 | `LX_WOOD_n` |
| 20 | `LX_FIRE_n` |
| 21 | `LX_EARTH_n` |
| 22 | `LX_METAL_n` |
| 23 | `LX_WATER_n` |
| 24 | `GND` |
| 25 | `VCC` |

## ネット一覧

| ネット | 用途 | 接続先 |
|---|---|---|
| `AINV` | レジスタの中身が無効符号（X が 5 以上）のとき H。陰陽の復号も止める | U3.1（~{1G}）、U4.10（3Y）、U4.12（4B） |
| `BAD` | 同じ桁の B が無効符号のとき H（digit カードから）。入力 | U4.11（4A）、J1（コネクタ） |
| `CLK` | 共通クロック。立ち上がりで書き込む。入力 | U1.7（CK）、J1（コネクタ） |
| `CLR` | H でレジスタを 0（月・木）にする。common カードから。入力 | U1.15（CLR）、J1（コネクタ） |
| `D_X0` | 書き込む値の五行（digit カードの R_X）。入力 | U1.14（1D）、J1（コネクタ） |
| `D_X1` | 書き込む値の五行（digit カードの R_X）。入力 | U1.13（2D）、J1（コネクタ） |
| `D_X2` | 書き込む値の五行（digit カードの R_X）。入力 | U1.12（3D）、J1（コネクタ） |
| `D_Y` | 書き込む値の陰陽（digit カードの R_Y）。入力 | U1.11（4D）、J1（コネクタ） |
| `FREQ_n` | L で書込みの停止を求める（B か、レジスタの中身が無効）。出力 | U4.13（4Y）、J1（コネクタ） |
| `GND` | グラウンド | U1.1（~{M}）、U1.2（~{N}）、U1.8（GND）、U2.4（~{G2A}）、U2.5（~{G2B}）、U2.8（GND）、U3.3（1B）、U3.8（GND）、U3.13（2B）、U3.14（2A）、U4.7（GND）、C1.2（2）、C2.2（2）、C3.2（2）、C4.2（2）、C5.2（-）、J1（コネクタ）、J1（コネクタ） |
| `LA_EARTH` | 土の LED のアノード（抵抗の先） | R5.2（2）、D5.1（A） |
| `LA_FIRE` | 火の LED のアノード（抵抗の先） | R4.2（2）、D4.1（A） |
| `LA_METAL` | 金の LED のアノード（抵抗の先） | R6.2（2）、D6.1（A） |
| `LA_MOON` | 月の LED のアノード（抵抗の先） | R1.2（2）、D1.1（A） |
| `LA_SUN` | 日の LED のアノード（抵抗の先） | R2.2（2）、D2.1（A） |
| `LA_WATER` | 水の LED のアノード（抵抗の先） | R7.2（2）、D7.1（A） |
| `LA_WOOD` | 木の LED のアノード（抵抗の先） | R3.2（2）、D3.1（A） |
| `LOAD_n` | L で書込みを指示する（74HC173 の G1_n）。入力 | U1.9（~{G1}）、J1（コネクタ） |
| `LX_EARTH_n` | 土の線。L で能動（LED が点く）。出力 | U2.13（~{Y2}）、D5.2（K）、J1（コネクタ） |
| `LX_FIRE_n` | 火の線。L で能動（LED が点く）。出力 | U2.14（~{Y1}）、D4.2（K）、J1（コネクタ） |
| `LX_METAL_n` | 金の線。L で能動（LED が点く）。出力 | U2.12（~{Y3}）、D6.2（K）、J1（コネクタ） |
| `LX_WATER_n` | 水の線。L で能動（LED が点く）。出力 | U2.11（~{Y4}）、D7.2（K）、J1（コネクタ） |
| `LX_WOOD_n` | 木の線。L で能動（LED が点く）。出力 | U2.15（~{Y0}）、D3.2（K）、J1（コネクタ） |
| `LY_MOON_n` | 月の線。L で能動（LED が点く）。出力 | U3.4（~{1Y0}）、D1.2（K）、J1（コネクタ） |
| `LY_SUN_n` | 日の線。L で能動（LED が点く）。出力 | U3.5（~{1Y1}）、D2.2（K）、J1（コネクタ） |
| `N10` | nor(Q_X1, Q_X0) | U4.4（2Y）、U4.9（3B） |
| `NX2` | Q_X2 の反転 | U4.1（1Y）、U4.8（3A） |
| `Q_X0` | レジスタの五行（digit カードの A_X へ）。出力 | U1.3（1Q）、U2.1（A）、U4.6（2B）、J1（コネクタ） |
| `Q_X1` | レジスタの五行（digit カードの A_X へ）。出力 | U1.4（2Q）、U2.2（B）、U4.5（2A）、J1（コネクタ） |
| `Q_X2` | レジスタの五行（digit カードの A_X へ）。出力 | U1.5（3Q）、U2.3（C）、U4.2（1A）、U4.3（1B）、J1（コネクタ） |
| `Q_Y` | レジスタの陰陽（digit カードの A_Y へ）。出力 | U1.6（4Q）、U3.2（1A）、J1（コネクタ） |
| `VCC` | 5 V 電源 | U1.16（VCC）、U2.6（G1）、U2.16（VCC）、U3.15（~{2G}）、U3.16（VCC）、U4.14（VCC）、R1.1（1）、R2.1（1）、R3.1（1）、R4.1（1）、R5.1（1）、R6.1（1）、R7.1（1）、C1.1（1）、C2.1（1）、C3.1（1）、C4.1（1）、C5.1（+）、J1（コネクタ）、J1（コネクタ） |
| `WINH` | H で書込みを止める（74HC173 の G2_n）。common カードから。入力 | U1.10（~{G2}）、J1（コネクタ） |

## 検査結果

- 警告なし
