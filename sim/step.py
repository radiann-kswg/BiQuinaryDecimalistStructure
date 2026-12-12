#!/usr/bin/env python3
"""一桁ユニットの試作基板（hw/boards/digit-unit）の手動ステップの時定数を、式で確かめる。

    python sim/step.py

回路: VCC —Rp— STEP_SW —押しボタン— GND、STEP_SW —Rs— STEP_RC（74HC14 の入力）—C— GND。
押すと C が Rs を通して放電し、入力が VT− を下回ったところで出力 STEP が立ち上がる。
離すと C が Rp + Rs を通して充電され、入力が VT+ を上回ったところで STEP が下がる。
見るのは、押してから・離してから入力がしきい値に届くまでの最短の時間（これより短いチャタリングは
クロックにならない）と、確実に 1 回入る押下の長さ。接点が開閉を繰り返す間の途中の動きは見ない
（最短の時間のあいだ接点が閉じ続けた・開き続けたとした下限）。SPICE と実機は別に行う。
"""
from itertools import product
from math import log

from reset import VTN, VTP, lerp  # 74HC14 のしきい値（SN74HC14 SCLS085L）

RP, RS, C = 10e3, 47e3, 1e-6
R_TOL, C_TOL = 0.01, 0.20
BOUNCE = 10e-3  # 押しボタンのチャタリングの想定の上限（型番を選んだらデータシートの値に替える）

rows = []
for vcc, kp, ks, kc in product((4.75, 5.25), (-1, 1), (-1, 1), (-1, 1)):
    rp, rs, c = RP * (1 + kp * R_TOL), RS * (1 + ks * R_TOL), C * (1 + kc * C_TOL)
    vtn = [lerp(VTN[k], vcc) for k in ("min", "max")]
    vtp = [lerp(VTP[k], vcc) for k in ("min", "max")]
    press = [rs * c * log(vcc / v) for v in reversed(vtn)]              # 満充電から。早い・遅い
    release = [(rp + rs) * c * log(vcc / (vcc - v)) for v in vtp]       # 0 V から。早い・遅い
    rows.append((press[0], press[1], release[0], release[1]))
press_min, press_max = min(r[0] for r in rows), max(r[1] for r in rows)
release_min, release_max = min(r[2] for r in rows), max(r[3] for r in rows)
print(f"押してから STEP が立ち上がるまで: {press_min * 1e3:.1f}〜{press_max * 1e3:.1f} ms")
print(f"離してから STEP が下がるまで（放電し切ってから離したとき）: {release_min * 1e3:.1f}〜{release_max * 1e3:.1f} ms")
print(f"確実に 1 回入る押下: {press_max * 1e3:.0f} ms 以上。次に押せるまで: {release_max * 1e3:.0f} ms 以上")
ok = press_min > BOUNCE and release_min > BOUNCE
print(f"チャタリング {BOUNCE * 1e3:.0f} ms 以内なら届かない: {'合格' if ok else '不合格'}")
raise SystemExit(0 if ok else 1)
