"""common カードのリセット回路（R1・C1・D1・R3・SW1・R2 と 74HC14 の入力）の SPICE（要件 R16・D11）。

    py -3.14 sim/reset.py [C1 の公称値 F、既定 10e-6]

D11 の保証の範囲（0→4.75 V の単調な立ち上がり 50 ms 以内、0.1 V 以下に 1 ms 以上の電源断から
50 ms 以内の直線ランプで復帰、4.5 V 以上に留まる瞬断での継続、10 ms 以上の手動リセット）
を扱う事例がすべて合格なら終了コード 0。
保証の外の事例（浅い電源断、短い押下、チャタリングだけ）も「保証外」として結果を書くが、終了コードには入れない。

74HC14 は入力の保護ダイオード（VCC 側・GND 側）と漏れ電流だけを回路に入れ、出力は判定で決める。
しきい値は SN74HC14（SCLS085L、5.5 Electrical Characteristics、−40〜85 ℃）の VCC 2・4.5・6 V の値を、
その間で線形に補間する（2 V 未満は資料に値が無いので判定しない）。
判定:
  解除しない: VCC < 4.75 V の間は、入力が VT+ の下限を超えない（超えると POR_n が H になり得る）
  リセットする: VCC ≥ 2 V のどこかで、入力が VT− の下限を下回る（POR_n が L に確定する）
  解除する: 最後に、入力が VT+ の上限を超える
  入力電流: 保護ダイオードに流れる電流が ±20 mA（SN74HC14 の 5.1 Absolute Maximum Ratings、IIK）以内。
            ダイオードに直列の 0 V 電源 VCP・VCN の電流をそのまま読む
  パルス幅: VCC が 4.5 V 以上で、入力が VT− の下限を下回ってから VT+ の下限を超えるまでの
             サンプル区間から 74HC14 2 段の最大伝搬遅延を引き、74HC175 の ~CLR の幅の下限を見積もる。
             74HC173 の CLR の幅は同期回路を含む R17 の波形で確認する。
"""
from __future__ import annotations

import itertools
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ngspice import run  # noqa: E402

VTP = {"min": [(2, .7), (4.5, 1.55), (6, 2.1)], "max": [(2, 1.5), (4.5, 3.13), (6, 4.2)]}
VTN = {"min": [(2, .3), (4.5, .9), (6, 1.2)], "max": [(2, 1.0), (4.5, 2.45), (6, 3.2)]}
HC14_ASSERT_MAX = 2 * 31e-9  # SN74HC14 SCLS085L §5.7、4.5 V、−40〜85 ℃、CL 50 pF
HC175_CLEAR_MIN = 19e-9     # TC74HC175AP/AF p.5、4.5 V、−40〜85 ℃
C1 = float(sys.argv[1]) if len(sys.argv) > 1 else 10e-6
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
DCP rcin ncp DCL
VCP ncp vcc 0
DCN ncn rcin DCL
VCN 0 ncn 0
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
    """過渡解析を PWL の初期電圧での DC 動作点から始める。"""
    netlist = NET.format(pwl=pwl, sw=sw, stop=stop, step=stop / 20000, **c)
    return run(netlist, ["v(vcc)", "v(rcin)", "i(VCP)", "i(VCN)"])


def clear_width(rows):
    """74HC175 ~CLR が L に保たれる時間の下限をモデルから見積もる。"""
    widths = []
    low_at = last_low = None
    for t, v, x in rows:
        if v < 4.5 or x >= lerp(VTP["min"], v):
            if low_at is not None:
                widths.append(last_low - low_at)
                low_at = None
            continue
        if low_at is None and x < lerp(VTN["min"], v):
            low_at = t
        if low_at is not None:
            last_low = t
    if low_at is not None:
        widths.append(last_low - low_at)
    return max(0.0, min(widths, default=0.0) - HC14_ASSERT_MAX)


def judge(w, start=0.0):
    """解除・リセットのしきい値余裕、クランプ電流、パルス幅、誤リセットの余裕を求める。"""
    rows = [(t, v, x) for t, v, x in zip(w["time"], w["v(vcc)"], w["v(rcin)"]) if t >= start]
    hold = min((lerp(VTP["min"], v) - x for t, v, x in rows if 2 <= v < 4.75), default=float("inf"))
    reset = max((lerp(VTN["min"], v) - x for t, v, x in rows if v >= 2), default=-float("inf"))
    _, v_end, x_end = rows[-1]
    clamp = max(max(abs(a), abs(b)) for a, b in zip(w["i(VCP)"], w["i(VCN)"]))
    keep = min((x - lerp(VTN["max"], v) for t, v, x in rows if v >= 2), default=-float("inf"))
    return hold, reset, x_end > lerp(VTP["max"], v_end), clamp, clear_width(rows), keep


def corners():
    keys = list(CORNERS)
    for vals in itertools.product(*(CORNERS[k] for k in keys)):
        yield dict(zip(keys, vals))


