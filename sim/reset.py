"""common カードのリセット回路（R1・C1・D1・R3・SW1・R2 と 74HC14 の入力）の SPICE（要件 R16・D11）。

    py -3.14 sim/reset.py [C1 の公称値 F、既定 1e-6]

74HC14 は入力の保護ダイオード（VCC 側・GND 側）と漏れ電流だけを回路に入れ、出力は判定で決める。
しきい値は SN74HC14（SCLS085L、5.5 Electrical Characteristics、−40〜85 ℃）の VCC 2・4.5・6 V の値を、
その間で線形に補間する（2 V 未満は資料に値が無いので判定しない）。
判定:
  解除しない: VCC < 4.75 V の間は、入力が VT+ の下限を超えない（超えると POR_n が H になり得る）
  リセットする: VCC ≥ 2 V のどこかで、入力が VT− の下限を下回る（POR_n が L に確定する）
  解除する: 最後に、入力が VT+ の上限を超える
  入力電流: 保護ダイオードに流れる電流が ±20 mA（SN74HC14 の 5.1 Absolute Maximum Ratings、IIK）以内
"""
from __future__ import annotations

import itertools
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ngspice import run  # noqa: E402

VTP = {"min": [(2, .7), (4.5, 1.55), (6, 2.1)], "max": [(2, 1.5), (4.5, 3.13), (6, 4.2)]}
VTN = {"min": [(2, .3), (4.5, .9), (6, 1.2)], "max": [(2, 1.0), (4.5, 2.45), (6, 3.2)]}
C1 = float(sys.argv[1]) if len(sys.argv) > 1 else 1e-6
CORNERS = {  # 部品の値の端
    "r1": (95e3, 105e3),      # 100 kΩ ±5 %
    "c1": (0.8 * C1, 1.2 * C1),  # ±20 %（積層セラミックの直流バイアスの目減りを含める）
    "leak": (-1e-6, 1e-6),    # 74HC14 の入力の漏れ電流（SCLS085L 5.5、6 V、−40〜85 ℃）
    "vcc": (4.75, 5.25),      # 定常の VCC
}
NET = """* common card reset
VS vcc 0 PWL({pwl})
R1 vcc rc {r1}
C1 rc 0 {c1}
D1 rc vcc D1N4148
SW1 rc swr ctl 0 SWM
VC ctl 0 PWL({sw})
R2 swr 0 100
R3 rc rcin 10k
DCP rcin vcc DCL
DCN 0 rcin DCL
IL rcin 0 {leak}
.model D1N4148 D(IS=2.52n N=1.752 RS=0.568)
.model DCL D(IS=1e-14 N=1)
.model SWM SW(VT=0.5 VH=0.1 RON=0.1 ROFF=1e9)
.tran {step} {stop} 0 {step}
"""


def lerp(tab, v):
    for (a, x), (b, y) in zip(tab, tab[1:]):
        if v <= b:
            return x + (y - x) * (v - a) / (b - a)
    return tab[-1][1]


def simulate(pwl, stop, c, sw="0 0"):
    return run(NET.format(pwl=pwl, sw=sw, stop=stop, step=stop / 20000, **c), ["v(vcc)", "v(rcin)", "i(VS)"])


def judge(w, start=0.0):
    """start 以降について判定。戻り値は (解除しない側の余裕 V, リセット側の余裕 V, 解除する, 入力電流の最大 A)。
    余裕は正なら合格: VT+ の下限 − 入力 の最小（VCC 2〜4.75 V の間）と、VT− の下限 − 入力 の最大（VCC 2 V 以上）。"""
    rows = [(t, v, x) for t, v, x in zip(w["time"], w["v(vcc)"], w["v(rcin)"]) if t >= start]
    hold = min((lerp(VTP["min"], v) - x for t, v, x in rows if 2 <= v < 4.75), default=9.9)
    reset = max((lerp(VTN["min"], v) - x for t, v, x in rows if v >= 2), default=-9.9)
    t_end, v_end, x_end = rows[-1]
    clamp = max(abs(x - v) / 10e3 if x > v else (-x / 10e3 if x < 0 else 0) for t, v, x in rows)
    return hold, reset, x_end > lerp(VTP["max"], v_end), clamp


def corners():
    keys = list(CORNERS)
    for vals in itertools.product(*(CORNERS[k] for k in keys)):
        yield dict(zip(keys, vals))


def case(name, pwl, stop, start=0.0, sw="0 0"):
    worst = {"hold": 9.9, "reset": 9.9, "release": True, "clamp": 0.0}
    for c in corners():
        hold, reset, release, clamp = judge(simulate(pwl.format(**c), stop, c, sw), start)
        worst["hold"] = min(worst["hold"], hold)
        worst["reset"] = min(worst["reset"], reset)
        worst["release"] &= release
        worst["clamp"] = max(worst["clamp"], clamp)
    ok = worst["hold"] > 0 and worst["reset"] > 0 and worst["release"] and worst["clamp"] < 20e-3
    print(f"{'PASS' if ok else 'FAIL'} {name}: 解除しない余裕 {worst['hold'] * 1e3:+.0f} mV、リセットの余裕 {worst['reset'] * 1e3:+.0f} mV、"
          f"最後に解除 {worst['release']}、保護ダイオードの電流 最大 {worst['clamp'] * 1e3:.2f} mA")
    return ok


def main():
    ok = True
    # 電源投入: 0 V から定常の VCC まで、立ち上がりの時間を変える（D11 は 50 ms 以内を保証）
    for ramp in (1e-6, 1e-3, 10e-3, 50e-3):
        ok &= case(f"投入 立ち上がり {ramp * 1e3:g} ms", f"0 0 {ramp} {{vcc}} 2 {{vcc}}", 2)
    # 電源断: 定常から 1 ms で低い電圧へ落とし、留めてから 50 ms で戻す（D11 は 0.5 V 以下に 1 ms 以上）
    for low, dwell in itertools.product((0.0, 0.1, 0.2, 0.3, 0.5), (1e-3, 10e-3, 100e-3)):
        t1, t2 = 1.0, 1.001
        t3 = t2 + dwell
        ok &= case(f"電源断 {low} V に {dwell * 1e3:g} ms", f"0 0 1u {{vcc}} {t1} {{vcc}} {t2} {low} {t3} {low} {t3 + 0.05} {{vcc}} {t3 + 2} {{vcc}}",
                   t3 + 2, start=t2)
    # 手動リセット: 定常で SW1 を 1 ms・10 ms・100 ms 押す（チャタリングは 1 ms の間に 5 回の開閉）
    for press in (1e-3, 10e-3, 100e-3):
        sw = f"0 0 1 0 1.0000001 1 {1 + press} 1 {1 + press + 1e-7} 0"
        ok &= case(f"手動リセット {press * 1e3:g} ms", "0 0 1u {vcc} 4 {vcc}", 3, start=0.9, sw=sw)
    bounce = " ".join(f"{1 + k * 1e-4:.7f} {k % 2} {1 + k * 1e-4 + 1e-7:.7f} {(k + 1) % 2}" for k in range(10))
    ok &= case("手動リセット チャタリングのみ（1 ms）", "0 0 1u {vcc} 4 {vcc}", 3, start=0.9, sw=f"0 0 {bounce} 1.002 0")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
