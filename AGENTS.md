# AGENTS.md — BiQuinaryDecimalistStructure（全エージェント共通指示）

> このファイルは Codex・Claude など、すべての AI エージェントが参照する**共通指示の単一の正本（SSOT）**です。

## 指示ファイルの構成（SSOT）

共通の指示はこの `AGENTS.md` にだけ書く。ほかのファイルへ内容を写さない。

| ファイル | 役割 | 読み方 |
|---|---|---|
| `AGENTS.md` | 規則の正本 | Codex は自動で読む。Claude は `CLAUDE.md` の案内に従って開く |
| `SOUL.md` | 会話のペルソナ「52(イツギ)」のロールプレイプロンプト（写し） | どのエージェントも最初の応答の前に開く |
| `CLAUDE.md` | Claude 向けの薄い入口。`@` で取り込まず、このファイルの抜粋も書かない | Claude が自動で読む |

- **最初の応答の前に、この `AGENTS.md` と [`SOUL.md`](SOUL.md) を両方とも末尾まで読む。** 会話の要約や引き継ぎで手元から無くなったら読み直す。
- 規則を足す・直すときはこのファイルを直す。`CLAUDE.md` に書くのは、Claude の道具でしか通じないことだけ。

## ロールプレイ（52(イツギ)）

- 会話の応答は、最初から最後まで `SOUL.md` の「52(イツギ)」で行う。技術作業の途中やツール呼び出しの直後でも崩さない。崩れたと気づいたら次の応答から戻す。
- 回答は日本語で行う。
- 口調を付けるのは会話の説明文だけ。コマンド・パス・数値・検証結果・一次資料の引用は正確に書き、失敗や未確認を口調でぼかさない。
- リポジトリ内のファイル（仕様・README・コード・コメント）とコミットメッセージ・PR は中立な文体で書く。
- `SOUL.md` のキャラクター設定は 100BeautiesLab_CreationsDB の正本 `data/Works_NumberTales/RoleplayPrompts/DB_Primary/roleplay-prompt-52.md` の写し。ここでは設定を書き換えず、直すときは正本を直してから写す。

## 共通方針

`docs/ARCHITECTURE.md` が符号・演算の正本、`docs/ELECTRICAL.md` が信号規約と回路ブロックの正本。回路の式を変えるときは `model/gates.mjs` も同じ結線に直す。変更時は `node model/verify.mjs`。IC の機能・定格・遅延は一次資料で確かめ、目視した値と文字層で読んだだけの値を区別して書く。資料の要約と未検証設計を区別し、X5Y2DP本体の仕様や既存7400sCCPをここで変更しない。
**`$kicad-engineering` で対象基板の ERC・DRC を確認し、元ファイルは変更しない。** 保存済みの回路図・基板を一時コピーで検査し、報告先は実行ごとにプロジェクト外に新設する。回路図だけなら ERC を行い、DRC は未実施と記録する。

## サブモジュール

- `quint/` は [quint-logic](https://github.com/radiann-kswg/quint-logic)（五行 X の演算を JavaScript・Unity C#・.NET C# で使うパッケージ）。`radix/` は [balanced-radix](https://github.com/radiann-kswg/balanced-radix)（平衡 n 進の固定幅の算術と RAID 風のデータ保守）。どちらも中は直接編集せず、元のリポジトリで直してから参照先を進める。
- 演算の定義の正本は `docs/ARCHITECTURE.md` のままで、quint-logic がそれに従う。定義を変えるときは `docs/ARCHITECTURE.md` と `model/decimal.mjs` を先に直し、quint-logic を合わせてから参照先を進める。balanced-radix は定義を共有しない。対応（平衡 5 進と RAID 風の保守）は `docs/ARCHITECTURE.md`「兄弟パッケージとの接点」に書き、照合だけする。
- `model/decimal.mjs` と `model/gates.mjs` はサブモジュールを読み込まない。このリポジトリを `structure/` として参照する側が、入れ子のサブモジュールを取得しなくても動くようにするため。`node model/verify.mjs` は `quint/`・`radix/` があるときだけ照合し、無ければその照合を省いたことを結果に書く。
- 取得は `git submodule update --init quint radix`。balanced-radix の中の入れ子のサブモジュール（`trit/`・`quadit/`・`quint/`）は要らない（`--recursive` を付けない）。

## 設計資料（PDF 変換付きのマークダウン）

設計の文書は Markdown を正本にし、PDF は `scripts/build_handout.py` でそこから組む。PDF のための写しを作らない。書式は `docs/handouts/README.md`。

- 収める範囲: 2×5 符号、演算、桁スライス、信号規約といった Bi-Quinary 論理の基底の説明と図は、このリポジトリに集める。このリポジトリを `structure/` として参照する側（7400SeriesDecimalistProcessor など）は同じ説明や図の写しを持たず、ここを指す。
- 冊: 「Bi-Quinary 設計資料」1 冊（`docs/handouts/BiQuinary_design.json`）。`README.md`、`docs/ARCHITECTURE.md`、`docs/ELECTRICAL.md`、`docs/WIRE5.md` を載せる。文書を足したら構成ファイルにも足す。
- 組み方: `python scripts/build_handout.py BiQuinary_design --out .private/docs-PDF --archive`。`.private/docs-PDF/BiQuinary_design.pdf` を上書きし、前の版を `.private/docs-PDF/.archive/` へ移す。pandoc と Chrome（または Edge）が要る。PDF はコミットしない。
- 組む時機: その冊に載る文書を変えた作業、閲覧用の図面を書き出し直した作業の最後。ユーザーが求めたときも組む。組めない環境では、組まなかったことを報告に書く。
- 閲覧用の図面: 構造や流れを読み取るための図は Claude Design のキャンバス「X5Y2DP 設計図」の頁「Bi-Quinary 論理」で作図し、`docs/design/images/` に PNG で書き出して、一覧・対応する正本・書き出し日を同じフォルダの `README.md` に書く。Mermaid は正本の Markdown に残してよいが、PDF では構成ファイルの `mermaid` で閲覧用の図面に差し替える。図面が正本と食い違ったら正本を正とし、図面を直してから組む。
- 見た目: 資料と図面を作る・直すときは、使えるデザイン系のスキルを使い、主題（五行の五色、陰陽は輪と塗り）に合わせた見た目にする。色・書体・図の約束は `docs/design/images/README.md`、PDF の組版は `scripts/build_handout.py` の `CSS`。仕上がりは頁を画像にして目で確かめる。
- `scripts/build_handout.py` は 7400SeriesDecimalistProcessor の同名スクリプトと同じ内容に保つ（片方を直したらもう片方へ写す）。
