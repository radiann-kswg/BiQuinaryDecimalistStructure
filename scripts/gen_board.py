#!/usr/bin/env python3
"""基板の定義（hw/boards/<board>/card.json）から配線表と KiCad 回路図を生成する。

    python scripts/gen_board.py <board> [--svg] [--erc] [--out <フォルダ>]

scripts/gen_card.py の生成をそのまま使い、基板に要るものだけを足す:
  - 部品の種類 J（ピンヘッダ・DIP スイッチ。ピン名は番号）、F（ヒューズ）、USBC（USB Type-C の電源だけ）
  - card.json の footprint を回路図の Footprint 欄へ入れる
  - --out で、生成物を別のフォルダ（KiCad の作業フォルダなど）へ出す。card.json はそこへ写す
"""
from __future__ import annotations

import argparse
import re
import shutil
import sys
from pathlib import Path

import gen_card as g

g.PASSIVES.update({"F": ("1", "2"), "USBC": ("VBUS", "CC1", "CC2", "GND", "SHIELD")})
g.REF_PREFIX.update({"J": "J", "USBC": "J"})
g.PASSIVES_PER_ROW = 10
_passive_spec = g.passive_spec


def passive_spec(kind: str, n_pins: int = 2) -> dict:
    if kind == "J":
        return {"package_pins": n_pins, "pins": {str(i): {"name": str(i), "dir": "passive"} for i in range(1, n_pins + 1)}}
    if kind == "USBC":
        names = g.PASSIVES[kind]
        return {"package_pins": len(names), "pins": {str(i): {"name": n, "dir": "passive"} for i, n in enumerate(names, 1)}}
    return _passive_spec(kind, n_pins)


g.passive_spec = passive_spec


def set_footprints(sch: Path, data: dict) -> int:
    text, n = sch.read_text(encoding="utf-8"), 0
    for c in data["components"]:
        if not c.get("footprint"):
            continue
        pat = re.compile(r'(\(property "Reference" ' + re.escape(g._q(c["ref"])) + r'[^\n]*\n[^\n]*\n\s*\(property "Footprint" )""')
        text, k = pat.subn(lambda m: m.group(1) + g._q(c["footprint"]), text, count=1)
        if k != 1:
            raise g.CardError(f"{c['ref']}: Footprint 欄が見つからない")
        n += 1
    # 部品が多く規格の用紙に収まらないので、部品の位置から用紙の大きさを決める
    at = [(float(x), float(y)) for x, y in re.findall(r'\(symbol \(lib_id "[^"]+"\) \(at ([\d.]+) ([\d.]+)', text)]
    w, h = max(x for x, _ in at) + 80, max(y for _, y in at) + 60 + 4 * len(data.get("nets", {}))
    text = re.sub(r'\(paper "[^"]+"\)', f'(paper "User" {w:g} {h:g})', text, count=1)
    sch.write_text(text, encoding="utf-8", newline="\n")
    return n


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("board")
    ap.add_argument("--svg", action="store_true")
    ap.add_argument("--erc", action="store_true")
    ap.add_argument("--out", help="生成物を出すフォルダ（この中に <board>/ を作る）。既定は hw/boards/")
    args = ap.parse_args()
    src = g.ROOT / "hw" / "boards"
    g.CARDS = src
    if args.out:
        out = Path(args.out).resolve()
        (out / args.board).mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src / args.board / "card.json", out / args.board / "card.json")
        g.CARDS = out
        g.rel = lambda p: p.as_posix()
    cli = g.find_cli() if (args.svg or args.erc) else None
    if (args.svg or args.erc) and not cli:
        print("kicad-cli が見つからない（KICAD_CLI を設定する）", file=sys.stderr)
        return 2
    try:
        data = g.load_card(args.board)
        comps, nets, warnings = g.check_card(data)
        g.write_wiring(args.board, data, comps, nets, warnings)
        sch = g.write_schematic(args.board, data, comps)
        n_fp = set_footprints(sch, data)
    except g.CardError as e:
        print(f"[skip] {args.board}: {e}")
        return 1
    n_ic = sum("kind" not in c["def"] for c in comps)
    print(f"[ok]   {args.board}: IC {n_ic} 個 / ほかの部品 {len(comps) - n_ic} 個 / ネット {len(nets)} 本 / "
          f"警告 {len(warnings)} 件 / Footprint {n_fp} 個")
    for w in warnings:
        print(f"    警告: {w}")
    bad = 0
    if args.svg:
        g.export_svg(cli, sch)
    if args.erc:
        n, m = g.run_erc(cli, sch), g.check_netlist(cli, sch, data)
        print(f"    ERC 違反 {n} 件、ネットリストと card.json の食い違い {m} 件")
        bad = n or m
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
