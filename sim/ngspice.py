"""ngspice を共有ライブラリ（KiCad 同梱の ngspice.dll）から呼ぶ薄い包み。

    from ngspice import run
    cols = run(netlist_text, ["v(vcc)", "v(rc)"])   # {"time": [...], "v(vcc)": [...], "v(rc)": [...]}

netlist には解析の行（.tran など）まで書く。.control は書かない（ここで足す）。
ngspice の source は空白を含むパスを読めないので、一時フォルダ（空白なし）に書いてから渡す。
XSPICE のデジタル素子（d_and など）を使うときは codemodels=("digital", "analog") を渡す。
code model のファイルは DLL と同じ KiCad の lib/ngspice/ から、空白の無い一時フォルダへ写して読み込む。
環境変数 NGSPICE_DLL で DLL の場所を変えられる。Python 標準ライブラリのみで動く。
"""
from __future__ import annotations

import ctypes
import os
import shutil
import tempfile
from pathlib import Path

DLL = Path(os.environ.get("NGSPICE_DLL", r"C:\Program Files\KiCad\10.0\bin\ngspice.dll"))
_lib = None
_log: list[str] = []
_keep = []  # コールバックを GC から守る
_loaded: set[str] = set()


def _init():
    global _lib
    if _lib:
        return _lib
    os.add_dll_directory(str(DLL.parent))
    _lib = ctypes.CDLL(str(DLL))
    send = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_void_p)(
        lambda s, i, p: _log.append(s.decode("utf-8", "replace")) or 0)
    stat = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_void_p)(lambda s, i, p: 0)
    done = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_int, ctypes.c_bool, ctypes.c_bool, ctypes.c_int, ctypes.c_void_p)(
        lambda *a: 0)
    _keep.extend([send, stat, done])
    _lib.ngSpice_Init(send, stat, done, None, None, None, None)
    return _lib


def run(netlist: str, signals: list[str], extra: tuple[str, ...] = (),
        codemodels: tuple[str, ...] = ()) -> dict[str, list[float]]:
    """netlist を実行し、signals の波形を返す。extra は run の前に実行する ngspice の命令。"""
    lib = _init()
    tmp = Path(tempfile.mkdtemp(prefix="ngsp"))
    if " " in str(tmp):
        raise RuntimeError(f"一時フォルダのパスに空白がある: {tmp}")
    for cm in codemodels:  # 回路を読む前に読み込む必要がある。1 つのプロセスで 1 回だけ
        if cm not in _loaded:
            src = DLL.parent.parent / "lib" / "ngspice" / f"{cm}.cm"
            shutil.copy(src, tmp / src.name)
            lib.ngSpice_Command(f"codemodel {(tmp / src.name).as_posix()}".encode())
            _loaded.add(cm)
    out = tmp / "out.txt"
    ctl = "\n".join([".control", "set wr_singlescale", "set wr_vecnames", *extra, "run",
                     f"wrdata {out.as_posix()} {' '.join(signals)}", ".endc", ".end", ""])
    (tmp / "in.cir").write_text(netlist.rstrip() + "\n" + ctl, encoding="ascii")
    del _log[:]
    lib.ngSpice_Command(f"source {(tmp / 'in.cir').as_posix()}".encode())
    if not out.is_file():
        raise RuntimeError("ngspice が結果を書かなかった:\n" + "\n".join(_log[-30:]))
    rows = [line.split() for line in out.read_text().splitlines() if line.strip()]
    lib.ngSpice_Command(b"destroy all")
    lib.ngSpice_Command(b"remcirc")
    names = ["time", *signals]
    if len(rows[0]) != len(names):
        raise RuntimeError(f"列の数が合わない: {rows[0]}")
    return {n: [float(r[i]) for r in rows[1:]] for i, n in enumerate(names)}


def log() -> list[str]:
    return list(_log)
