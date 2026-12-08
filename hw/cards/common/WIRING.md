# common 配線表

> `scripts/gen_card.py` による生成物。手で編集せず `card.json` を直して再生成する。

- 名称: 共通部（リセット、停止の要求のまとめ、FAULT）
- 実装する役割: COMMON
- 状態: draft
- 回路図: [`common.kicad_sch`](common.kicad_sch) / [`svg/common.svg`](svg/common.svg)

- 補足: 結線の正本は docs/ELECTRICAL.md の 5 章。式を変えるときは model/gates.mjs の commonOut・commonStep も同じ結線に直す。
- 補足: 系に 1 枚だけ置く。FREQ0_n〜FREQ3_n に桁ごとの cell カードの FREQ_n（と、必要なら check カードの LFREQ_n）を入れる。
- 補足: FREQ0_n〜FREQ3_n は集合抵抗で GND へ引いてある。線が外れると停止の要求として扱う。使わない入力は接続口で VCC へつなぐ。
- 補足: リセット: 電源投入で C1 が R1 を通して充電され、74HC14 の 2 段で POR_n になる。SW1 を押すと R2 を通して C1 を放電する（10 ms 以上押す）。D1 は電源が落ちたときに C1 を放電する。R3 は電源が落ちた直後に 74HC14 の入力へ流れ込む電流を抑える。
- 補足: POR_n が L の間、74HC175 の 4 個のフリップフロップは非同期に 0 になり、CLR が H になる。POR_n が H に戻ると、クロックの立ち上がり 2 回のあとで CLR が L になる（解除だけをクロックに合わせる）。
- 補足: FAULT は、WINH が H のクロックの立ち上がりで H になり、自分で WINH を H に保つ。解除はリセットだけ。
- 補足: CLK は R4 で GND へ引いてある（クロックの源をつながないときに入力を開放にしない）。クロックの源はこのカードの外。
- 補足: カードコネクタは暫定（2.54 mm ピッチの 2 × 7 ピンヘッダを想定）。基板の形を決めるときに確定する。
- 補足: model/verify.mjs が、この card.json の結線を IC の動作モデルでつないで評価し、ゲート単位のモデルと全状態・全入力で照合する。アナログの部分（R1〜R3・C1・D1・SW1）は sim/ の SPICE で確かめる。

## U1 — 74x14（SN74HC14N）

- 役割: リセットの整形（POR・POR_n）と WINH の反転
- pinspec: `hw/pinspec/74x14.json`（XBLW SN74HC14 (XBLW Version 2.0) / 照合日 2026-11-27 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `RCIN` |
| 2 | 1Y | output | `POR` |
| 3 | 2A | input | `POR` |
| 4 | 2Y | output | `POR_n` |
| 5 | 3A | input | `OKALL` |
| 6 | 3Y | output | `WINH` |
| 7 | GND | ground | `GND` |
| 8 | 4Y | output | （未接続: 使わないゲートの出力） |
| 9 | 4A | input | `GND` |
| 10 | 5Y | output | （未接続: 使わないゲートの出力） |
| 11 | 5A | input | `GND` |
| 12 | 6Y | output | （未接続: 使わないゲートの出力） |
| 13 | 6A | input | `GND` |
| 14 | VCC | power | `VCC` |

## U2 — 74x175（TC74HC175AP）

- 役割: 解除の同期（1・2 段目）と FAULT の保持（3 段目）
- pinspec: `hw/pinspec/74x175.json`（TC74HC175AP/AF / 照合日 2026-12-08 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | ~{CLR}（L アクティブ） | input | `POR_n` |
| 2 | 1Q | output | `SYNC1` |
| 3 | ~{1Q} | output | （未接続: 反転出力は使わない） |
| 4 | 1D | input | `VCC` |
| 5 | 2D | input | `SYNC1` |
| 6 | ~{2Q} | output | `CLR` |
| 7 | 2Q | output | `RUN` |
| 8 | GND | ground | `GND` |
| 9 | CK | input | `CLK` |
| 10 | 3Q | output | `FAULT` |
| 11 | ~{3Q} | output | `FAULT_n` |
| 12 | 3D | input | `WINH` |
| 13 | 4D | input | `GND` |
| 14 | ~{4Q} | output | （未接続: 使わないフリップフロップ） |
| 15 | 4Q | output | （未接続: 使わないフリップフロップ） |
| 16 | VCC | power | `VCC` |

