# 閲覧用の図面

符号、演算、回路の流れを人が読み取るための図。Claude Design のキャンバス「X5Y2DP 設計図」の頁「Bi-Quinary 論理」で作図し、PNG に書き出したもの。

- 正本ではない。内容の正本は下の表の「対応する箇所」。食い違ったら正本を正とし、図を直す。
- 図を直すときは、下の「作り方」の順で元を直してから書き出し直す。この PNG を画像編集で直さない。
- 2×5 符号と演算の図はこのリポジトリに集める。参照する側のリポジトリ（7400SeriesDecimalistProcessor など）は、`structure/` サブモジュール越しにここの図を使い、写しを持たない。

| ファイル | アートボード | 内容 | 対応する箇所 |
|---|---|---|---|
| `features.png` | ReadmeFeatures | このリポジトリでできることの早見（符号、加算と XOR、五行の演算、月令の配当、一桁の回路、仮想回路）と、最初に試すコマンド | `README.md` 冒頭と「できること」 |
| `code_split.png` | ReadmeCode | 十進の 7 を陰陽（5 以上か）と五行（5 で割った余り）に分ける。2×5 の表での位置 | `README.md`「1桁を二つの選択で表す」、`docs/ARCHITECTURE.md`「表現」 |
| `phase_cycle.png` | ReadmeCycle | 五行の巡り。相生（1 つ先）と相剋（2 つ先） | `README.md`「1桁を二つの選択で表す」、`docs/ARCHITECTURE.md`「五行・陰陽の論理演算」 |
| `carry_modes.png` | ReadmeCarry | 8 と 7 の十進加算（繰り上がりを通す）と桁の XOR（繰り上がりを止める） | `README.md`「繰り上がりで演算を切り替える」、`docs/ARCHITECTURE.md` |
| `lines_2plus5.png` | ReadmeLines | 4 ビットでの保持と、2+5 線での表示・検査。単線反転の検出 | `README.md`「二値回路で保持・表示する」、`docs/ELECTRICAL.md` 1 章・4 章 |
| `code_table.png` | Main | 2×5 符号の表（十進 0〜9 と五行・陰陽、コンパクト符号、方角に合わせた LED の並び） | `docs/ARCHITECTURE.md`「表現」、`docs/ELECTRICAL.md` 4 章の LED |
| `arith_blocks.png` | ArithBlocks | 一桁の演算の流れ（検査、五値加算、二値加算、結果） | `docs/ARCHITECTURE.md`「電気電子アーキテクチャ」 |
| `digit_slice.png` | DigitSlice | 十進桁スライス（五行の段と陰陽の段、補正と繰り上がりの門） | `docs/ELECTRICAL.md` 3 章 |
| `signed_relation.png` | BiqSignedRelation | 平衡 5 進の桁 s = X−2、零の置き場所、木を A とした符号つきの関係と表 | `docs/ARCHITECTURE.md`「平衡 5 進の 1 桁として読む」 |
| `raid_parity.png` | BiqRaid | 桁の XOR で P を作り、関係で失われた 1 列を戻す（8・7・3 の例）。balanced-radix との違い、Q を扱わない理由 | `docs/ARCHITECTURE.md`「RAID 風の保守」 |
| `getsurei_table.png` | GetsureiTable | 月令の五行配当。余り X の列ごとの行（土・水・火・木・金）、現行方式の行との対比、十進 0〜9 とコンパクト符号、相生順の番号 F、方位、羅盤の配置 | `docs/ARCHITECTURE.md`「月令の五行配当」の「対応」 |
| `getsurei_cycle.png` | GetsureiCycle | 月令配当での相生・相剋の巡りと、行に当たる桁。変換の表 f・g、8 の INC・相生・相剋の例 | `docs/ARCHITECTURE.md`「月令の五行配当」の「対応」「演算の区別」、`model/verify.mjs` の固定表 |
| `unit_cards.png` | UnitCards | 一桁ユニットのカード（`digit`・`cell`・`common` と任意の `check`）と、カードの間を渡る信号 | `README.md`「一桁ユニットをカードで組む」、`docs/REQUIREMENTS.md` D5・D9・D14、`hw/cards/*/card.json` の `connector`、`model/card.mjs` の `unitCards` |
| `card_flow.png` | CardFlow | `card.json` と pinspec から、回路図（`gen_card.py`）、検証（`model/`・`sim/`）、仮想回路のパッケージ（`gen_packages.mjs`）を作る流れ | `README.md`「モデルを動かす」、`docs/REQUIREMENTS.md` D3・D4・D7、`unity/Documentation~/usage.md` |

書き出し: 2026-12-12（見た目を「漆と真鍮の計器盤」に新調。図の中身は 2026-12-06〜12-10 の版から変えていない）。演算仕様 v0.3、電気設計 v0.2、要件定義 v0.3 に対応。

`code_split`・`phase_cycle`・`carry_modes`・`lines_2plus5`・`code_table`・`signed_relation`・`raid_parity` に出る五行の色と並びは、現行方式（X を相生順の番号としても読む、既定）の読み。月令配当の読みは `getsurei_table`・`getsurei_cycle` の 2 枚に描く。