def case(name, pwl, stop, start=0.0, sw="0 0", expect_reset=True, guaranteed=True):
    worst = dict.fromkeys(("hold", "reset", "width", "keep"), float("inf"))
    worst.update(release=True, clamp=0.0)
    for c in corners():
        hold, reset, release, clamp, width, keep = judge(simulate(pwl.format(**c), stop, c, sw), start)
        worst["hold"] = min(worst["hold"], hold)
        worst["reset"] = min(worst["reset"], reset)
        worst["release"] &= release
        worst["clamp"] = max(worst["clamp"], clamp)
        worst["width"] = min(worst["width"], width)
        worst["keep"] = min(worst["keep"], keep)
    if not expect_reset:  # 継続する瞬断: VT− の上限を一度も下回らない
        ok = worst["keep"] > 0 and worst["clamp"] < 20e-3
        print(f"{'PASS' if ok else 'FAIL'}{'' if guaranteed else '（保証外）'} {name}: リセットがかからない余裕 {worst['keep'] * 1e3:+.0f} mV、"
              f"保護ダイオードの電流 最大 {worst['clamp'] * 1e3:.3f} mA")
        return ok
    ok = (worst["hold"] > 0 and worst["reset"] > 0 and worst["release"]
          and worst["clamp"] < 20e-3 and worst["width"] >= HC175_CLEAR_MIN)
    hold = "対象なし" if worst["hold"] == float("inf") else f"{worst['hold'] * 1e3:+.0f} mV"
    print(f"{'PASS' if ok else 'FAIL'}{'' if guaranteed else '（保証外）'} {name}: 解除しない余裕 {hold}、リセットの余裕 {worst['reset'] * 1e3:+.0f} mV、"
          f"最後に解除 {worst['release']}、保護ダイオードの電流 最大 {worst['clamp'] * 1e3:.3f} mA、"
          f"74HC175 ~CLR の L の幅の下限 {worst['width'] * 1e3:.2f} ms")
    return ok


def main():
    guaranteed_results, reference_results = [], []

    def check(*args, guaranteed=True, **kwargs):
        result = case(*args, guaranteed=guaranteed, **kwargs)
        (guaranteed_results if guaranteed else reference_results).append(result)

    # 電源投入: 0 V から定常の VCC まで、立ち上がりの時間を変える
    for ramp in (1e-6, 1e-3, 10e-3, 50e-3):
        check(f"投入 4.75 V まで {ramp * 1e3:g} ms",
              f"0 0 {ramp} 4.75 {ramp + 1e-6} {{vcc}} 4 {{vcc}}", 4)
    # Codex の反例: 単調に増えるが 4.74 V に 50 ms 留まってから 4.75 V を超える
    check("投入 途中で 4.74 V に留まる 50 ms の立ち上がり", "0 0 10u 4.74 49.999m 4.74 50m 4.75 50.01m {vcc} 4 {vcc}", 4)
    # ここから下は定常（C1 が充電しきった状態）から始め、T で事象を起こす。解除まで REL 秒みる
    T, REL = 0.01, 4.0
    # 4.5 V 以上に留まる瞬断は継続（リセットがかからない）
    for dwell in (1e-3, 10e-3, 100e-3):
        check(f"瞬断 4.5 V に {dwell * 1e3:g} ms（継続）",
              f"0 {{vcc}} {T} {{vcc}} {T + 1e-3} 4.5 {T + 1e-3 + dwell} 4.5 {T + 2e-3 + dwell} {{vcc}} {T + 1} {{vcc}}",
              T + 1, expect_reset=False)
    # 電源断: 1 ms で低い電圧へ落とし、留めてから戻す（戻りは 50 ms の直線と、1 µs の 2 通り）
    for low, dwell, back in itertools.product((0.0, 0.1, 0.2, 0.3, 0.5), (1e-3, 10e-3, 100e-3), (50e-3, 1e-6)):
        t2 = T + 1e-3
        t3 = t2 + dwell
        check(f"電源断 {low} V に {dwell * 1e3:g} ms、4.75 V まで {back * 1e3:g} ms で直線復帰",
              f"0 {{vcc}} {T} {{vcc}} {t2} {low} {t3} {low} {t3 + back} 4.75 {t3 + back + 1e-6} {{vcc}} {t3 + REL} {{vcc}}",
              t3 + REL, start=t2, guaranteed=low <= 0.1)
    # 放電を始めるまでの時間が短い波形も確認する。
    fall, dwell = 1e-6, 1e-3
    t2, t3 = T + fall, T + fall + dwell
    for back in (50e-3, 1e-6):
        check(f"電源断 1 µs で 0.1 V に低下、1 ms 保持、4.75 V まで {back * 1e3:g} ms で直線復帰",
              f"0 {{vcc}} {T} {{vcc}} {t2} 0.1 {t3} 0.1 {t3 + back} 4.75 {t3 + back + 1e-6} {{vcc}} {t3 + REL} {{vcc}}",
              t3 + REL, start=t2)
    # 保証範囲を見直す根拠となった、復帰中の停滞を含む反例。
    check("電源断 0.1 V に 1 ms、復帰中に 2.01 V で停滞",
          "0 {vcc} 10m {vcc} 11m 0.1 12m 0.1 12.001m 2.01 61.999m 2.01 62m 4.75 62.01m {vcc} 4.012 {vcc}",
          4.012, start=0.011, guaranteed=False)
    # 手動リセット: SW1 を 1 ms・10 ms・100 ms 押す（チャタリングは 1 ms の間に 5 回の開閉）
    for press in (1e-3, 10e-3, 100e-3):
        sw = f"0 0 {T} 0 {T + 1e-7} 1 {T + press} 1 {T + press + 1e-7} 0"
        check(f"手動リセット {press * 1e3:g} ms", "0 {vcc} 9 {vcc}", T + REL, sw=sw, guaranteed=press >= 10e-3)
    bounce = " ".join(f"{T + k * 1e-4:.7f} {k % 2} {T + k * 1e-4 + 1e-7:.7f} {(k + 1) % 2}" for k in range(10))
    check("手動リセット チャタリングのみ（1 ms）", "0 {vcc} 9 {vcc}", T + REL, sw=f"0 0 {bounce} {T + 2e-3} 0", guaranteed=False)
    print(f"保証対象の試験: {sum(guaranteed_results)}/{len(guaranteed_results)} 件合格")
    print(f"保証外の参考試験: {sum(reference_results)}/{len(reference_results)} 件合格")
    return 0 if all(guaranteed_results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
