"""表示段 show の代表経路（check なし）を NXP HCMOS v1.2 の代表モデルで確かめる。R18 と同じ扱いで、保証値には使わない。

    python sim/show.py .private/models/hc.zip

経路: 符号の 1 線 -> U3 74HC02 x3（NX2、AINV、LOK）-> U2 74HC139（SH_n、10 kΩ プルアップ）-> U4 74HC541 の OE -> LED。
アーカイブに HC139 と HC541 は無い。U2 は HC138 の選択経路、U4 は HC244 の 3 ステート経路で代用する。
モデルは 1 入力の経路だけなので、復号の真理値表、74HC541 の OE 2 本の合成、check 付きの経路（HC148・HC688 も無い）は対象外。
"""
from __future__ import annotations

import sys
from pathlib import Path
from zipfile import ZipFile

from ngspice import log, run
from transistor import FILES, check, measure, sample

BUDGET_NS = 151  # node model/timing.mjs 2 の「check なし」の灯（保証値の積算）
T_OFF, T_ON = 50e-9, 1000e-9  # 入力 a の立上り（消灯へ）、立下り（点灯へ）
POINTS = [(40e-9, True), (900e-9, False), (1900e-9, True)]  # (時刻, 点灯しているか)


def case(library, vf, limit):
    wave = run(f"""show representative path
VCC vcc 0 5
.temp 25
.options method=gear reltol=0.005 vntol=10u abstol=100p gmin=100p
VA a 0 PWL(0 0 50n 0 56n 5 1000n 5 1006n 0)
X1 a nx2 vcc 0 HC02pck
C1 nx2 0 20p
X2 nx2 ainv vcc 0 HC02pck
C2 ainv 0 40p
X3 ainv lok vcc 0 HC02pck
C3 lok 0 20p
X4 lok 0 sh vcc 0 HC138pck
C4 sh 0 30p
R4 vcc sh 10k
X5 0 sh lamp vcc 0 HC244pck
C5 lamp 0 40p
VF vcc drop {vf}
RL drop sense {limit}
DL sense lamp LED_CLAMP
.model LED_CLAMP D (IS=1e-9 N=0.1)
.tran 0.2n 2000n
""" + library, [f"v({n})" for n in ("a", "nx2", "ainv", "lok", "sh", "lamp", "sense")])
    errors = [line for line in log() if "aborted" in line or line.startswith("stderr Error")]
    if errors:
        raise RuntimeError("\n".join(errors))

    def ma(t):
        return (5 - vf - sample(wave, "sense", t)) * 1000 / limit

    for t, lit in POINTS:
        for node, high in [("nx2", lit), ("ainv", not lit), ("lok", lit), ("sh", not lit)]:
            check(wave, node, t, high)
        if not (0 < ma(t) <= 4 if lit else abs(ma(t)) < 0.02):
            raise ValueError(f"lamp at {t:g} s: {ma(t):.3f} mA")
    on = ma(POINTS[2][0])
    # 灯の切り替わりは枝の電流が定常値の半分を横切る時刻で測る（消灯側は Hi-Z で、線の電圧は LED と容量でゆっくり戻る）
    ts = wave["time"]
    cur = [(5 - vf - v) * 1000 / limit for v in wave["v(sense)"]]

    def half(start, rising):
        for i in range(len(ts) - 1):
            if ts[i + 1] >= start and (cur[i] < on / 2) == rising and (cur[i + 1] >= on / 2) == rising:
                return ts[i] + (ts[i + 1] - ts[i]) * (on / 2 - cur[i]) / (cur[i + 1] - cur[i])
        raise ValueError("lamp current did not switch")

    sh_off = measure(wave, "sh", 1, T_OFF, T_ON) - measure(wave, "a", 1, 0, T_ON)
    sh_on = measure(wave, "sh", -1, T_ON, ts[-1]) - measure(wave, "a", -1, T_ON, ts[-1])
    off = half(T_OFF, False) - measure(wave, "a", 1, 0, T_ON)
    lit = half(T_ON, True) - measure(wave, "a", -1, T_ON, ts[-1])
    worst = max(sh_off, sh_on, off, lit) * 1e9
    if worst >= BUDGET_NS:
        raise ValueError(f"slower than the datasheet budget: {worst:.1f} ns")
    print(f"show VF={vf:.1f} V R={limit} ohm: 12/12 levels, VOL={sample(wave, 'lamp', POINTS[2][0]):.3f} V, "
          f"I(on)={on:.3f} mA, I(off)={ma(POINTS[1][0]) * 1000:+.2f} uA")
    print(f"  a -> SH_n: off {sh_off * 1e9:.2f} ns, on {sh_on * 1e9:.2f} ns; "
          f"a -> lamp current 50%: off {off * 1e9:.2f} ns, on {lit * 1e9:.2f} ns (budget {BUDGET_NS} ns)")


def main(archive):
    with ZipFile(archive) as z:
        names = {Path(n).name.lower(): n for n in z.namelist()}
        library = "\n".join(z.read(names[f]).decode("ascii").strip() for f in FILES)
    for vf, limit in [(1.8, 1000), (2.8, 680)]:
        case(library, vf, limit)
    print("PASS: show representative path (HC138 for HC139, HC244 for HC541), 2 LED conditions")


if __name__ == "__main__":
    main(sys.argv[1])
