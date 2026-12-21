<a href="https://github.com/radiann-kswg/LustrousTechnica_Instrument"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/LustrousTechnica-Instrument-light.svg"><img src="docs/brand/LustrousTechnica-Instrument.svg" alt="LustrousTechnica Instrument" width="64" align="right"></picture></a>

# BiQuinaryDecimalistStructure — 陰陽 2 択 × 五行 5 択の十進論理

**十進数の1桁を「5以上か」と「5で割った余り」に分けて計算する、2×5（Bi-Quinary）の回路設計草案です。** 符号と演算の定義、74HC で組む一桁ユニットの回路、同じ動きをプログラムから呼べる仮想回路（JavaScript・Unity・.NET）を1つのリポジトリにまとめています。

繰り上がりの通り道を切り替えるだけで、同じ回路が十進加算と桁ごとの論理演算を行います。五行の相生・相剋も演算として持ち、『礼記』月令の五行配当（5＝土、6＝水、7＝火、8＝木、9＝金）で読む別の読みも選べます。

![図1　このリポジトリでできること。符号、加算と XOR、五行の演算、月令の配当、一桁の回路、仮想回路](docs/design/images/features.png)

## できること

| できること | 中身 | 状態 |
| --- | --- | --- |
| 十進の1桁を 2×5 の符号にする | `d = 5Y + X`。陰陽 `Y`（月・日）と五行 `X`（木・火・土・金・水）。4ビットで保持し、2+5線で表示・検査する | 仕様とモデルあり |
| 十進加算と桁の XOR を切り替える | 繰り上がりを通すと加算（`8 + 7 = 15`）、止めると桁の XOR（`8 xor 7 = 0`） | 仕様・モデル・回路図あり |
| 五行を演算として使う | 相生（1つ先）、相剋（2つ先）、関係の判定、勝ち負け、鏡映、奇偶 | 仕様とモデルあり |
| 月令の五行配当で読む | 余りを土・水・火・木・金と読み替え、相生・相剋と2+5線の表示の並びを変換の表で求める | 仕様とモデルあり。表示の回路は未検証の設計条件 |
| 一桁ユニットを 74HC のカードで組む | `digit`・`cell`・`common` と任意の `check`。無効な符号を見つけると全桁の書込みを止める | 回路図とモデルの照合まで。基板と実機は未製作 |
| プログラムから仮想回路として呼ぶ | JavaScript・Unity C#・.NET C# で同じモデル。カードの結線、静的タイミング、二桁ユニットの波形 | パッケージ 0.1.0（未公開。リポジトリから導入） |

## どこから触るか