## U3 — 74x08（SN74HC08N）

- 役割: 停止の要求のまとめ（OK01・OK23・OKIN・OKALL）
- pinspec: `hw/pinspec/74x08.json`（XBLW SN74HC08 (XBLW Version 2.0) / 照合日 2026-11-27 / 読み取り信頼度 95%）

| ピン | 名称 | 方向 | 接続ネット |
|---:|---|---|---|
| 1 | 1A | input | `FREQ0_n` |
| 2 | 1B | input | `FREQ1_n` |
| 3 | 1Y | output | `OK01` |
| 4 | 2A | input | `FREQ2_n` |
| 5 | 2B | input | `FREQ3_n` |
| 6 | 2Y | output | `OK23` |
| 7 | GND | ground | `GND` |
| 8 | 3Y | output | `OKIN` |
| 9 | 3A | input | `OK01` |
| 10 | 3B | input | `OK23` |
| 11 | 4Y | output | `OKALL` |
| 12 | 4A | input | `OKIN` |
| 13 | 4B | input | `FAULT_n` |
| 14 | VCC | power | `VCC` |

## 受動部品

| 参照名 | 種類 | 値 | 1 番 | 2 番 | 役割 |
|---|---|---|---|---|---|
| R1 | R | 100k | `VCC` | `RC` | リセットの時定数（C1 の充電） |
| C1 | C | 10u | `RC` | `GND` | リセットの時定数（10 µF ±20 % 以内。積層セラミックなら直流バイアスでの目減りを含めて −20 % に収まる品。D11） |
| D1 | D | 1N4148 | `RC` | `VCC` | 電源が落ちたときの C1 の放電 |
| SW1 | SW | 押しボタン | `RC` | `SWR` | 手動リセット |
| R2 | R | 100 | `SWR` | `GND` | 手動リセットの放電電流の制限 |
| R3 | R | 10k | `RC` | `RCIN` | 74HC14 の入力の保護 |
| R4 | R | 10k | `CLK` | `GND` | CLK のプルダウン |
| R5 | R | 1k | `VCC` | `LA_FAULT` | FAULT の LED の電流制限 |
| D2 | LED | FAULT | `LA_FAULT` | `FAULT_n` | FAULT の表示 |
| C2 | C | 0.1u | `VCC` | `GND` | U1 のパスコン（VCC ピンの近く） |
| C3 | C | 0.1u | `VCC` | `GND` | U2 のパスコン（VCC ピンの近く） |
| C4 | C | 0.1u | `VCC` | `GND` | U3 のパスコン（VCC ピンの近く） |
| C5 | CP | 47u/16V | `VCC` | `GND` | カードの電源の平滑（接続口の近く） |

## 集合抵抗（共通端子型）

| 参照名 | 値 | 1 番（共通） | 2 番〜（素子） | 役割 |
|---|---|---|---|---|
| RN1 | 10k x4 | `GND` | 2: `FREQ0_n`、3: `FREQ1_n`、4: `FREQ2_n`、5: `FREQ3_n` | FREQ0_n〜FREQ3_n のプルダウン |

## J1 — カードコネクタ（暫定 2 × 7（14 極）。VCC 2・GND 2）

| 端子 | 信号 |
|---:|---|
| 1 | `VCC` |
| 2 | `GND` |
| 3 | `CLK` |
| 4 | `FREQ0_n` |
| 5 | `FREQ1_n` |
| 6 | `FREQ2_n` |
| 7 | `FREQ3_n` |
| 8 | `WINH` |
| 9 | `CLR` |
| 10 | `RUN` |
| 11 | `FAULT` |
| 12 | `POR_n` |
| 13 | `GND` |
| 14 | `VCC` |

