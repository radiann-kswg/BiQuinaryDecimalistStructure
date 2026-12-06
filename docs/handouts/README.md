# 設計資料（PDF）の構成ファイル

リポジトリの Markdown と閲覧用の図面を 1 冊の PDF に組むための構成ファイルを置く。本文の正本は各 Markdown のままで、ここには写さない。PDF は置かない。

| 資料 | 構成ファイル | 内容 |
|---|---|---|
| Bi-Quinary 設計資料 | [`BiQuinary_design.json`](BiQuinary_design.json) | `README.md`（趣旨）、演算仕様 `docs/ARCHITECTURE.md`、電気設計 `docs/ELECTRICAL.md`、五行 1 線の実験カード `docs/WIRE5.md`、付録に閲覧用の図面の一覧 |

2×5 符号・演算・桁スライスの説明と図は、この冊に集める。このリポジトリを `structure/` サブモジュールとして参照する側の資料は、同じ説明を持たずにこの冊を指す。

## 組み方

```
python scripts/build_handout.py BiQuinary_design --out .private/docs-PDF --archive  # 設計資料 PDF: BiQuinary_design.pdf を上書きし、前の版を .archive/ へ移す
python scripts/build_handout.py BiQuinary_design              # .temp/handouts/BiQuinary_design_<日付>.pdf を作る（配る前の確認用）
python scripts/build_handout.py BiQuinary_design --keep-html  # 組版前の HTML も残す（見た目の確認用）
```

- 要るもの: [pandoc](https://pandoc.org/)、Chrome か Edge（ヘッドレスで PDF を書き出す）。Python は標準ライブラリだけ。
- 出力先の `.private/` と `.temp/` は Git 管理外。PDF はコミットしない。
- 見た目（書体・配色・表・章番号の灯）は `scripts/build_handout.py` の `CSS` にまとめてある。図の約束は [`../design/images/README.md`](../design/images/README.md)。

## 構成ファイル `<名前>.json`

| キー | 中身 |
|---|---|
| `title` / `subtitle` | 表紙の題と副題。頁の上の見出しは `title`（日付） |
| `repository` | 表紙の題の上に出すリポジトリ名。省くとリポジトリのフォルダ名 |
| `cover_image` | 表紙の図（リポジトリからの相対パス） |
| `status` | 表紙の「状態」の欄 |
| `contents` | 表紙の「収録」の欄 |
| `note` | 表紙の下の注記 |
| `chapters` | 章の並び（下の表） |

章（`chapters` の要素）は、次のどれか 1 つで中身を指す。パスはリポジトリのルートからの相対パス。

| キー | 中身 |
|---|---|
| `md` | Markdown を 1 本。先頭が `# 見出し` ならそれを章の題にする（`title` を書けばそちらが優先）。本文の画像（`![説明](パス)`）は図として載り、説明が図の題になる |
| `schematic` | 回路図の SVG。描いてある範囲に詰めて、A3 横の頁に置く（このリポジトリにはまだ無い） |
| `code` | ソースコードを 1 本、そのまま載せる |

共通のキー: `num`（章番号。「付録 A」なども可。数字だけの番号には、その数を 2×5 符号で表す灯が付く）、`title`、`source_label`（章の題の下に出す出典。既定はパス）、`figure_before`（`{"src", "caption"}`。章の頭に置く図）、`note`（`schematic` の説明文）、`mermaid`（下の節）。

書き下ろしの章を足すときは `docs/handouts/<名前>/*.md` に置き、ほかの文書の表や節は写さずに `<!-- include: パス section="見出し" -->` で取り込む（引数は `scripts/build_handout.py` の `expand_include`）。

## Mermaid の図を差し替える `mermaid`

`md` の章に Mermaid のコードがあると、そのままではコードの文字で載る。その章に `mermaid` を書き、上から順に差し替える図を `docs/design/images/` の閲覧用の図面から並べる。

```
"mermaid": [{"src": "docs/design/images/digit_slice.png", "caption": "図 3-1　十進桁スライス"}]
```

章の中の Mermaid の数と `mermaid` の数が合わないと止まる（正本に Mermaid の図が増えたことに気づけるように）。

## 載せてよいもの

リポジトリにある Markdown・閲覧用の図面・モデルのコードだけ。データシートの本文・図表、購入先・入手メモ、`.private/` の内容は載せない。スクリプトもそのパスを拒む。
