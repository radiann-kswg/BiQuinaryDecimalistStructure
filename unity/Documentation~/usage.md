# Bi-Quinary Decimalist Structure 仮想回路

2×5 符号の演算、桁スライス、KiCad のカード結線、二桁ユニットのデジタル波形、五行1線の電圧比モデルをライブラリとして利用できる。符号と信号の定義は リポジトリの `docs/ARCHITECTURE.md` と `docs/ELECTRICAL.md` に従う。

## 導入

| 環境 | 方法 |
| --- | --- |
| Unity 2022.3 以降 | Package Manager の **Add package from disk** で、このリポジトリの `unity/package.json` を選ぶ。カスタム asmdef から使う場合は `RadianN.BiQuinary` をアセンブリ参照に加える。 |
| .NET | `dotnet add reference <checkout>/dotnet/RadianN.BiQuinary.csproj`。NuGet 用のローカル成果物は `dotnet pack dotnet/RadianN.BiQuinary.csproj --output .temp/packages` で生成する。 |
| Node.js | 利用プロジェクトから `npm install <checkout>`。ES Modules で `@radiann-kswg/bi-quinary-decimalist-structure` を読み込む。ローカル tarball は `npm pack --pack-destination .temp` で生成する。 |
| ブラウザー | 静的配信した `model/index.mjs` を `<script type="module">` 内から読み込む。npm パッケージに含まれる `model/` の ES Modules 一式を配信する。 |

各環境で単独で動作する。 `quint` と `radix` のサブモジュールは既存検証の任意の相互照合に使う。

## 桁の加算

### Unity・.NET

```csharp
using RadianN.BiQuinary;

var sum = DecimalLogic.AddDigit(DecimalLogic.PackDigit(8), DecimalLogic.PackDigit(7));
int ones = DecimalLogic.UnpackDigit(sum.Code); // 5
int carry = sum.Carry; // 1

var timing = Timing.Calculate(2);
int maxRegisterPathNs = timing.Register.Nanoseconds;
```

### JavaScript

```js
import { packDigit, unpackDigit, addDigit, timing } from '@radiann-kswg/bi-quinary-decimalist-structure';

const sum = addDigit(packDigit(8), packDigit(7));
const ones = unpackDigit(sum.code); // 5
const carry = sum.carry; // 1

const maxRegisterPathNs = timing(2).reg.worst.need;
```

## 回路を進める

| 対象 | C# | JavaScript |
| --- | --- | --- |
| 2×5 符号、五行の関係・演算、奇偶 | `DecimalLogic` | `packDigit`、`unpackDigit`、`add5`、`rel5`、`parity` など |
| 組合せ回路、2+5 線 | `Gates.DigitSlice`、`Gates.WordSlice`、`Gates.DisplayLines`、`Gates.LinesOk` | `digitSlice`、`wordSlice`、`displayLines`、`linesOk` |
| 月令配当の表示、表示段 | `Gates.GetsureiLines`、`Gates.GetsureiLinesIn`、`Gates.GetsureiDisplayLines`、`Gates.ShowOut` | `getsureiLines`、`getsureiLinesIn`、`getsureiDisplayLines`、`showOut` |
| レジスタ、リセット、FAULT | `Gates.UnitOut`、`Gates.UnitStep` | `unitOut`、`unitStep` |
| カードの結線 | `CardCircuit.LoadCard`、`CardCircuit.LoadUnit` | `loadCard`、`loadUnit(unitCards(n))` |
| 静的タイミングと二桁の波形 | `Timing.Calculate`、`Waveform.Simulate` | `timing`、`simulate`、`SCENES` |
| 五行1線の送受信 | `Wire5.Tx`、`Wire5.Level`、`Wire5.Taps`、`Wire5.Rx` | `wire5Tx`、`wire5Level`、`wire5Taps`、`wire5Rx` |

桁配列は下位桁から並べる。 `packDigit`／`PackDigit` は十進の 0〜9 をコンパクト符号に変換する。 `unitStep`／`UnitStep` は明示的にクロックの立ち上がりを1回進める。 `LOAD_n` は L で書込みを許可し、`POR_n` は L でリセットをかける。無効符号の検出を試す場合はコンパクト符号を直接渡す。

カード名は `digit`・`cell`・`common`・`check`・`show`。 `CardInstance`（C#）または `{ card, name, nets }`（JavaScript）でカードの端子を同じ名前のネットにつなげる。 `Settle`／`settle` は組合せ回路の安定後の値を返す。 `Tick`／`tick` は渡した状態を更新し、捕捉前に安定したネットを返す。捕捉後の値は `Settle`／`settle` で読める。各カードの信号名・極性は リポジトリの `hw/cards/` を参照する。

波形シミュレーションでは各周期の B、`LOAD_n`、リセット入力を指定する。必要に応じて信号の到着ずれ、レジスタへの故障注入、一時的な過渡の観測も指定できる。 ナノ秒単位の遷移、タイミング違反、クロック単位のモデルとの不一致を取得できる。波形は二桁の加算モードを扱う。五行1線は抵抗とコンパレータのモデルで、アナログのリセット過渡は既存の SPICE モデルを使う。

JavaScript では `loadUnit` の `card` に、既知の IC を使った外付けカードの `card.json` オブジェクトも渡せる。`timing(2, { extraCards: instances, loadCorrection: true })` は二桁ユニットに追加して負荷を調べる。`reg.at` と `ext.at` はレジスタと外部入力から各ネットまでの到達時刻（ns）。外部ドライバの駆動能力は別途確認する。

```js
import { cardWave, loadUnit, showCards } from '@radiann-kswg/bi-quinary-decimalist-structure';

const display = loadUnit(showCards(2, { check: false }));
const pins = { VALID: 0, O0_Y: 0, O0_X2: 1, O0_X1: 0, O0_X0: 1,
               O1_Y: 0, O1_X2: 0, O1_X1: 0, O1_X0: 0 };
const wave = cardWave(display, pins);
wave.advance(0, { VALID: 1, O0_X2: 0, O0_X0: 0 });
const stable = wave.advance(151);
console.log(stable.DERR0_n, wave.transitions.DERR0_n);
```

`cardWave` は初期入力で指定した端子を時刻の昇順で駆動する。同時に変える端子はまとめて渡す。遅延は 50 pF 欄の最大値で、負荷補正やセットアップ・ホールドの判定は含まない。

## 生成と検証

カード結線の正本は `hw/cards/*/card.json` と `hw/pinspec/`。修正後はブラウザー・Node.js・C# 用の結線データを再生成する。

```powershell
node scripts/gen_packages.mjs
node scripts/gen_packages.mjs --check
node model/verify.mjs
node model/wave.mjs
node tests/package-vectors.mjs .temp/package-vectors.json
dotnet run --project tests/dotnet/VerifyBiQuinary.csproj --artifacts-path .temp/dotnet-artifacts -- .temp/package-vectors.json
```
