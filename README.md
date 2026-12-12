# BiQuinaryDecimalistStructure

**十進数の1桁を「5以上か」と「5で割った余り」に分けて計算する。** このリポジトリは、陰陽の2択と五行の5択を組み合わせる2×5（Bi-Quinary）の回路設計草案です。繰り上がりの通り道を切り替え、同じ回路で十進加算と桁ごとの論理演算を行います。

## 1桁を二つの選択で表す

十進桁 `d` は、5以上かを示す陰陽 `Y`（0または1）と、5で割った余りを示す五行 `X`（0〜4）に分けられます。桁の値は `d = 5Y + X` です。

| 陰陽 ＼ 五行 | 木（0） | 火（1） | 土（2） | 金（3） | 水（4） |
| --- | ---: | ---: | ---: | ---: | ---: |
| 月／陰（Y = 0） | 0 | 1 | 2 | 3 | 4 |
| 日／陽（Y = 1） | 5 | 6 | 7 | 8 | 9 |

たとえば `7 = 5 × 1 + 2` なので「日・土」です。五行は木→火→土→金→水→木の順に巡り、相生は1つ先、相剋は2つ先に進む演算として定義します。

![図1　十進の7を「5以上か」と「5で割った余り」に分ける](docs/design/images/code_split.png)

![図2　五行の巡り。相生は1つ先、相剋は2つ先](docs/design/images/phase_cycle.png)

