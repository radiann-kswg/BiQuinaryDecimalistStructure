#!/usr/bin/env python3
"""公開用の資料（handout）を PDF に組む。

    python scripts/build_handout.py <名前> [--date YYYY-MM-DD] [--out DIR] [--archive] [--chrome PATH] [--keep-html]

docs/handouts/<名前>.json（構成ファイル）を読み、.temp/handouts/<名前>_<日付>.pdf を作る。
--archive では <出力先>/<名前>.pdf を上書きし、前の版は <出力先>/.archive/<名前>_<その版の日付>.pdf へ移す
（設計資料 PDF。AGENTS.md「設計資料」）。
構成ファイルの書き方と、書き下ろしの章で正本を取り込む `<!-- include: ... -->` は docs/handouts/README.md。

要るもの: pandoc、Chrome か Edge（ヘッドレスの PDF 書き出し）。Python は標準ライブラリのみ。
PDF はコミットしない。

7400SeriesProcessor の同名スクリプトを写して独立させたもの（表紙・配色・書体・章番号の灯を X5Y2DP 用に変えた）。
以後は相手側の変更に追従しない。
"""
from __future__ import annotations

import argparse
import datetime
import html
from html.parser import HTMLParser
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
# 資料に載せないもの（Git 管理外の置き場と、Collection の入手メモ）
FORBIDDEN = ('.private/', 'collection/getstarting/', '.temp/')
INCLUDE_RE = re.compile(r'^<!--\s*include:\s*(.*?)\s*-->[ \t]*$', re.M)
MERMAID_RE = re.compile(r'^```mermaid[ \t]*\n.*?^```[ \t]*$', re.M | re.S)
IMAGE_RE = re.compile(r'!\[([^\]]*)\]\(([^)\s]+)\)')
IMAGE_REFERENCE_RE = re.compile(r'!\[([^\]]*)\](?:\[([^\]]*)\])?(?!\()')
REFERENCE_DEF_RE = re.compile(r'^ {0,3}\[([^\]]+)\]:[ \t]*(?:<([^>\n]+)>|(\S+))', re.M)
# README 冒頭のメーカーロゴ（GitHub の明暗切り替え用の <picture>）。紙では表紙に載せるので本文からは外す
MAKER_LOGO_RE = re.compile(
    r'^<a href="https://github\.com/radiann-kswg/LustrousTechnica_Instrument"><picture>.*?</picture></a>[ \t]*\n+',
    re.M,
)
UNINSPECTABLE_HTML_IMAGE_RE = re.compile(
    r'<\s*(?:img|picture|source|iframe|object|embed|svg|video|audio|style|link|input)\b'
    r'|\s(?:style|srcset|background)\s*=',
    re.I,
)


class HandoutError(Exception):
    pass


def maker_logo():
    """表紙の右上に置くラストラステクニカ・インストゥルメントのロゴ（docs/brand/ の写し、文字色で塗る）。"""
    src = ROOT / 'docs' / 'brand' / 'LustrousTechnica-Instrument.svg'
    if not src.exists():
        return ''
    svg = src.read_text(encoding='utf-8')
    svg = re.sub(r'<\?xml[^>]*>', '', svg)
    svg = re.sub(r'\s(width|height)="[^"]*"', '', svg, count=2).replace('fill="#000"', 'fill="currentColor"')
    return f'<div class="cover-maker">{svg}<span>LustrousTechnica Instrument</span></div>'


def repo_path(rel: str) -> Path:
    """リポジトリ内の相対パスを解決し、公開してよい場所かを確かめる。"""
    p = (ROOT / rel).resolve()
    try:
        r = p.relative_to(ROOT).as_posix()
    except ValueError:
        raise HandoutError(f'リポジトリの外のパス: {rel}')
    if any(r.startswith(f) for f in FORBIDDEN):
        raise HandoutError(f'公開資料に載せないパス: {rel}')
    if not p.is_file():
        raise HandoutError(f'ファイルが無い: {rel}')
    return p


