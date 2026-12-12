# カードの生成・接続・検証

一桁は `digit` と `cell` のペアで構成する。桁数にかかわらず `common` は 1 枚。二桁の例は下位桁と上位桁に 1 ペアずつ置く。回路の正本は [電気設計](../docs/ELECTRICAL.md)、完了の条件は [要件定義](../docs/REQUIREMENTS.md)。

| カード | 役割 | 定義・配線・回路図 |
|---|---|---|
| digit | 一桁の演算、桁上げ、無効符号の検出 | [card.json](cards/digit/card.json) · [配線表](cards/digit/WIRING.md) · [回路図](cards/digit/digit.kicad_sch) |
| cell | 一桁の保持、陰陽・五行の表示、停止要求 | [card.json](cards/cell/card.json) · [配線表](cards/cell/WIRING.md) · [回路図](cards/cell/cell.kicad_sch) |
| common | リセット、クロックの受入れ、書込み禁止、FAULT の保持 | [card.json](cards/common/card.json) · [配線表](cards/common/WIRING.md) · [回路図](cards/common/common.kicad_sch) |
| check | 任意。2+5 線を再符号化し、期待値と比較 | [card.json](cards/check/card.json) · [配線表](cards/check/WIRING.md) · [回路図](cards/check/check.kicad_sch) |
| show | 任意。外の出力ラッチの一桁を、月令配当の並びの灯で表示 | [card.json](cards/show/card.json) · [配線表](cards/show/WIRING.md) · [回路図](cards/show/show.kicad_sch) |

## 生成

Python 3、Node.js、KiCad 10.0.3 を使う。KiCad CLI が PATH や既定の場所にない場合は `KICAD_CLI` を指定する。リポジトリのルートで実行する。

```sh
python scripts/gen_card.py --all --erc --svg
node scripts/gen_packages.mjs --check
node model/verify.mjs
node model/timing.mjs
node model/wave.mjs
```

`card.json` の結線と [pinspec/](pinspec/) の型番・ピン定義から、回路図・配線表・シンボルを生成する。`--all` の代わりに `digit` などのカード名を指定できる。回路図と `WIRING.md` に変更が必要なときは `card.json` から再生成する。`--erc` は `erc.json` を出力し、KiCad ネットリストと `card.json` の接続も照合する。`card.json` / pinspec の更新後にパッケージ用データが古い場合は `node scripts/gen_packages.mjs` で同期する。

## 二桁の接続

- 全カードを共通の 5 V 電源と GND につなぐ。バイパス、LED の抵抗、電源容量は [電気設計 §5](../docs/ELECTRICAL.md#電流とノイズ余裕r11) の条件を使う。
- 各ペアで `digit` の `R` を `cell` の D に、Q を対応する桁の `digit` の A に戻す。ビット順は Y・X2・X1・X0。`BAD` は同じ桁の `cell` に入れる。下位 `CIN` は `K`、上位 `CIN` は下位 `COUT` に接続する。
- 二桁の `FREQ_n` を `common` の `FREQ0_n`・`FREQ1_n` へ入れ、使わない `FREQ` 入力は VCC に固定する。`WINH`・`CLR` は `common` から両桁へ配り、`LOAD_n` と `CLK` を両桁に配る。`CLK` は `common` にも接続する。端子の方向・極性・未接続時の扱いは [電気設計 §8](../docs/ELECTRICAL.md#8-論理接続表一桁二桁ユニット) を参照する。
- `check` を使うときは対象の `cell` の 2+5 線を受け、停止要求を `common` の空き入力へ割り当てる。増分負荷を含めて [電気設計 §6](../docs/ELECTRICAL.md#6-タイミング) の評価をやり直す。配線前にカードの暫定コネクタを確定し、入手する IC のメーカーとパッケージを [一次資料](../docs/DATASHEETS.md) と照合する。
- `show` を使うときは、外の出力ラッチの一桁（Y・X2・X1・X0）と有効フラグ `VALID` を入れる。`LOK` には、`check` を付けるならその `LFREQ_n` を、付けないなら同じカードの `AOK` をつなぐ。二桁では互いの `SH_n` を相手の `SHX_n` へ入れ、一桁では `SHX_n` を GND へ落とす。式、負荷、整定は [電気設計「表示段」](../docs/ELECTRICAL.md#表示段show) と [§6](../docs/ELECTRICAL.md#表示段の負荷と整定)。

## SPICE の再実行

```sh
python sim/reset.py
python sim/transistor.py .private/models/hc.zip
python sim/show.py .private/models/hc.zip
```

Windows/KiCad 同梱の ngspice DLL を使用する。別の設置先は `NGSPICE_DLL` で指定する。ngspice に渡す一時ディレクトリ名に空白や `#` が入る環境では、端末の `TEMP` と `TMP` をそれらを含まない既存ディレクトリへ設定する。

1 本目は R16 のリセットの保証条件試験。[結果は 24/24 合格](../sim/reset_result.txt)。2 本目は R18 の代表モデルで、[Nexperia の HC/HCT Spice model](https://assets.nexperia.com/documents/spice-model/hc.zip) を `.private/models/hc.zip` に置く。検証に用いた配布物と SHA-256、試験した範囲は [R18 の結果](../sim/transistor_result.txt) を参照する。3 本目は同じモデルで表示段 `show` の代表経路（`check` なし）を見る。74HC139 と 74HC541 のモデルが無いので 74HC138 と 74HC244 の経路で代用しており、範囲は [結果](../sim/show_result.txt) に書いた。メーカー資料とモデルは各配布元から取得する。

ERC とモデルの照合は回路図段階の検証。組立へ進む場合は、CLK と CLR の受信ピンでの到着条件、実負荷、電源の起動波形と動作電流を照合する。

## 試作基板（`hw/boards/`）

`hw/boards/digit-unit/` は、一桁ユニットの最初の試作基板の結線（draft）。`digit`・`cell`・`common` の `card.json` を変えずに写してつなぎ、手動ステップのクロック、入力の DIP スイッチ、5 V の入口（USB Type-C と 2 ピンのピンヘッダ）、ジャンパ、拡張のピンヘッダを足したもの。足した回路は SPICE と実機で未確認で、基板のレイアウトと製造ファイルは無い。手動ステップの時定数（10 kΩ・47 kΩ・1 µF）だけは `python sim/step.py`（`sim/` で実行）が、74HC14 のしきい値の上下限と部品の許容差から、押して 22.8〜91.7 ms で立ち上がり、10 ms 以内のチャタリングではしきい値に届かないことを式で確かめる。

```sh
node scripts/gen_unit_board.mjs            # 3 カードから hw/boards/digit-unit/card.json を組む
node scripts/check_unit_board.mjs          # デジタルの部分を unitCards(1) と立ち上がりごとに照合する
python scripts/gen_board.py digit-unit --erc   # 配線表と回路図を生成し、ERC とネットリストの照合を行う
```

`gen_board.py` は `gen_card.py` の生成を使い、ピンヘッダなどの部品の種類と Footprint 欄を足す。`--out <フォルダ>` で、生成物を KiCad の作業フォルダへ出せる。基板の決定と未解決の点は、KiCad の作業フォルダ側の `BOARD.md` に書く。