| やりたいこと | 入口 |
| --- | --- |
| 考え方を知る | 下の「詳しく」の [1桁を二つの選択で表す](#詳しく) と [繰り上がりで演算を切り替える](#詳しく) |
| 符号と演算の定義を確かめる | [演算・電気電子アーキテクチャ仕様](docs/ARCHITECTURE.md) |
| 月令の五行配当を使う | [`docs/ARCHITECTURE.md`「月令の五行配当」](docs/ARCHITECTURE.md#月令の五行配当)、表示は [`docs/ELECTRICAL.md`「月令配当の表示」](docs/ELECTRICAL.md#月令配当の表示)、灯を点けるカードは [「表示段（show）」](docs/ELECTRICAL.md#表示段show) |
| 回路を読む | [電気設計](docs/ELECTRICAL.md)、カードごとの配線表は `hw/cards/<card>/WIRING.md` |
| 回路図を生成し直す・検証し直す | [カードの生成・接続・検証](hw/README.md) |
| 自分のプログラムから呼ぶ | [仮想回路プラグイン](unity/Documentation~/usage.md)（Unity・.NET・Node.js・ブラウザー） |
| 図をまとめて見る | [閲覧用の図面](docs/design/images/README.md) |
| CPU としての具体化を見る | 別リポジトリ [7400SeriesDecimalistProcessor](https://github.com/radiann-kswg/7400SeriesDecimalistProcessor) |

## まず試す

Node.js があれば、ほかに何も入れずに動きます。リポジトリのルートで実行します。

```sh
node model/verify.mjs   # 符号、演算、ゲート単位のモデル、カードの結線の照合。最後に PASS と出る
```

演算を1つずつ呼ぶには、`model/index.mjs` を読み込みます。

```js
import {
  packDigit, unpackDigit, addDigit, xorDigit, genDigit, getsureiDisplayLines,
} from './model/index.mjs';

const sum = addDigit(packDigit(8), packDigit(7));
unpackDigit(sum.code);  // 5（一の位）
sum.carry;              // 1（十の位へ）

// 繰り上がりを止めた桁の XOR
unpackDigit(xorDigit(packDigit(8), packDigit(7)));  // 0

// 月令配当: 木の 8 が生むのは火の 7。表示は月令の並びの 2+5 線（負論理）
unpackDigit(genDigit(packDigit(8)));              // 7
getsureiDisplayLines(packDigit(8)).toString(16);  // 3e
```

## 詳しく

<details>
<summary><b>1桁を二つの選択で表す</b>　陰陽と五行、2×5 の表、月令の五行配当</summary>

十進桁 `d` は、5以上かを示す陰陽 `Y`（0または1）と、5で割った余りを示す五行 `X`（0〜4）に分けられます。桁の値は `d = 5Y + X` です。

| 陰陽 ＼ 五行 | 木（0） | 火（1） | 土（2） | 金（3） | 水（4） |
| --- | ---: | ---: | ---: | ---: | ---: |
| 月／陰（Y = 0） | 0 | 1 | 2 | 3 | 4 |
| 日／陽（Y = 1） | 5 | 6 | 7 | 8 | 9 |

たとえば `7 = 5 × 1 + 2` なので「日・土」です。五行は木→火→土→金→水→木の順に巡り、相生は1つ先、相剋は2つ先に進む演算として定義します。

![図2　十進の7を「5以上か」と「5で割った余り」に分ける](docs/design/images/code_split.png)

![図3　五行の巡り。相生は1つ先、相剋は2つ先](docs/design/images/phase_cycle.png)

ここまでの五行の並び（余りの 0〜4 を木・火・土・金・水と読む）が、このリポジトリの既定の読みです。別の読みとして、『礼記』月令に基づいて 5＝土、6＝水、7＝火、8＝木、9＝金とする「月令の五行配当」も用意しています。符号と加算は同じまま、余りを土・水・火・木・金と読み替え、相生・相剋は変換の表を通して求めます。どちらか一方を選んで使い、混ぜません。詳しくは [`docs/ARCHITECTURE.md`「月令の五行配当」](docs/ARCHITECTURE.md#月令の五行配当)。

![図4　月令の五行配当。余りの読みを土・水・火・木・金に替える別の読み](docs/design/images/getsurei_table.png)

</details>

<details>
<summary><b>繰り上がりで演算を切り替える</b>　8 と 7 で見る、十進加算と桁の XOR</summary>

**十進加算で `8 + 7` を計算する場合**、五行から陰陽へ、陰陽から次の十進桁へと、二段階で繰り上がります。

1. **五行** — 8の金（3）と7の土（2）を足すと5。木（0）に戻り、陰陽へ1を渡します。
2. **陰陽** — 日（1）どうしの和に、受け取った1を足すと3。2で割った余りの1（日）を残し、次の十進桁へ1を渡します。

一の位は日・木で5、十の位は1なので、結果は **15** です。

**この設計の桁のXOR** では、二つの繰り上がりを止めます。五行では和を5で割った余りを取り、陰陽では二値のXORを取ります。同じ8と7でも、五行は木（0）、陰陽は月（`1 xor 1 = 0`）になり、結果は **0** です。

![図5　8と7の十進加算と桁のXOR。繰り上がりを通すか止めるかの違い](docs/design/images/carry_modes.png)

</details>

<details>
<summary><b>二値回路で保持・表示する</b>　4ビットの保持と、2+5線の表示・検査</summary>

- **演算・保持** — 74HCの二値ロジックを使い、陰陽1ビットと五行3ビットの計4ビットで1桁を扱います。
- **表示・検査** — 陰陽の2本と五行の5本のうち、それぞれ1本ずつを有効にします。各群で有効な線がちょうど1本かを調べれば、有効な桁からの単線反転を検出できます。

![図6　4ビットでの保持と、2+5線での表示・検査](docs/design/images/lines_2plus5.png)

</details>

<details>
<summary><b>一桁ユニットをカードで組む</b>　4 種のカード、使う IC、検証の状態</summary>

一桁ぶんの回路は、演算の `digit`、保持と表示の `cell`、全桁で1枚の `common` の3種類のカードに分けています。2+5線を基板の間で渡す箇所には、任意の `check` を置けます。外の出力ラッチの一桁を月令配当の並びの灯で見せるときは、任意の `show` を使います。

| カード | 役割 | 主なIC |
| --- | --- | --- |
| [`digit`](hw/cards/digit/WIRING.md) | 十進桁スライス一桁ぶんの演算 | 74HC283 ×2、74HC86 ×2、74HC08 ×2、74HC32 ×2、74HC02 ×1 |
| [`cell`](hw/cards/cell/WIRING.md) | 一桁の保持と2+5線のLED表示、レジスタの無効符号の検出 | 74HC173、74HC138、74HC139、74HC02 |
| [`common`](hw/cards/common/WIRING.md) | リセット、停止の要求のまとめ、`FAULT` の保持と表示 | 74HC14、74HC175、74HC08 |
| [`check`](hw/cards/check/WIRING.md) | 2+5線の検査（設置は任意） | 74HC148、74HC138、74HC688、74HC86 |
| [`show`](hw/cards/show/WIRING.md) | 月令配当の並びの表示段（設置は任意）。有効フラグが立っていて線が正常なときだけ点灯 | 74HC138、74HC139、74HC02、74HC541 |

どれかの桁で無効な符号を見つけると、`common` が全桁の書込みを止め、`FAULT` をリセットまで保持します。

![図7　一桁ユニットのカード。digitとcellを桁の数だけ並べ、commonがリセットと停止をまとめる](docs/design/images/unit_cards.png)

4枚とも状態は draft です。KiCad回路図はERCの違反が0件で、`card.json` の結線どおりにICのモデルをつないだ照合も通っています。基板と実機は作っていません。決めたことと完了の条件は [一桁ユニットの電気設計 要件定義](docs/REQUIREMENTS.md) にあります。カードごとの回路、電流とバイパス、負荷を見込んだタイミング（二桁で557 ns）、リセット・波形・トランジスタ級の検証の結果は [電気設計](docs/ELECTRICAL.md) v0.3にあり、要件定義の完了の条件に挙げた項目はそろいました。クロックとCLRの到着条件、実負荷、電源の起動波形は、組み立てる段階で照合します。

カードの生成、二桁の接続、ERC と SPICE の再実行手順は [カードの生成・接続・検証](hw/README.md) にあります。

</details>

<details>
<summary><b>モデルを動かす</b>　検証、波形、パッケージ用データの照合</summary>

リポジトリのルートで実行します。Node.jsの標準機能だけで、加算、桁の論理演算、信号の検査、カードの結線、二桁ユニットの波形を確かめられます。

```sh
node model/verify.mjs                  # 符号、演算、ゲート単位のモデル、カードの結線の照合
node model/wave.mjs                    # 二桁ユニットのデジタル波形（遅延はデータシートの最大値）
node scripts/gen_packages.mjs --check  # パッケージ用の結線データが card.json と合っているか
```

カードの結線は `hw/cards/<card>/card.json` にだけ書き、回路図、照合に使うモデル、配布するパッケージのどれもが同じ定義を読みます。

![図8　1つの結線定義から、回路図・検証・仮想回路を作る流れ](docs/design/images/card_flow.png)

</details>

<details>
<summary><b>Unity・.NET・JavaScriptから使う</b>　仮想回路のパッケージ</summary>

同じモデルを仮想回路のパッケージとして呼び出せます。2×5符号の演算、桁スライス、カードの結線、静的タイミング、二桁ユニットの波形、五行1線の電圧比モデルを収録しています。

```js
import { packDigit, unpackDigit, addDigit } from '@radiann-kswg/bi-quinary-decimalist-structure';

const sum = addDigit(packDigit(8), packDigit(7));
unpackDigit(sum.code); // 5
sum.carry;             // 1
```

Unity（`unity/package.json`）、.NET（`dotnet/RadianN.BiQuinary.csproj`）、Node.jsとブラウザー（`model/index.mjs`）への導入方法と、各環境の呼び出し方は [仮想回路プラグイン](unity/Documentation~/usage.md) を参照してください。扱うのは論理と、データシートの最大遅延を入れたデジタル波形です。実機の電圧・電流・配線の遅延は入っていません。

</details>

<details>
<summary><b>設計資料</b>　仕様、回路、モデル、検証の資料の一覧</summary>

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

</details>

<details>
<summary><b>ほかのリポジトリとの関係</b>　CPU の具体化、五行と平衡 5 進のパッケージ</summary>

CPUの具体化は、本リポジトリを `structure/` サブモジュールとして参照する別リポジトリ [7400SeriesDecimalistProcessor](https://github.com/radiann-kswg/7400SeriesDecimalistProcessor) で進めています。基底のカード（`digit`・`cell`・`common`・`check`・`show`）の回路図と検証は本リポジトリで扱い、CPU固有のカード、基板、実機はそちらで扱います。

7400SeriesStructureは、資料の構成を参考にした別プロジェクトです。

</details>

## ライセンス

MIT License（[LICENSE](LICENSE)）。文書・KiCad ファイル・図・モデル・スクリプトすべてに適用します。サブモジュール（`quint/`・`radix/`）はそれぞれのライセンスに従います。データシートの本文・図表は含みません。

**創作ロールプレイプロンプトは、このリポジトリの MIT ライセンスの対象に含みません。** 外部またはプロジェクト設定から参照するキャラクター設定とプロンプトは、出典で示された権利者の利用条件に従います。百花繚乱研究所のキャラクターについては、[百花繚乱研究所ガイドライン](https://github.com/radiann-kswg/100BeautiesLab_CreationsDB/blob/develop/guideline.md)を参照してください。このリポジトリに置く [`SOUL.md`](SOUL.md)（「52(イツギ)」のロールプレイプロンプトの写し）は CC BY-NC 4.0 で、条件は [ROLEPLAY-LICENSE.md](ROLEPLAY-LICENSE.md) にあります。

- 図に使った書体（Zen Antique、Zen Old Mincho、Yuji Syuku、Nixie One、IBM Plex Mono）は SIL Open Font License 1.1 です。書体のファイルはリポジトリに入れず、図に描いているだけです（[図の約束](docs/design/images/README.md#図の約束)）。

ラストラステクニカ・インストゥルメントのロゴ（[`docs/brand/`](docs/brand/README.md)）はこのリポジトリの MIT License の対象に含まず、[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.ja) で提供します。