def read_text(p: Path) -> str:
    return p.read_text(encoding='utf-8').replace('\r\n', '\n')


# ---------- include ----------

def heading_level(line: str) -> int:
    m = re.match(r'(#{1,6})\s', line)
    return len(m.group(1)) if m else 0


def section_lines(lines: list[str], heading: str | None) -> list[str]:
    if heading is None:
        return lines
    for i, line in enumerate(lines):
        if heading_level(line) and line.startswith(heading):
            lv = heading_level(line)
            j = i + 1
            while j < len(lines) and not (heading_level(lines[j]) and heading_level(lines[j]) <= lv):
                j += 1
            return lines[i + 1:j]
    raise HandoutError(f'見出しが無い: {heading}')


def tables(lines: list[str]) -> list[list[str]]:
    out, cur = [], []
    for line in lines + ['']:
        if line.startswith('|'):
            cur.append(line)
        elif cur:
            out.append(cur)
            cur = []
    return out


def cells(row: str) -> list[str]:
    return [c.strip() for c in row.strip().strip('|').split('|')]


def expand_include(spec: str, image_uris: set[str]) -> str:
    args = shlex.split(spec)
    if not args:
        raise HandoutError('include にパスが無い')
    path, opts = args[0], {}
    for a in args[1:]:
        k, _, v = a.partition('=')
        opts[k] = v
    unknown = set(opts) - {'section', 'table', 'rows', 'cols', 'lines'}
    if unknown:
        raise HandoutError(f'include の引数が不明: {sorted(unknown)}')
    source_path = repo_path(path)
    source = read_text(source_path)
    body = section_lines(source.split('\n'), opts.get('section'))
    where = f'{path} {opts.get("section", "")}'.strip()
    if 'table' in opts:
        ts = tables(body)
        n = int(opts['table'])
        if not 1 <= n <= len(ts):
            raise HandoutError(f'{where}: 表 {n} が無い（{len(ts)} 個）')
        t = ts[n - 1]
        rows = t[:2]
        if 'rows' in opts:
            want = [w.strip() for w in opts['rows'].split(';')]
            found = {cells(r)[0]: r for r in t[2:]}
            missing = [w for w in want if w not in found]
            if missing:
                raise HandoutError(f'{where}: 表 {n} に行が無い: {missing}')
            rows += [found[w] for w in want]
        else:
            rows += t[2:]
        if 'cols' in opts:
            k = int(opts['cols'])
            rows = ['| ' + ' | '.join(cells(r)[:k]) + ' |' for r in rows]
        selected = '\n'.join(rows)
    elif 'lines' in opts:
        prefixes = [p for p in opts['lines'].split(';') if p]
        picked = []
        for p in prefixes:
            hit = [line for line in body if line.startswith(p)]
            if not hit:
                raise HandoutError(f'{where}: 「{p}」で始まる行が無い')
            picked += hit
        selected = '\n'.join(picked)
    else:
        selected = '\n'.join(body).strip('\n')
    return absolutize_images(selected, source_path.parent, source, image_uris)


def expand_includes(md: str, image_uris: set[str]) -> str:
    return INCLUDE_RE.sub(lambda m: expand_include(m.group(1), image_uris), md)


def replace_mermaid(md: str, figs: list[dict], base: Path, where: str) -> str:
    """Mermaid のコードを、構成ファイルの mermaid に並べた図で上から順に差し替える。"""
    n = len(MERMAID_RE.findall(md))
    if n != len(figs):
        raise HandoutError(f'{where}: Mermaid の図が {n} 個、差し替える図（mermaid）が {len(figs)} 個')
    it = iter(figs)

    def sub(_):
        f = next(it)
        rel = os.path.relpath(repo_path(f['src']), base).replace(os.sep, '/')
        return f'![{f["caption"]}]({rel})'
    return MERMAID_RE.sub(sub, md)


