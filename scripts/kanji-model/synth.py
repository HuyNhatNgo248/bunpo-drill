"""
Builds a training cache like etl.py's without ETL9B: KanjiVG's strokes redrawn the way a finger writes them (shaky,
shifted, uneven, ends cut short or run long), plus the Mac's Japanese fonts for the shapes of print and textbook writing.
Klee, the font most like handwriting, is held out (writer 4), to measure on a style training never saw.

    python -I synth.py <KanjiVG kanji folder> <chars.txt> <cache.npz> [drawings per kanji]
    python -I synth.py --self-test
"""

import os
import re
import sys
import unicodedata
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

SIZE, MARGIN = 48, 2  # as etl.py; the app draws a box's strokes with draw() below, done the same way
SUPER = 4  # drawn 4x larger, then shrunk, for smooth edges like the canvas's
FONT_DIRS = ["/System/Library/Fonts", "/Library/Fonts", os.path.expanduser("~/Library/Fonts"), "/System/Library/AssetsV2"]
# Name parts of the fonts to use (their first 2 faces), and how many copies of each face (training bends every copy differently).
FONTS = {"Kyokasho": 4, "Klee": 1, "TsukushiAMaruGothic": 2, "TsukushiBMaruGothic": 2, "ヒラギノ角ゴシック W2": 1, "ヒラギノ角ゴシック W4": 1,
         "ヒラギノ角ゴシック W6": 1, "ヒラギノ丸ゴ": 2, "ヒラギノ明朝": 1, "YuGothic-Medium": 1, "YuGothic-Bold": 1, "YuMincho": 1,
         "ToppanBunkyuGothicPr6N": 1, "ToppanBunkyuMinchoPr6N": 1, "Osaka.ttf": 1}
HELD_OUT = "Klee"
NUMBER = r"-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?"


def parse_path(d: str) -> np.ndarray:
    """An SVG path as KanjiVG writes them (M, C, S, L and their relative forms) as points along it."""
    tokens = re.findall(r"[MmCcSsLlZz]|" + NUMBER, d)
    points, i, cmd, cur, start, ctrl = [], 0, "", np.zeros(2), np.zeros(2), None

    def pair() -> np.ndarray:
        nonlocal i
        i += 2
        return np.array([float(tokens[i - 2]), float(tokens[i - 1])])

    def curve(c1: np.ndarray, c2: np.ndarray, end: np.ndarray) -> None:
        for t in np.linspace(0, 1, 9)[1:]:
            points.append((1 - t) ** 3 * cur + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t**2 * c2 + t**3 * end)

    while i < len(tokens):
        if tokens[i].isalpha():
            cmd, i = tokens[i], i + 1
        rel = cmd.islower()
        if cmd in "Zz":
            cur = start
            points.append(cur)
            continue
        if cmd in "Mm":
            cur = pair() + (cur if rel else 0)
            start, ctrl = cur, None
            points.append(cur)
            cmd = "l" if rel else "L"  # more pairs after a move are lines
        elif cmd in "Ll":
            cur, ctrl = pair() + (cur if rel else 0), None
            points.append(cur)
        elif cmd in "Cc":
            c1, c2, end = (pair() + (cur if rel else 0) for _ in range(3))
            curve(c1, c2, end)
            cur, ctrl = end, c2
        elif cmd in "Ss":
            c2, end = (pair() + (cur if rel else 0) for _ in range(2))
            curve(2 * cur - ctrl if ctrl is not None else cur, c2, end)
            cur, ctrl = end, c2
    return np.array(points)


def strokes_of(svg: Path) -> list[np.ndarray]:
    """A KanjiVG file's strokes, in order, in its 109-unit square."""
    return [parse_path(d) for d in re.findall(r'<path id="kvg:[^"]*-s\d+"[^>]* d="([^"]+)"', svg.read_text(encoding="utf-8"))]