`getsurei_table`・`getsurei_cycle` の 2 枚は 2026-12-12 に追加した。白地の元は無く、`project/work/style/getsurei.mjs` が直接描く（値は変換の表 f・g から作り、行の並び・周期・8 の例を `assert` で確かめる）。

`features` は 2026-12-12 に追加した。白地の元は無く、`project/work/style/features.mjs` が直接描く（`8 + 7`・`8 xor 7`・月令の並びは `model/` の関数を実行して埋め、`assert` で確かめる。リポジトリの場所は環境変数 `BIQ`）。

`UnitCards`・`CardFlow` の 2 枚は、IC の個数や検証の件数のように増減する数を図に入れていない（IC の型番の並びだけは `card.json` から写した）。

## 作り方

図は 2 段で作る。中身（配置と文）は白地のアートボードで決め、見た目はそこから機械的に写す。作業ファイルはキャンバスの `project/work/` に置いてある。

1. 中身を直す。白地の元は `project/work/style/src/<アートボード>.src.html`。`Biq*` の 2 枚は作図スクリプト `project/work/biquinary/`（`node build.mjs biq`。値は `model/` の関数を実行して埋め、図の文は `assert` で確かめる。リポジトリの場所は環境変数 `BIQ`）、`UnitCards`・`CardFlow` は `project/work/cards/mk.mjs` が書き出すので、そちらを直して出力を `src/` へ `<アートボード>.src.html` の名前で置く。`Main`（符号の表）、月令の 2 枚（`Getsurei*`）、`ReadmeFeatures` は白地の元が無く、`project/work/style/main.mjs`・`getsurei.mjs`・`features.mjs` が直接描く。
2. 見た目を写して撮る。`project/work/style/` で `node build.mjs [アートボード名...]`。`lacquer.mjs` が色と書体を写して枠・隅飾り・印を足し、`canvas/<アートボード>.dc.html`（キャンバスへ送るアートボード）と `out/<ファイル>.png`（2 倍の解像度）を書き出す。Playwright が要る。書体は Google Fonts から読む。つながらない環境では、下の 5 書体の ttf を置いたフォルダを環境変数 `FONT_DIR` で渡す（ファイル名は `shoot.mjs`）。
3. `canvas/*.dc.html` をキャンバスへ送り、`out/*.png` をこのフォルダへ置く（`x5y2dp_datapath.png` は 7400SeriesDecimalistProcessor の同じフォルダ）。

書体の字幅が白地の元と違うため、折り返しが変わる箇所は `lacquer.mjs` の `PATCH` に図ごとの手当てを書く。書き出した PNG は必ず目で確かめる。

## 図の約束

見た目の主題は「漆と真鍮の計器盤」。古い中国の器物（漆、真鍮、朱の印、羅盤、雷文）と、ニキシー管の時代の計測器を重ねる。

- 地は漆黒 `#17120e`、箱の面は `#221a14`（群をまとめる面と二進の箱は `#30251b`）。枠・罫・矢印は真鍮 `#b99a5b`（控えめな線は `#7d6838`・`#5a4a2e`）。文字は生成り `#efe3c8`、補足の文字は `#a89a7e`。
- 五行の色は LED の案（`docs/ELECTRICAL.md` 4 章）と同じ色相で、暗い地で見分けやすい明るさにする。木 = 緑 `#4fae84`、火 = 赤 `#e2533f`、土 = 黄 `#d9a826`、金 = 白 `#ebe6d8`、水 = 青 `#4f88d8`。
- 陰陽は色でなく形で分ける。月（Y = 0）は輪、日（Y = 1）は塗り。色の見分けに頼らずに読める。
- 十進の数字は、ニキシー管の橙 `#ff8f3f` に灯りのにじみを付けて描く。符号の表では網目のある管に入れる。
- 実線の矢印は相生と繰り上がりの通り道、破線の矢印は相剋、横棒で終わる線は止めた繰り上がり。
- 四辺に二重の真鍮の枠、四隅に雷文の隅飾り、題の左に朱 `#b5382a` の印（図の主題を 2 字で）。方角の並びは羅盤の目盛りの上に描く。
- 文字は図の幅 1128 px に対して 13 px 以上（A4 の本文幅に置いて約 6 pt 以上）。
- 書体は、題が Zen Antique、本文が Zen Old Mincho、五行と月・日の字が Yuji Syuku（筆）、数字が Nixie One、符号・信号名・ファイル名が IBM Plex Mono。5 つとも SIL Open Font License 1.1（Google Fonts の配布元 `google/fonts` の `ofl/<書体>/OFL.txt` で 2026-12-12 に確認）。書体のファイルはリポジトリに入れず、図に描くだけ。
- 設計資料 PDF（`scripts/build_handout.py`）は、同じ書体（Zen Antique・Zen Old Mincho・IBM Plex Mono）を生成りの紙 `#f4ecd8` に墨 `#2a211a`・朱 `#b5382a`・真鍮 `#a8894e` で組み、図は漆黒の板として載る。章番号の灯は紙の上で見えるように、木 `#2f7d5a`、火 `#c43a2f`、土 `#b98a12`、金 `#7d858d`（白の代わりの灰）、水 `#1e4f8f` を使う。
