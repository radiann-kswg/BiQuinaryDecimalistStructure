# 閲覧用の図面

符号、演算、回路の流れを人が読み取るための図。Claude Design のキャンバス「X5Y2DP 設計図」の頁「Bi-Quinary 論理」で作図し、PNG に書き出したもの。

- 正本ではない。内容の正本は下の表の「対応する箇所」。食い違ったら正本を正とし、図を直す。
- 図を直すときは、キャンバスのアートボードを直してから書き出し直す（`Biq*` の 2 枚はアートボードではなく下の作図スクリプトを直す。`UnitCards`・`CardFlow` の 2 枚はアートボードを直して `shoot.mjs` で撮る）。この PNG を画像編集で直さない。
- 2×5 符号と演算の図はこのリポジトリに集める。参照する側のリポジトリ（7400SeriesDecimalistProcessor など）は、`structure/` サブモジュール越しにここの図を使い、写しを持たない。

| ファイル | アートボード | 内容 | 対応する箇所 |
|---|---|---|---|
| `code_split.png` | ReadmeCode | 十進の 7 を陰陽（5 以上か）と五行（5 で割った余り）に分ける。2×5 の表での位置 | `README.md`「1桁を二つの選択で表す」、`docs/ARCHITECTURE.md`「表現」 |
| `phase_cycle.png` | ReadmeCycle | 五行の巡り。相生（1 つ先）と相剋（2 つ先） | `README.md`「1桁を二つの選択で表す」、`docs/ARCHITECTURE.md`「五行・陰陽の論理演算」 |
| `carry_modes.png` | ReadmeCarry | 8 と 7 の十進加算（繰り上がりを通す）と桁の XOR（繰り上がりを止める） | `README.md`「繰り上がりで演算を切り替える」、`docs/ARCHITECTURE.md` |
| `lines_2plus5.png` | ReadmeLines | 4 ビットでの保持と、2+5 線での表示・検査。単線反転の検出 | `README.md`「二値回路で保持・表示する」、`docs/ELECTRICAL.md` 1 章・4 章 |
| `code_table.png` | Main | 2×5 符号の表（十進 0〜9 と五行・陰陽、コンパクト符号、方角に合わせた LED の並び） | `docs/ARCHITECTURE.md`「表現」、`docs/ELECTRICAL.md` 4 章の LED |
| `arith_blocks.png` | ArithBlocks | 一桁の演算の流れ（検査、五値加算、二値加算、結果） | `docs/ARCHITECTURE.md`「電気電子アーキテクチャ」 |
| `digit_slice.png` | DigitSlice | 十進桁スライス（五行の段と陰陽の段、補正と繰り上がりの門） | `docs/ELECTRICAL.md` 3 章 |
| `signed_relation.png` | BiqSignedRelation | 平衡 5 進の桁 s = X−2、零の置き場所、木を A とした符号つきの関係と表 | `docs/ARCHITECTURE.md`「平衡 5 進の 1 桁として読む」 |
| `raid_parity.png` | BiqRaid | 桁の XOR で P を作り、関係で失われた 1 列を戻す（8・7・3 の例）。balanced-radix との違い、Q を扱わない理由 | `docs/ARCHITECTURE.md`「RAID 風の保守」 |
| `unit_cards.png` | UnitCards | 一桁ユニットのカード（`digit`・`cell`・`common` と任意の `check`）と、カードの間を渡る信号 | `README.md`「一桁ユニットをカードで組む」、`docs/REQUIREMENTS.md` D5・D9・D14、`hw/cards/*/card.json` の `connector`、`model/card.mjs` の `unitCards` |
| `card_flow.png` | CardFlow | `card.json` と pinspec から、回路図（`gen_card.py`）、検証（`model/`・`sim/`）、仮想回路のパッケージ（`gen_packages.mjs`）を作る流れ | `README.md`「モデルを動かす」、`docs/REQUIREMENTS.md` D3・D4・D7、`unity/Documentation~/usage.md` |

書き出し: 2026-12-06（`signed_relation.png`・`raid_parity.png` は 2026-12-08、`unit_cards.png`・`card_flow.png` は 2026-12-10）。演算仕様 v0.3、電気設計 v0.2、要件定義 v0.3 に対応。

`UnitCards`・`CardFlow` の 2 枚は、IC の個数や検証の件数のように増減する数を図に入れていない（IC の型番の並びだけは `card.json` から写した）。

`Biq*` の 2 枚は作図スクリプトで作った。値は `model/` の関数を実行して埋め、図の文は `assert` で確かめている。スクリプトはキャンバスの `project/work/biquinary/`（`biq.mjs`・`lib.mjs`・`build.mjs`）に置いてあり、そのフォルダで `node build.mjs biq` を実行すると、PNG とキャンバス用の `.dc.html` を書き出す（リポジトリの場所は環境変数 `BIQ`）。

## 図の約束

- 五行の色は LED の案（`docs/ELECTRICAL.md` 4 章）に合わせる。木 = 緑 `#2f7d5a`、火 = 赤 `#c43a2f`、土 = 黄土 `#b98a12`、金 = 灰 `#7d858d`（白の代わり。白い紙で見えるように）、水 = 青 `#1e4f8f`。
- 陰陽は色でなく形で分ける。月（Y = 0）は輪、日（Y = 1）は塗り。色の見分けに頼らずに読める。
- 実線の矢印は相生と繰り上がりの通り道、破線の矢印は相剋、横棒で終わる線は止めた繰り上がり。
- 文字は図の幅 1128 px に対して 13 px 以上（A4 の本文幅に置いて約 6 pt 以上）。
- 書体は見出しが明朝（Noto Serif JP）、本文がゴシック（BIZ UDP ゴシック）。設計資料 PDF（`scripts/build_handout.py`）と同じ。