# ---------- Markdown → HTML ----------

def image_uri(src: str, base: Path, image_uris: set[str]) -> str:
    parsed = urlsplit(src)
    if parsed.scheme in ('http', 'https'):
        return src
    if parsed.scheme and parsed.scheme != 'file':
        raise HandoutError(f'画像 URI の形式が未対応: {src}')
    if parsed.scheme == 'file':
        if parsed.netloc:
            raise HandoutError(f'ローカル以外の file URI: {src}')
        p = Path(unquote(parsed.path)).resolve()
    else:
        p = (base / unquote(src)).resolve()
    try:
        rel = p.relative_to(ROOT).as_posix()
    except ValueError:
        raise HandoutError(f'リポジトリの外の画像パス: {src}')
    checked = repo_path(rel)
    uri = checked.as_uri()
    image_uris.add(uri)
    return uri


def absolutize_images(md: str, base: Path, reference_source: str | None = None,
                      image_uris: set[str] | None = None) -> str:
    image_uris = image_uris if image_uris is not None else set()
    md = MAKER_LOGO_RE.sub('', md)
    if UNINSPECTABLE_HTML_IMAGE_RE.search(md):
        raise HandoutError('検査できない HTML の画像埋め込みは使えない')

    definitions = {}
    for match in REFERENCE_DEF_RE.finditer(reference_source if reference_source is not None else md):
        label = ' '.join(match.group(1).split()).casefold()
        definitions[label] = match.group(2) or match.group(3)

    def fix_reference(m):
        alt, label = m.group(1), m.group(2) or m.group(1)
        target = definitions.get(' '.join(label.split()).casefold())
        if target is None:
            return m.group(0)
        return f'![{alt}]({image_uri(target, base, image_uris)})'

    md = IMAGE_REFERENCE_RE.sub(fix_reference, md)

    def fix(m):
        alt, src = m.group(1), m.group(2)
        return f'![{alt}]({image_uri(src, base, image_uris)})'
    return IMAGE_RE.sub(fix, md)


def validate_html_images(body: str, image_uris: set[str]) -> None:
    class ImageValidator(HTMLParser):
        def handle_starttag(self, tag, attrs):
            if tag.lower() == 'img':
                src = dict(attrs).get('src')
                if not src:
                    raise HandoutError('src の無い HTML 画像は使えない')
                parsed = urlsplit(src)
                if parsed.scheme in ('http', 'https'):
                    return
                if parsed.scheme != 'file' or src not in image_uris:
                    raise HandoutError(f'検査されていない画像参照: {src}')

        def handle_startendtag(self, tag, attrs):
            self.handle_starttag(tag, attrs)

    ImageValidator().feed(body)


def pandoc(md: str, prefix: str, lua: Path) -> str:
    r = subprocess.run(['pandoc', '-f', 'gfm', '-t', 'html5', f'--id-prefix={prefix}', '--lua-filter', str(lua), '--wrap=none'],
                       input=md.encode('utf-8'), capture_output=True)
    if r.returncode:
        raise HandoutError('pandoc が失敗: ' + r.stderr.decode('utf-8', 'replace'))
    # Windows の pandoc は標準出力を CRLF で返す。そのまま書き出すと pre の中の改行が 2 つになる
    out = r.stdout.decode('utf-8').replace('\r\n', '\n')
    # README の折りたたみは、紙では開いた状態で載せる
    out = out.replace('<details>', '<details open>')
    # 段落に単独の画像は、代替テキストを図の説明にする
    return re.sub(r'<p><img src="([^"]+)" alt="([^"]*)" ?/?></p>',
                  r'<figure><img src="\1" alt="\2"><figcaption>\2</figcaption></figure>', out)


def figure(src: str, caption: str) -> str:
    p = repo_path(src)
    return f'<figure><img src="{p.as_uri()}" alt="{html.escape(caption)}"><figcaption>{html.escape(caption)}</figcaption></figure>'