def draw(strokes: list[np.ndarray], width: float) -> np.ndarray:
    """
    Strokes as the model sees them: scaled to fill SIZE - 2 * MARGIN on their longer side, centred, drawn with round
    ends `width` pixels wide, as 0..255 ink. The app must draw a box the same way.
    """
    every = np.concatenate(strokes)
    lo, extent = every.min(0), np.ptp(every, 0)
    inner = SIZE - 2 * MARGIN
    scale = inner / max(extent.max(), 1e-6)
    offset = MARGIN + (inner - extent * scale) / 2
    image = Image.new("L", (SIZE * SUPER, SIZE * SUPER), 0)
    pen = ImageDraw.Draw(image)
    r = width * SUPER / 2
    for stroke in strokes:
        p = ((stroke - lo) * scale + offset) * SUPER
        if len(p) > 1:
            pen.line([tuple(q) for q in p], fill=255, width=max(1, round(width * SUPER)), joint="curve")
        for x, y in (p[0], p[-1]):
            pen.ellipse([x - r, y - r, x + r, y + r], fill=255)
    return np.asarray(image.resize((SIZE, SIZE), Image.BOX))


def even(stroke: np.ndarray, step: float = 1.5) -> np.ndarray:
    """The stroke with points `step` apart along it."""
    lengths = np.r_[0, np.cumsum(np.linalg.norm(np.diff(stroke, axis=0), axis=1))]
    if lengths[-1] < step:
        return stroke[[0, -1]] if len(stroke) > 1 else stroke
    at = np.linspace(0, lengths[-1], max(2, int(lengths[-1] / step) + 1))
    return np.stack([np.interp(at, lengths, stroke[:, k]) for k in range(2)], 1)


def messy(strokes: list[np.ndarray], rng: np.random.Generator) -> list[np.ndarray]:
    """One way a finger might write these strokes."""
    out = []
    for stroke in strokes:
        s = even(stroke)
        n = len(s)
        if n > 4:  # ends cut short or run on
            cut = lambda: int(n * rng.uniform(0, 0.1)) if rng.random() < 0.5 else 0
            a, b = cut(), cut()
            s = s[a : n - b] if n - a - b >= 2 else s
            for end, direction in ((0, s[0] - s[1]), (-1, s[-1] - s[-2])):
                if rng.random() < 0.25:
                    extra = s[end] + direction * rng.uniform(1, 4)
                    s = np.vstack([extra, s]) if end == 0 else np.vstack([s, extra])
        t = np.linspace(0, 1, len(s))[:, None]
        wobble = sum(rng.uniform(0, amp) * np.sin(2 * np.pi * (rng.uniform(lo, hi) * t + rng.random())) * rng.normal(size=2) for lo, hi, amp in ((0.3, 1, 1.8), (1, 2.5, 0.7)))
        s = s + wobble
        centre, angle = s.mean(0), rng.normal(0, 0.07)
        turn = np.array([[np.cos(angle), -np.sin(angle)], [np.sin(angle), np.cos(angle)]]) * rng.uniform(0.85, 1.15, 2)
        out.append((s - centre) @ turn.T + centre + rng.normal(0, 2.5, 2))
    # Now and then two strokes written without lifting.
    joined = [out[0]]
    for s in out[1:]:
        if rng.random() < 0.03:
            joined[-1] = np.vstack([joined[-1], s])
        else:
            joined.append(s)
    return joined


def fonts() -> list[tuple[str, str, int, int]]:
    """(name, file, face, copies) for each font face found."""
    found = []
    for name, copies in FONTS.items():
        files = sorted(
            os.path.join(d, f)
            for top in FONT_DIRS
            if os.path.isdir(top)
            for d, _, fs in os.walk(top)
            for f in fs
            if name in unicodedata.normalize("NFC", f) and f.lower().endswith((".ttc", ".ttf", ".otf"))
        )
        for file in files[:1]:
            face = 0
            while face < 2:
                try:
                    ImageFont.truetype(file, 10, index=face)
                except OSError:
                    break
                found.append((name, file, face, copies))
                face += 1
    return found


