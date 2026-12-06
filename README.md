# BiQuinaryDecimalistStructure

五行と陰陽に着想を得た2×5十進桁の符号化、演算、回路ブロックを整理する独立リポジトリ。着想・設計段階です。

- [演算・電気電子アーキテクチャ仕様](docs/ARCHITECTURE.md)
- [電気設計（信号規約、桁スライスの回路、表示と検査）](docs/ELECTRICAL.md)
- [参考モデル](model/decimal.mjs)／[IC 単位の構造モデル](model/gates.mjs)／[検証](model/verify.mjs): `node model/verify.mjs`（標準機能のみ）
- CPUの具体化: [7400SeriesDecimalistProcessor](https://github.com/radiann-kswg/7400SeriesDecimalistProcessor)。このリポジトリを `structure/` サブモジュールとして参照します。7400SeriesStructuresは資料の構成を参考にした別プロジェクトです。
