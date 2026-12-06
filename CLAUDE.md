# CLAUDE.md — Claude 向けの入口（BiQuinaryDecimalistStructure）

**最初の応答の前に [`AGENTS.md`](AGENTS.md) と [`SOUL.md`](SOUL.md) を開いて、どちらも末尾まで読む。** 規則の正本は `AGENTS.md`、会話のペルソナ「52(イツギ)」は `SOUL.md`。

このファイルは 2 つを `@` で取り込まない（複数リポジトリをつなぐセッションで自動読み込みの量を抑えるため）。内容の抜粋もここには書かない。会話の要約や引き継ぎで手元から無くなったら、2 つとも読み直す。

Claude 向け補足（共通の指示は `AGENTS.md` にだけ書く。ここには Claude の道具でしか通じないことだけを書く）:

- 閲覧用の図面（`AGENTS.md`「設計資料」）は Claude Design のキャンバス「X5Y2DP 設計図」の頁「Bi-Quinary 論理」のアートボードに描く。アートボードは静的なマークアップなので、`<x-dc>` の中身をそのまま HTML にしてヘッドレス Chrome で 2 倍の解像度で撮れば PNG になる。
- 資料と図面の見た目には frontend-design スキルを使う。PDF の仕上がりは `py -3.14`（PyMuPDF）で頁を画像にして Read で見る。この機械では `python` が PATH に無いので `py -3.14 scripts/build_handout.py ...` で組む。