# ---------- 回路図 ----------

def crop_svg(src: Path, dst: Path, margin: float = 6.0) -> None:
    """KiCad の SVG（絶対座標の M/L と rect だけ）を、描いてある範囲に詰める。"""
    t = src.read_text(encoding='utf-8')
    xs, ys = [], []
    for d in re.findall(r'\sd="([^"]*)"', t):
        if re.search(r'[A-Za-z]', re.sub(r'[MLZ]', '', d)):
            raise HandoutError(f'{src.name}: M・L・Z 以外のパス命令があり範囲を計算できない')
        nums = [float(v) for v in re.findall(r'-?\d+(?:\.\d+)?', d)]
        xs += nums[0::2]
        ys += nums[1::2]
    for x, y, w, h in re.findall(r'<rect x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)" height="([-\d.]+)"', t):
        xs += [float(x), float(x) + float(w)]
        ys += [float(y), float(y) + float(h)]
    if not xs:
        raise HandoutError(f'{src.name}: 描画が見つからない')
    x0, y0 = min(xs) - margin, min(ys) - margin
    w, h = max(xs) - min(xs) + 2 * margin, max(ys) - min(ys) + 2 * margin
    t, n = re.subn(r'width="[\d.]+mm" height="[\d.]+mm" viewBox="[^"]+"',
                   f'width="{w:.3f}mm" height="{h:.3f}mm" viewBox="{x0:.3f} {y0:.3f} {w:.3f} {h:.3f}"', t, count=1)
    if n != 1:
        raise HandoutError(f'{src.name}: svg の寸法の書式が想定と違う')
    dst.write_text(t, encoding='utf-8')


# ---------- 組版 ----------