ここまでの五行の並び（余りの 0〜4 を木・火・土・金・水と読む）が、このリポジトリの既定の読みです。別の読みとして、『礼記』月令に基づいて 5＝土、6＝水、7＝火、8＝木、9＝金とする「月令の五行配当」も用意しています。符号と加算は同じまま、余りを土・水・火・木・金と読み替え、相生・相剋は変換の表を通して求めます。どちらか一方を選んで使い、混ぜません。詳しくは [`docs/ARCHITECTURE.md`「月令の五行配当」](docs/ARCHITECTURE.md#月令の五行配当)。

![図3　月令の五行配当。余りの読みを土・水・火・木・金に替える別の読み](docs/design/images/getsurei_table.png)

## 繰り上がりで演算を切り替える

**十進加算で `8 + 7` を計算する場合**、五行から陰陽へ、陰陽から次の十進桁へと、二段階で繰り上がります。

1. **五行** — 8の金（3）と7の土（2）を足すと5。木（0）に戻り、陰陽へ1を渡します。
2. **陰陽** — 日（1）どうしの和に、受け取った1を足すと3。2で割った余りの1（日）を残し、次の十進桁へ1を渡します。

一の位は日・木で5、十の位は1なので、結果は **15** です。

**この設計の桁のXOR** では、二つの繰り上がりを止めます。五行では和を5で割った余りを取り、陰陽では二値のXORを取ります。同じ8と7でも、五行は木（0）、陰陽は月（`1 xor 1 = 0`）になり、結果は **0** です。

![図4　8と7の十進加算と桁のXOR。繰り上がりを通すか止めるかの違い](docs/design/images/carry_modes.png)

## 二値回路で保持・表示する

- **演算・保持** — 74HCの二値ロジックを使い、陰陽1ビットと五行3ビットの計4ビットで1桁を扱います。
- **表示・検査** — 陰陽の2本と五行の5本のうち、それぞれ1本ずつを有効にします。各群で有効な線がちょうど1本かを調べれば、有効な桁からの単線反転を検出できます。

![図5　4ビットでの保持と、2+5線での表示・検査](docs/design/images/lines_2plus5.png)

## 一桁ユニットをカードで組む

一桁ぶんの回路は、演算の `digit`、保持と表示の `cell`、全桁で1枚の `common` の3種類のカードに分けています。2+5線を基板の間で渡す箇所には、任意の `check` を置けます。

| カード | 役割 | 主なIC |
| --- | --- | --- |
| [`digit`](hw/cards/digit/WIRING.md) | 十進桁スライス一桁ぶんの演算 | 74HC283 ×2、74HC86 ×2、74HC08 ×2、74HC32 ×2、74HC02 ×1 |
| [`cell`](hw/cards/cell/WIRING.md) | 一桁の保持と2+5線のLED表示、レジスタの無効符号の検出 | 74HC173、74HC138、74HC139、74HC02 |
| [`common`](hw/cards/common/WIRING.md) | リセット、停止の要求のまとめ、`FAULT` の保持と表示 | 74HC14、74HC175、74HC08 |
| [`check`](hw/cards/check/WIRING.md) | 2+5線の検査（設置は任意） | 74HC148、74HC138、74HC688、74HC86 |

どれかの桁で無効な符号を見つけると、`common` が全桁の書込みを止め、`FAULT` をリセットまで保持します。

![図6　一桁ユニットのカード。digitとcellを桁の数だけ並べ、commonがリセットと停止をまとめる](docs/design/images/unit_cards.png)

4枚とも状態は draft です。KiCad回路図はERCの違反が0件で、`card.json` の結線どおりにICのモデルをつないだ照合も通っています。基板と実機は作っていません。決めたことと完了の条件は [一桁ユニットの電気設計 要件定義](docs/REQUIREMENTS.md) にあります。カードごとの回路、電流とバイパス、負荷を見込んだタイミング（二桁で557 ns）、リセット・波形・トランジスタ級の検証の結果は [電気設計](docs/ELECTRICAL.md) v0.3にあり、要件定義の完了の条件に挙げた項目はそろいました。クロックとCLRの到着条件、実負荷、電源の起動波形は、組み立てる段階で照合します。

カードの生成、二桁の接続、ERC と SPICE の再実行手順は [カードの生成・接続・検証](hw/README.md) にあります。

## モデルを動かす

リポジトリのルートで実行します。Node.jsの標準機能だけで、加算、桁の論理演算、信号の検査、カードの結線、二桁ユニットの波形を確かめられます。

```sh
node model/verify.mjs                  # 符号、演算、ゲート単位のモデル、カードの結線の照合
node model/wave.mjs                    # 二桁ユニットのデジタル波形（遅延はデータシートの最大値）
node scripts/gen_packages.mjs --check  # パッケージ用の結線データが card.json と合っているか
```

カードの結線は `hw/cards/<card>/card.json` にだけ書き、回路図、照合に使うモデル、配布するパッケージのどれもが同じ定義を読みます。

![図7　1つの結線定義から、回路図・検証・仮想回路を作る流れ](docs/design/images/card_flow.png)

## Unity・.NET・JavaScriptから使う

同じモデルを仮想回路のパッケージとして呼び出せます。2×5符号の演算、桁スライス、カードの結線、静的タイミング、二桁ユニットの波形、五行1線の電圧比モデルを収録しています。

```js
import { packDigit, unpackDigit, addDigit } from '@radiann-kswg/bi-quinary-decimalist-structure';

const sum = addDigit(packDigit(8), packDigit(7));
unpackDigit(sum.code); // 5
sum.carry;             // 1
```

Unity（`unity/package.json`）、.NET（`dotnet/RadianN.BiQuinary.csproj`）、Node.jsとブラウザー（`model/index.mjs`）への導入方法と、各環境の呼び出し方は [仮想回路プラグイン](unity/Documentation~/usage.md) を参照してください。扱うのは論理と、データシートの最大遅延を入れたデジタル波形です。実機の電圧・電流・配線の遅延は入っていません。

## 設計資料

- 符号と演算の定義 — [演算・電気電子アーキテクチャ仕様](docs/ARCHITECTURE.md)
- 信号規約、桁回路、表示と検査 — [電気設計](docs/ELECTRICAL.md)
- 五行を1本の線の電圧で送る、演算部の外の伝送実験 — [五行1線の実験カード](docs/WIRE5.md)
- 一桁ユニットの範囲、決定、完了の条件 — [一桁ユニットの電気設計 要件定義](docs/REQUIREMENTS.md)
- カードの結線と回路図 — `hw/cards/`（`card.json`、配線表、KiCad回路図）、ピン情報は `hw/pinspec/`
- モデルの実装 — [参考モデル](model/decimal.mjs)／[IC単位の構造モデル](model/gates.mjs)／[カードの結線の評価](model/card.mjs)／[静的タイミング](model/timing.mjs)／[二桁ユニットの波形](model/wave.mjs)／[検証スクリプト](model/verify.mjs)
- カードの生成、二桁の接続、ERCとSPICEの再実行 — [カードの生成・接続・検証](hw/README.md)
- 遅延と電源電流に使った値の出典 — [二桁ユニットのデータシート照合](docs/DATASHEETS.md)
- リセット回路のSPICE — [sim/reset.py](sim/reset.py)（結果は [reset_result.txt](sim/reset_result.txt)）
- 74HCの代表モデルによるトランジスタ級の確認 — [sim/transistor.py](sim/transistor.py)（結果と試した範囲は [transistor_result.txt](sim/transistor_result.txt)）
- 図の一覧と約束 — [閲覧用の図面](docs/design/images/README.md)
- 五行の演算をプログラムから使う — [quint-logic](https://github.com/radiann-kswg/quint-logic)（JavaScript・Unity C#・.NET C#。`quint/` サブモジュール）
- 平衡5進の算術とRAID風の保守との対応 — [balanced-radix](https://github.com/radiann-kswg/balanced-radix)（`radix/` サブモジュール）

CPUの具体化は、本リポジトリを `structure/` サブモジュールとして参照する別リポジトリ [7400SeriesDecimalistProcessor](https://github.com/radiann-kswg/7400SeriesDecimalistProcessor) で進めています。基底のカード（`digit`・`cell`・`common`・`check`）の回路図と検証は本リポジトリで扱い、CPU固有のカード、基板、実機はそちらで扱います。

7400SeriesStructuresは、資料の構成を参考にした別プロジェクトです。
