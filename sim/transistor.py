"""R18: Nexperia/NXP HCMOS v1.2 の代表モデルを KiCad 同梱 ngspice で照合する。"""
from __future__ import annotations

import argparse
import hashlib
from pathlib import Path
from zipfile import ZipFile

from ngspice import log, run

FILES = ("hc_tnomi.cir", "dip.s")


def sample(wave, node, instant):
    """ngspice の可変刻み波形を指定時刻で線形補間する。"""
    ts, ys = wave["time"], wave[f"v({node})"]
    if not ts[0] <= instant <= ts[-1]:
        raise ValueError(f"{node}: simulation stopped before {instant:.3g} s")
    t = next(i for i, end in enumerate(ts[1:]) if end >= instant)
    return ys[t] + (ys[t + 1] - ys[t]) * (instant - ts[t]) / (ts[t + 1] - ts[t])


def measure(wave, node, direction, start, end):
    ts, ys = wave["time"], wave[f"v({node})"]
    for i, (a, b) in enumerate(zip(ys, ys[1:])):
        if start <= ts[i + 1] <= end and direction * (a - 2.5) < 0 <= direction * (b - 2.5):
            return ts[i] + (ts[i + 1] - ts[i]) * (2.5 - a) / (b - a)
    raise ValueError(f"{node}: threshold crossing not found")


def check(wave, node, instant, high):
    voltage = sample(wave, node, instant)
    if not (voltage >= 3.5 if high else voltage <= 1.5):
        raise ValueError(f"{node} at {instant:.3g} s: {voltage:.3f} V, expected {'H' if high else 'L'}")
    return voltage


def schmitt(run_case):
    wave = run_case("""VDRV src 0 PWL(0 0 10u 0 110u 5 130u 5 230u 0 250u 0)
RIN src rc 10k
X1 rc por vcc 0 HC14pck
COUT por 0 20p
.tran 20n 250u""", ["rc", "por"])
    for t, high in [(5e-6, False), (120e-6, True), (245e-6, False)]:
        check(wave, "por", t, not high)
    up = measure(wave, "por", -1, 10e-6, 110e-6)
    down = measure(wave, "por", 1, 130e-6, 230e-6)
    vt_up, vt_down = sample(wave, "rc", up), sample(wave, "rc", down)
    if vt_up <= vt_down:
        raise ValueError("Schmitt hysteresis missing")
    print(f"HC14 reset input: 3/3 levels, VT+={vt_up:.3f} V, VT-={vt_down:.3f} V")


def led(run_case):
    # パッケージモデルの単一選択経路。第2入力は L 固定とし、A で LED を切り替える。
    # LED は一定 VF と直列ダイオードで近似し、sense で抵抗電流を読む。
    for vf, limit in [(1.8, 1000), (2.8, 680)]:
        wave = run_case(f"""VA a 0 PWL(0 0 50n 0 56n 5 150n 5 156n 0 250n 0 256n 5)
X1 a 0 out vcc 0 HC138pck
COUT out 0 20p
VF vcc drop {vf}
RL drop sense {limit}
DL sense out LED_CLAMP
.model LED_CLAMP D (IS=1e-9 N=0.1)
.tran 0.2n 350n""", ["out", "sense"])
        for t, high in [(30e-9, True), (100e-9, False), (220e-9, True), (330e-9, False)]:
            check(wave, "out", t, high)
        vol = sample(wave, "out", 100e-9)
        current = (5 - vf - sample(wave, "sense", 100e-9)) * 1000 / limit
        if not 0 < current <= 4:
            raise ValueError(f"LED current is {current:.3f} mA")
        print(f"HC138 LED: VF={vf:.1f} V R={limit} ohm, 4/4 levels, VOL={vol:.3f} V, I={current:.3f} mA")


def digit(run_case):
    # CE=0 のときだけ、第3ゲートは K_n の反転になる。モデルは1入力の経路を提供する。
    wave = run_case("""VK k 0 PWL(0 0 50n 0 56n 5 170n 5 176n 0)
X2 k kn vcc 0 HC02pck
CKN kn 0 20p
X3 kn lcing vcc 0 HC02pck
CLCING lcing 0 20p
.tran 0.2n 270n""", ["k", "kn", "lcing"])
    for t, high in [(25e-9, False), (130e-9, True), (250e-9, False)]:
        check(wave, "kn", t, not high)
        check(wave, "lcing", t, high)
    for start, end, direction, edge in [(50e-9, 150e-9, 1, "rise"), (170e-9, 260e-9, -1, "fall")]:
        elapsed = measure(wave, "lcing", direction, start, end) - measure(wave, "k", direction, start, end)
        print(f"digit U9 K -> K_n -> LCING (CE=0): {edge} {elapsed * 1e9:.2f} ns")
    print("digit U9: 6/6 levels")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Nexperia hc.zip / NXP HCMOS v1.2")
    args = parser.parse_args()
    with ZipFile(args.archive) as archive:
        members = {Path(name).name.lower(): name for name in archive.namelist()}
        data = {name: archive.read(members[name]) for name in FILES}
    library = "\n".join(data[name].decode("ascii").strip() for name in FILES)

    def run_case(netlist, nodes):
        options = ".options method=gear reltol=0.005 vntol=10u abstol=100p gmin=100p"
        wave = run(f"BiQuinary R18\nVCC vcc 0 5\n.temp 25\n{options}\n{netlist}\n{library}",
                   [f"v({node})" for node in nodes])
        errors = [line for line in log() if "aborted" in line or line.startswith("stderr Error")]
        if errors:
            raise RuntimeError("\n".join(log()[-4:]))
        return wave
    print(f"archive SHA256: {hashlib.sha256(args.archive.read_bytes()).hexdigest()}")
    for name, body in data.items():
        print(f"{name} SHA256: {hashlib.sha256(body).hexdigest()}")
    failures = []
    for case in (schmitt, led, digit):
        try:
            case(run_case)
        except (RuntimeError, ValueError) as exc:
            failures.append(case.__name__)
            print(f"{case.__name__}: {exc}")
    for line in log():
        if "warning" in line.lower() or "error" in line.lower():
            print(line)
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(main())
