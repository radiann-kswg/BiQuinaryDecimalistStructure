# 二桁ユニットのデータシート照合

[電気設計](ELECTRICAL.md)の R11・R12・R15 の参照表。2026-12-10 に下記の版の PDF を画像化して、遅延に使った欄を目視で照合した。数値は温度 −40〜85 ℃、VCC 4.5 V、CL 50 pF の商用品の最大値（セットアップ、ホールド、幅、解除回復は必要時間。特記した 173 の 150 pF 欄を除く）。静止電流は VCC 6 V・入力を電源レールに固定した欄。

| 型番 | 資料・版・ページ | 採用する遅延・必要時間（ns） | ICC 最大（µA） |
|---|---|---|---:|
| TI SN74HC02N（PDIP） | [SCLS076G、2020-12](https://www.ti.com/lit/ds/symlink/sn74hc02.pdf)、p.5 §6.5、p.6 §6.7 | A/B→Y 23 | 20 |
| TI SN74HC08N（PDIP） | [SCLS081J、2025-02](https://www.ti.com/lit/ds/symlink/sn74hc08.pdf)、p.5 §5.5、p.6 §5.7 | A/B→Y 25 | 20 |
| TI SN74HC14N（PDIP） | [SCLS085L、2025-02](https://www.ti.com/lit/ds/symlink/sn74hc14.pdf)、p.5 §5.5、p.6 §5.7 | A→Y 31 | 20 |
| TI SN74HC32N（PDIP） | [SCLS200F、2021-04](https://www.ti.com/lit/ds/symlink/sn74hc32.pdf)、pp.5–6 §6.6、p.6 §6.8 | A/B→Y 25 | 20 |
| TI SN74HC86N（PDIP） | [SCLS100F、2021-04](https://www.ti.com/lit/ds/symlink/sn74hc86.pdf)、p.5 §6.4、p.6 §6.6 | A/B→Y 25 | 20 |
| TI SN74HC138N（PDIP） | [SCLS107G、2021-10](https://www.ti.com/lit/ds/symlink/sn74hc138.pdf)、p.6 §6.7、p.7 §6.10 | 選択→Y 45、許可→Y 39 | 80 |
| TI SN74HC139N（PDIP） | [SCLS108E、2022-02](https://www.ti.com/lit/ds/symlink/sn74hc139.pdf)、p.5 §5.4–5.5 | 選択・許可→Y 44 | 80 |
| TI SN74HC148N（PDIP） | [SCLS109H、2022-03](https://www.ti.com/lit/ds/symlink/sn74hc148.pdf)、p.5 §6.4–6.5 | 入力 1–7→A 45、0–7→GS 48・EO 38。EI→A 49・GS 36・EO 41 | 80 |
| TI CD74HC283E（PDIP） | [SCHS176E、2022-07](https://www.ti.com/lit/ds/symlink/cd74hc283.pdf)、p.5 §5.4、p.6 §5.5 の HC 欄 | CIN→S0・S1・S2・S3 は 40・45・49・58、CIN または A/B→COUT 49、A/B→和 53 | 80 |
| TI SN74HC541N（PDIP） | [SCLS305E、2022-05](https://www.ti.com/lit/ds/symlink/sn74hc541.pdf)、p.6 §6.7、p.7 §6.10 | A→Y 29、OE→Y は許可 38・禁止 38 | 80 |
| TI SN74HC688N（PDIP） | [SCLS010F、2022-05](https://www.ti.com/lit/ds/symlink/sn74hc688.pdf)、p.5 §5.4–5.5 | データ→P=Q 53、OE→P=Q 30 | 80 |
| 東芝 TC74HC173AP（DIP）/AF（SOP） | [TC74HC173AP/AF、2014-03-01](https://toshiba.semicon-storage.com/info/TC74HC173AF_datasheet_en_20140301.pdf?did=11706&prodName=TC74HC173AF)、pp.4–6 | CK→Q と CLR→Q 29（150 pF は 39）、セットアップ D 19・G 25、ホールド 0、解除回復 5、CLR と CK の各幅 19 | 40 |
| 東芝 TC74HC175AP（DIP） | [TC74HC175AP/AF、2014-03-01](https://toshiba.semicon-storage.com/info/docget.jsp?did=12022&prodName=TC74HC175AF)、pp.4–6 | CK→Q 35、CLR→Q 32、セットアップ 19、ホールド 0、解除回復 19、CLR と CK の各幅 19 | 40 |

74HC148 の入力 0 は A0〜A2 の反転出力を変えない。表に 0→A の遅延欄はなく、二桁の標準構成に 148 は入らない。東芝 TC74HC173AF と AP は同じ版の資料に記載される。カードの設計表記と照合したメーカーに従う。SN74HC08N・SN74HC14N の `pinspec` に記載の XBLW 資料はピン配置の照合履歴であり、この表の特性値を XBLW 品へ流用するには別途照合が必要。

電源の計算に使った Cpd は代表値で、TI の PDF の文字層から読み取った。02 は p.7 の 4.5 pF/ゲート、08 は p.7 の 20、14 は p.7 の 20、32 は p.7 の 20、86 は p.6 の 35、138 は p.4 の 85 pF/個、139 は p.5 の 25 pF/デコーダ、283 は p.6 の HC 欄の 70 pF/個、688 は p.5 の 40 pF/個。東芝の算式は各 p.6 にあり、173 は 28 + 17n pF、175 は 32 + 21n pF（n は動作するフリップフロップ数）。148 は試算に 100 pF の設計仮値を使った。541 は p.8 §6.14 の 35 pF/回路（目視）。

SN74HC541N の行は 2026-12-12 に追加した。7400SeriesCollection の収集済みの PDF（SCLS305E）を画像化して、機能表（p.11 表 8-1）、ピン配置（p.3）、p.6 の直流特性（VOL 最大 0.33 V は 4.5 V・6 mA、IOZ 最大 ±5 µA、Ci 最大 10 pF）、p.7 のスイッチング特性を目視で照合した。150 pF の欄（p.8 §6.13: A→Y 41、許可 50）は使っていない。