CSS = r'''
/* 生成りの紙に墨と朱。図（漆黒の計器盤）と同じ書体を使う。書体はすべて SIL OFL 1.1（FONT_LINK） */
@page { size: A4; margin: 20mm 18mm 20mm 18mm; background: #f4ecd8;
  @top-right { content: "__HEADER__"; font-family: "Zen Old Mincho", "Noto Serif JP", "Noto Serif CJK JP", "BIZ UDPMincho", "Yu Mincho", serif; font-size: 7pt; color: #6f6250; }
  @bottom-center { content: counter(page) " / " counter(pages); font-family: "IBM Plex Mono", "Consolas", "DejaVu Sans Mono", monospace; font-size: 7pt; color: #6f6250; } }
@page :first { @top-right { content: none; } @bottom-center { content: none; } }
@page wide { size: A3 landscape; margin: 10mm 10mm 14mm 10mm; background: #f4ecd8; }
html { font-family: "Zen Old Mincho", "Noto Serif JP", "Noto Serif CJK JP", "BIZ UDPMincho", "Yu Mincho", serif; font-size: 10pt; line-height: 1.8; color: #2a211a; background: #f4ecd8; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; }
h1, h2, .toc-h a { font-family: "Zen Antique", "Noto Serif JP", "Noto Serif CJK JP", "BIZ UDPMincho", "Yu Mincho", serif; font-weight: 400; }
h3, b, strong, th { font-weight: 700; }
code, pre, .eyebrow, .chap-src { font-family: "IBM Plex Mono", "Consolas", "DejaVu Sans Mono", "BIZ UDGothic", "Noto Sans CJK JP", monospace; }
code { font-size: 0.88em; background: #eadfc4; border-radius: 2px; padding: 0 3px; }
pre { background: #eadfc4; border-left: 1.2px solid #a8894e; border-radius: 2px; padding: 10px 12px; font-size: 7.6pt; line-height: 1.55; white-space: pre-wrap; word-break: break-all; }
pre code { background: none; padding: 0; font-size: inherit; }
a { color: inherit; text-decoration: none; }
.cover { page-break-after: always; padding-top: 14mm; }
.cover-top { display: flex; justify-content: space-between; align-items: flex-start; }
.cover-maker { display: flex; flex-direction: column; align-items: center; gap: 1.2mm; color: #6f6250; font-family: "IBM Plex Mono", "Consolas", monospace; font-size: 6.5pt; letter-spacing: 0.06em; }
.cover-maker svg { height: 17mm; width: auto; color: #2b2118; }
.eyebrow { color: #6f6250; font-size: 8.5pt; letter-spacing: 0.04em; }
.eyebrow::before { content: ""; display: inline-block; width: 3mm; height: 3mm; margin-right: 2.5mm; background: #b5382a; border-radius: 0.4mm; vertical-align: -0.4mm; }
.cover-title { font-size: 31pt; margin: 4mm 0 2mm; line-height: 1.25; letter-spacing: 0.04em; }
.cover-sub { color: #6f6250; font-size: 11pt; margin: 0 0 9mm; padding-bottom: 5mm; border-bottom: 2.4px double #a8894e; }
.cover-img { width: 100%; margin-bottom: 8mm; }
table.meta { width: 100%; font-size: 9pt; }
table.meta th { width: 18mm; white-space: nowrap; }
.cover-note { color: #6f6250; font-size: 8.5pt; margin-top: 6mm; }
.toc { page-break-after: always; }
.toc h1 { font-size: 21pt; margin: 0 0 7mm; letter-spacing: 0.3em; }
.toc-ch { margin-bottom: 4.5mm; break-inside: avoid; }
.toc-h { font-size: 11.5pt; border-bottom: 0.5px solid #c7b48a; padding-bottom: 1mm; margin-bottom: 1.5mm; }
.toc-h .num { display: inline-block; min-width: 16mm; font-family: "Zen Old Mincho", "Noto Serif JP", "Yu Mincho", serif; font-size: 9pt; font-weight: 700; color: #b5382a; }
.toc-sub { columns: 2; column-gap: 10mm; margin: 0 0 0 16mm; padding: 0; list-style: none; font-size: 9pt; }
.toc-sub li { break-inside: avoid; }
.chapter { page-break-before: always; }
.chap-head { margin-bottom: 7mm; padding-bottom: 2.5mm; border-bottom: 2.4px double #a8894e; }
.chap-num { display: flex; align-items: center; font-size: 10pt; font-weight: 700; color: #b5382a; }
.chapter h1 { font-size: 22pt; margin: 2mm 0 1.5mm; line-height: 1.3; letter-spacing: 0.03em; }
.chap-src { font-size: 7.5pt; color: #6f6250; }
/* 章番号の灯。五行の位置が X、輪が月（Y = 0）、塗りが日（Y = 1）。色は lamps() が --c で渡す */
.lamps { display: inline-flex; align-items: center; gap: 1.6mm; margin-right: 3mm; }
.lamps i { box-sizing: border-box; border-radius: 50%; }
.lamps .off { width: 1.4mm; height: 1.4mm; margin: 0 1mm; background: #c7b48a; }
.lamps .on { width: 3.4mm; height: 3.4mm; border: 0.7mm solid var(--c); }
.lamps .on.y1 { background: var(--c); }
h2 { font-size: 14pt; margin: 8mm 0 3mm; padding-bottom: 1.2mm; border-bottom: 0.5px solid #a8894e; line-height: 1.4; break-after: avoid; }
h2::before { content: ""; display: inline-block; width: 2mm; height: 2mm; margin-right: 2.2mm; background: #b5382a; vertical-align: 0.6mm; }
h3 { font-size: 10.5pt; margin: 5mm 0 2mm; break-after: avoid; }
summary { list-style: none; font-family: 'Zen Antique', serif; font-size: 10.5pt; margin: 6mm 0 2mm; padding-left: 2.5mm; border-left: 2px solid #b5382a; break-after: avoid; }
summary::-webkit-details-marker { display: none; }
summary b { font-weight: 400; font-size: 12pt; }
p { margin: 0 0 3mm; }
ul, ol { margin: 0 0 3mm; padding-left: 6mm; }
ul.task-list { list-style: none; padding-left: 1mm; }
input[type=checkbox] { margin-right: 4px; }
blockquote { margin: 0 0 4mm; padding: 2.5mm 4mm; background: #eadfc4; border-left: 1.2px solid #b5382a; border-radius: 2px; font-size: 9pt; }
blockquote p { margin: 0 0 1mm; }
table { border-collapse: collapse; width: auto; max-width: 100%; margin: 1mm 0 5mm; font-size: 8.4pt; line-height: 1.6; border-top: 1.2px solid #2a211a; border-bottom: 1.2px solid #2a211a; }
th { text-align: left; border-bottom: 0.8px solid #a8894e; min-width: 2.4em; }
th, td { padding: 3.5px 8px; vertical-align: top; }
td { border-bottom: 0.5px solid #c7b48a; }
tr:last-child td { border-bottom: none; }
tr { break-inside: avoid; }
table:not(:has(tbody tr:nth-child(13))) { break-inside: avoid; }  /* 本体 12 行までの表は頁をまたがない */
thead { display: table-header-group; }
figure { margin: 3mm 0 6mm; break-inside: avoid; }
figure img { display: block; width: 100%; }
figcaption { font-size: 8pt; color: #6f6250; text-align: center; margin-top: 1.5mm; }
.schem { page: wide; }
.schem .chap-head { margin-bottom: 2mm; }
.schem-note { font-size: 8.5pt; color: #6f6250; margin-bottom: 2mm; }
.schem-img { display: block; box-sizing: border-box; width: 100%; max-height: 222mm; object-fit: contain; background: #ffffff; border: 0.5px solid #a8894e; }
'''