def from_font(font: ImageFont.FreeTypeFont, char: str, blank: np.ndarray | None) -> np.ndarray | None:
    """The character in this font (loaded at size 160), fitted like draw() fits strokes; None when the font hasn't got it."""
    image = Image.new("L", (220, 220), 0)
    ImageDraw.Draw(image).text((30, 10), char, font=font, fill=255)
    ink = np.asarray(image)
    if blank is not None and np.array_equal(ink, blank):
        return None
    ys, xs = np.nonzero(ink > 127)
    if len(ys) == 0:
        return None
    crop = ink[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    h, w = crop.shape
    side, inner = max(h, w), SIZE - 2 * MARGIN
    square = np.zeros((side, side), np.uint8)
    square[(side - h) // 2 : (side - h) // 2 + h, (side - w) // 2 : (side - w) // 2 + w] = crop
    out = np.zeros((SIZE, SIZE), np.uint8)
    out[MARGIN : MARGIN + inner, MARGIN : MARGIN + inner] = np.asarray(Image.fromarray(square).resize((inner, inner), Image.BOX))
    return out


def drawings(job: tuple[Path, int, int]) -> np.ndarray:
    svg, count, seed = job
    rng = np.random.default_rng(seed)
    strokes = strokes_of(svg)
    return np.stack([draw(messy(strokes, rng), rng.uniform(1.3, 2.8)) for _ in range(count)])


def build(kanjivg: Path, chars: list[str], cache: Path, count: int) -> None:
    jobs = [(kanjivg / f"{ord(c):05x}.svg", count, i) for i, c in enumerate(chars)]
    with Pool() as pool:
        drawn = pool.map(drawings, jobs, chunksize=8)
    x, labels, writer = [np.concatenate(drawn)], [np.repeat(np.arange(len(chars)), count)], [np.zeros(len(chars) * count, np.int16)]
    for name, file, face, copies in fonts():
        font = ImageFont.truetype(file, 160, index=face)
        blank_image = Image.new("L", (220, 220), 0)
        ImageDraw.Draw(blank_image).text((30, 10), "\U0010fffd", font=font, fill=255)
        blank = np.asarray(blank_image)
        got = [(i, from_font(font, c, blank)) for i, c in enumerate(chars)]
        got = [(i, image) for i, image in got if image is not None]
        held = name == HELD_OUT
        n = 1 if held else copies
        x.append(np.repeat(np.stack([image for _, image in got]), n, 0))
        labels.append(np.repeat([i for i, _ in got], n))
        writer.append(np.full(len(got) * n, 4 if held else 0, np.int16))
        print(f"{name} face {face}: {len(got)} of {len(chars)} characters{' (held out)' if held else ''}")
    x, labels, writer = np.concatenate(x), np.concatenate(labels).astype(np.int16), np.concatenate(writer)
    print(f"{len(labels)} samples, {len(chars)} characters, {(writer == 4).sum()} held out")
    np.savez(cache, x=x, labels=labels, writer=writer, chars=np.array(chars))


def self_test() -> None:
    line = parse_path("M10,20c5,0,10,0,10,0")
    assert np.allclose(line[0], [10, 20]) and np.allclose(line[-1], [20, 20]) and len(line) == 9
    smooth = parse_path("M0,0C0,10,10,10,10,0s10,-10,10,0")
    assert np.allclose(smooth[-1], [20, 0]) and smooth[12, 1] < 0  # the reflected control point bends the second curve down
    assert len(parse_path("M1.5.5l2,0,2,0")) == 3  # numbers run together and repeated pairs, as SVG allows
    # 一 drawn as a flat stroke: fills the width, a line in the middle.
    ichi = draw([np.array([[10.0, 50.0], [90.0, 50.0]])], 2.0)
    rows, cols = np.nonzero(ichi > 127)
    assert cols.min() <= MARGIN + 1 and cols.max() >= SIZE - MARGIN - 2 and abs(rows.mean() - (SIZE - 1) / 2) <= 1
    print("synth.py self-test passed")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    else:
        build(Path(sys.argv[1]), list(Path(sys.argv[2]).read_text(encoding="utf-8").strip()), Path(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else 120)