## ネット一覧

| ネット | 用途 | 接続先 |
|---|---|---|
| `CLK` | 共通クロック。入力 | U2.9（CK）、R4.1（1）、J1（コネクタ） |
| `CLR` | H で全桁のレジスタを 0 にする。出力 | U2.6（~{2Q}）、J1（コネクタ） |
| `FAULT` | 無効符号を検出したあと、リセットまで H。出力 | U2.10（3Q）、J1（コネクタ） |
| `FAULT_n` | FAULT の反転。LED を引き込む | U2.11（~{3Q}）、U3.13（4B）、D2.2（K） |
| `FREQ0_n` | L で書込みの停止を求める（cell カード・check カードから）。入力 | U3.1（1A）、RN1.2（2）、J1（コネクタ） |
| `FREQ1_n` | L で書込みの停止を求める（cell カード・check カードから）。入力 | U3.2（1B）、RN1.3（3）、J1（コネクタ） |
| `FREQ2_n` | L で書込みの停止を求める（cell カード・check カードから）。入力 | U3.4（2A）、RN1.4（4）、J1（コネクタ） |
| `FREQ3_n` | L で書込みの停止を求める（cell カード・check カードから）。入力 | U3.5（2B）、RN1.5（5）、J1（コネクタ） |
| `GND` | グラウンド | U1.7（GND）、U1.9（4A）、U1.11（5A）、U1.13（6A）、U2.8（GND）、U2.13（4D）、U3.7（GND）、C1.2（2）、R2.2（2）、R4.2（2）、RN1.1（COM）、C2.2（2）、C3.2（2）、C4.2（2）、C5.2（-）、J1（コネクタ）、J1（コネクタ） |
| `LA_FAULT` | FAULT の LED のアノード（抵抗の先） | R5.2（2）、D2.1（A） |
| `OK01` | FREQ0_n and FREQ1_n | U3.3（1Y）、U3.9（3A） |
| `OK23` | FREQ2_n and FREQ3_n | U3.6（2Y）、U3.10（3B） |
| `OKALL` | 停止の要求が無く、FAULT も L のとき H | U1.5（3A）、U3.11（4Y） |
| `OKIN` | 停止の要求が 1 つも無いとき H | U3.8（3Y）、U3.12（4A） |
| `POR` | POR_n の反転（74HC14 の 1 段目） | U1.2（1Y）、U1.3（2A） |
| `POR_n` | 電源投入と手動リセットで L（クロックに合わせる前のリセット）。出力 | U1.4（2Y）、U2.1（~{CLR}）、J1（コネクタ） |
| `RC` | リセットの時定数の節点（R1・C1） | R1.2（2）、C1.1（1）、D1.1（A）、SW1.1（1）、R3.1（1） |
| `RCIN` | 74HC14 の入力（R3 の先） | U1.1（1A）、R3.2（2） |
| `RUN` | リセットの解除が済んで H。CLR の反転。出力 | U2.7（2Q）、J1（コネクタ） |
| `SWR` | SW1 と R2 の間 | SW1.2（2）、R2.1（1） |
| `SYNC1` | 解除の同期 1 段目 | U2.2（1Q）、U2.5（2D） |
| `VCC` | 5 V 電源 | U1.14（VCC）、U2.4（1D）、U2.16（VCC）、U3.14（VCC）、R1.1（1）、D1.2（K）、R5.1（1）、C2.1（1）、C3.1（1）、C4.1（1）、C5.1（+）、J1（コネクタ）、J1（コネクタ） |
| `WINH` | H で全桁の書込みを止める（停止の要求があるか、FAULT が H）。出力 | U1.6（3Y）、U2.12（3D）、J1（コネクタ） |

## 検査結果

- 警告なし