# 書体は Google Fonts から読む（すべて SIL OFL 1.1）。つながらない環境では CSS の後ろの書体（Noto Serif JP・游明朝など）で組む
FONT_LINK = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;700'
             '&family=Zen+Antique&family=Zen+Old+Mincho:wght@400;700&display=block">')



PHASES = ('#2f7d5a', '#c43a2f', '#b98a12', '#7d858d', '#1e4f8f')  # 木・火・土・金・水


def lamps(num: str) -> str:
    """章番号の各桁を 2×5 符号の灯で描く（d = 5Y + X。表紙の符号表と同じ読み方）。数字でない番号は灯なし。"""
    if not (num.isascii() and num.isdigit()):
        return ''
    out = []
    for y, x in (divmod(int(d), 5) for d in num):
        out.append('<span class="lamps" aria-hidden="true">' + ''.join(
            f'<i class="on y{y}" style="--c: {c}"></i>' if k == x else '<i class="off"></i>'
            for k, c in enumerate(PHASES)) + '</span>')
    return ''.join(out)


def git_state() -> str:
    try:
        head = subprocess.run(['git', '--no-optional-locks', 'rev-parse', '--short', 'HEAD'], cwd=ROOT,
                              capture_output=True, text=True, check=True).stdout.strip()
        dirty = subprocess.run(['git', '--no-optional-locks', 'status', '--porcelain', '--ignore-submodules'], cwd=ROOT,
                               capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return '不明（git の情報が取れない）'
    return f'<code>{head}</code>' + ('（作業ツリーに未コミットの変更あり）' if dirty else '')


def find_chrome(given: str | None) -> str:
    if given:
        return given
    for name in ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'msedge'):
        p = shutil.which(name)
        if p:
            return p
    for env, sub in (('PROGRAMFILES', r'Google\Chrome\Application\chrome.exe'),
                     ('PROGRAMFILES(X86)', r'Google\Chrome\Application\chrome.exe'),
                     ('LOCALAPPDATA', r'Google\Chrome\Application\chrome.exe'),
                     ('PROGRAMFILES(X86)', r'Microsoft\Edge\Application\msedge.exe'),
                     ('PROGRAMFILES', r'Microsoft\Edge\Application\msedge.exe')):
        base = os.environ.get(env)
        if base and Path(base, sub).is_file():
            return str(Path(base, sub))
    raise HandoutError('Chrome か Edge が見つからない（--chrome で指定する）')


def build(name: str, date: str, out: Path, chrome: str | None, keep_html: bool, archive: bool = False) -> Path:
    if shutil.which('pandoc') is None:
        raise HandoutError('pandoc が見つからない')
    conf = json.loads(read_text(repo_path(f'docs/handouts/{name}.json')))
    work = out / f'{name}_work'
    work.mkdir(parents=True, exist_ok=True)
    lua = work / 'unlink.lua'
    lua.write_text('function Link(el) return el.content end\n', encoding='utf-8')

    chapters = []
    for i, ch in enumerate(conf['chapters']):
        kinds = [k for k in ('md', 'schematic', 'code') if k in ch]
        if len(kinds) != 1:
            raise HandoutError(f'章 {ch.get("num")}: md・schematic・code のどれか 1 つを指定する')
        kind, src = kinds[0], ch[kinds[0]]
        path = repo_path(src)
        title, body = ch.get('title'), ''
        if kind == 'md':
            md = read_text(path)
            first, _, rest = md.partition('\n')
            if first.startswith('# '):
                title = title or first[2:].strip()
                md = rest
            image_uris = set()
            md = replace_mermaid(expand_includes(md, image_uris), ch.get('mermaid', []), path.parent, src)
            md = absolutize_images(md, path.parent, image_uris=image_uris)
            body = pandoc(md, f'c{i}-', lua)
            validate_html_images(body, image_uris)
        elif kind == 'code':
            body = f'<pre><code>{html.escape(read_text(path).rstrip())}</code></pre>'
        else:
            cropped = work / (path.stem + '_crop.svg')
            crop_svg(path, cropped)
            note = f'<p class="schem-note">{html.escape(ch["note"])}</p>' if ch.get('note') else ''
            body = f'{note}<img class="schem-img" src="{cropped.resolve().as_uri()}" alt="{html.escape(title or "回路図")}">'
        if not title:
            raise HandoutError(f'章 {ch.get("num")}: 題が無い（title を書くか、先頭を # 見出しにする）')
        if 'figure_before' in ch:
            body = figure(ch['figure_before']['src'], ch['figure_before']['caption']) + body
        chapters.append((ch.get('num', str(i + 1)), title, ch.get('source_label', src), body, kind == 'schematic'))

    toc = []
    for i, (num, title, _, body, _) in enumerate(chapters):
        subs = ''.join(f'<li><a href="#{a}">{s}</a></li>' for a, s in re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body))
        toc.append(f'<div class="toc-ch"><div class="toc-h"><span class="num">{html.escape(num)}</span>'
                   f'<a href="#ch{i}">{html.escape(title)}</a></div>' + (f'<ol class="toc-sub">{subs}</ol>' if subs else '') + '</div>')
    parts = []
    for i, (num, title, label, body, wide) in enumerate(chapters):
        parts.append(f'<section class="chapter{" schem" if wide else ""}"><header class="chap-head">'
                     f'<div class="chap-num">{lamps(num)}{html.escape(num)}</div><h1 id="ch{i}">{html.escape(title)}</h1>'
                     f'<div class="chap-src">{html.escape(label)}</div></header>{body}</section>')

    cover_img = f'<img class="cover-img" src="{repo_path(conf["cover_image"]).as_uri()}" alt="">' if conf.get('cover_image') else ''
    meta = [('状態', html.escape(conf.get('status', ''))), ('基準', git_state()),
            ('作成日', date), ('収録', html.escape(conf.get('contents', '')))]
    cover = (f'<section class="cover"><div class="cover-top"><div class="eyebrow">{html.escape(conf.get("repository", ROOT.name))}</div>{maker_logo()}</div>'
             f'<h1 class="cover-title">{html.escape(conf["title"])}</h1>'
             f'<p class="cover-sub">{html.escape(conf.get("subtitle", ""))}</p>{cover_img}'
             '<table class="meta">' + ''.join(f'<tr><th>{k}</th><td>{v}</td></tr>' for k, v in meta) + '</table>'
             + (f'<p class="cover-note">{html.escape(conf["note"])}</p>' if conf.get('note') else '') + '</section>')
    header = f'{conf["title"]}（{date}）'.replace('"', '\\"')
    doc = (f'<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>{html.escape(conf["title"])}</title>'
           f'{FONT_LINK}<style>{CSS.replace("__HEADER__", header)}</style></head><body>{cover}'
           f'<section class="toc"><h1>目次</h1>{"".join(toc)}</section>{"".join(parts)}</body></html>')
    page = work / f'{name}.html'
    page.write_text(doc, encoding='utf-8')

    # --archive: 組み上がってから前の版と入れ替える（失敗しても前の版は残る）
    pdf = (work / f'{name}.pdf' if archive else out / f'{name}_{date}.pdf').resolve()
    cmd = [find_chrome(chrome), '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
           '--generate-pdf-document-outline', f'--user-data-dir={(work / "chrome-profile").resolve()}',
           '--virtual-time-budget=10000', f'--print-to-pdf={pdf}', page.resolve().as_uri()]
    if os.name != 'nt' and hasattr(os, 'geteuid') and os.geteuid() == 0:
        cmd.insert(1, '--no-sandbox')
    pdf.unlink(missing_ok=True)  # 前回の残りを今回の書き出しと取り違えない
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode or not pdf.is_file():
        raise HandoutError('PDF の書き出しに失敗: ' + r.stderr.decode('utf-8', 'replace')[-800:])
    if archive:
        target, arc = out / f'{name}.pdf', out / '.archive'
        stamp = arc / f'{name}.date'  # 今の版の表紙の日付（旧版の保存名に使う）
        arc.mkdir(exist_ok=True)
        if target.exists():
            old = (stamp.read_text(encoding='utf-8').strip() if stamp.is_file()
                   else datetime.date.fromtimestamp(target.stat().st_mtime).isoformat())  # 記録の無い版は更新日
            os.replace(target, arc / f'{name}_{old}.pdf')  # 同じ日付の版は最後のものだけ残る
        os.replace(pdf, target)
        stamp.write_text(date, encoding='utf-8')
        pdf = target.resolve()
    if not keep_html:
        shutil.rmtree(work, ignore_errors=True)
    return pdf


def main() -> int:
    ap = argparse.ArgumentParser(description='公開用の資料（docs/handouts/<名前>.json）を PDF に組む')
    ap.add_argument('name', help='構成ファイルの名前（docs/handouts/<名前>.json）')
    ap.add_argument('--date', default=datetime.date.today().isoformat(), help='表紙と頁の見出しの日付（既定は今日）')
    ap.add_argument('--out', default=str(ROOT / '.temp' / 'handouts'), help='出力先（既定は .temp/handouts）')
    ap.add_argument('--archive', action='store_true',
                    help='<出力先>/<名前>.pdf を上書きし、前の版を <出力先>/.archive/<名前>_<その版の日付>.pdf へ移す')
    ap.add_argument('--chrome', help='Chrome か Edge の実行ファイル（既定は自動で探す）')
    ap.add_argument('--keep-html', action='store_true', help='組版前の HTML と作業ファイルを残す')
    a = ap.parse_args()
    try:
        pdf = build(a.name, a.date, Path(a.out), a.chrome, a.keep_html, a.archive)
    except HandoutError as e:
        print(f'[error] {e}', file=sys.stderr)
        return 1
    print(f'[ok] {pdf}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
