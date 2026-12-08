"""
Reads ETL9B, the ETL Character Database's set of handwritten JIS level-1 characters, into one cache file for train.py.

ETL9B is 5 files, ETL9B_1 to ETL9B_5, of 576-byte records: sheet number (2 bytes), JIS X 0208 code (2), reading
(4 ASCII), a 64x63 one-bit image (504) and 64 unused bytes. Each file starts with a blank record (code 0). 200 writers
each wrote 3,036 characters: 2,965 kanji and 71 hiragana.

    python etl.py <folder with ETL9B_1..5> <cache.npz>
    python etl.py --self-test
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

RECORD = 576
SIZE = 48
MARGIN = 2  # pixels left blank around the character; the app's drawing must use the same


def char_of(jis: int) -> str:
    """A JIS X 0208 code (0x3021 for 亜) as its character, through EUC-JP, which is the same code with the top bits set."""
    return bytes([(jis >> 8) | 0x80, (jis & 0xFF) | 0x80]).decode("euc_jp")


def read(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """One ETL9B file's JIS codes and 63x64 images (1 = ink), without its blank records."""
    raw = np.fromfile(path, dtype=np.uint8)
    assert raw.size % RECORD == 0, f"{path}: {raw.size} bytes is not a whole number of records"
    records = raw.reshape(-1, RECORD)
    jis = records[:, 2].astype(np.int32) << 8 | records[:, 3]
    images = np.unpackbits(records[:, 8:512], axis=1).reshape(-1, 63, 64)
    keep = jis != 0
    return jis[keep], images[keep]


def normalize(image: np.ndarray) -> np.ndarray:
    """
    A character as the model sees it: cropped to its ink, centred in a square (its shape kept), scaled to fill
    SIZE - 2 * MARGIN pixels, as 0..255 ink. The app draws the strokes the same way, so writing size and place don't matter.
    """
    ys, xs = np.nonzero(image)
    out = np.zeros((SIZE, SIZE), np.uint8)
    if len(ys) == 0:
        return out
    crop = image[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    h, w = crop.shape
    side = max(h, w)
    square = np.zeros((side, side), np.uint8)
    square[(side - h) // 2 : (side - h) // 2 + h, (side - w) // 2 : (side - w) // 2 + w] = crop * 255
    inner = SIZE - 2 * MARGIN
    out[MARGIN : MARGIN + inner, MARGIN : MARGIN + inner] = np.asarray(Image.fromarray(square).resize((inner, inner), Image.BOX))
    return out


def build(folder: Path, cache: Path) -> None:
    codes, images = zip(*(read(folder / f"ETL9B_{i}") for i in range(1, 6)))
    jis, raw = np.concatenate(codes), np.concatenate(images)
    classes = sorted(set(jis.tolist()))
    index = {code: i for i, code in enumerate(classes)}
    labels = np.array([index[c] for c in jis], np.int16)
    # The k-th sample of a character is the k-th writer's, since each writer wrote every character once.
    seen = np.zeros(len(classes), np.int32)
    writer = np.empty(len(labels), np.int16)
    for i, label in enumerate(labels):
        writer[i] = seen[label]
        seen[label] += 1
    print(f"{len(labels)} samples, {len(classes)} characters, {seen.min()}-{seen.max()} writers each")
    x = np.stack([normalize(image) for image in raw])
    np.savez_compressed(cache, x=x, labels=labels, writer=writer, chars=np.array([char_of(c) for c in classes]))


def self_test() -> None:
    import tempfile

    assert char_of(0x3021) == "亜" and char_of(0x2422) == "あ"
    # Two writers, three characters, in ETL9B's layout: a blank record first in each file.
    rng = np.random.default_rng(0)
    with tempfile.TemporaryDirectory() as tmp:
        for f in range(1, 6):
            records = [np.zeros(RECORD, np.uint8)]
            for code in (0x3021, 0x2422, 0x3022):
                record = np.zeros(RECORD, np.uint8)
                record[2:4] = [code >> 8, code & 0xFF]
                image = np.zeros((63, 64), np.uint8)
                image[10:40, 20 + f : 30 + f] = 1
                record[8:512] = np.packbits(image)
                records.append(record)
            np.concatenate(records).tofile(Path(tmp) / f"ETL9B_{f}")
        jis, images = read(Path(tmp) / "ETL9B_2")
        assert jis.tolist() == [0x3021, 0x2422, 0x3022] and images[0, 10:40, 22:32].all() and images[0].sum() == 300
        build(Path(tmp), Path(tmp) / "cache.npz")
        data = np.load(Path(tmp) / "cache.npz")
        assert data["x"].shape == (15, SIZE, SIZE) and data["chars"].tolist() == ["あ", "亜", "唖"]
        assert data["writer"].tolist() == [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]
    # A 30x10 bar fills the inner height, keeps its shape and sits in the middle.
    bar = np.zeros((63, 64), np.uint8)
    bar[5:35, 0:10] = 1
    x = normalize(bar)
    rows, cols = np.nonzero(x > 127)
    assert rows.min() == MARGIN and rows.max() == SIZE - MARGIN - 1 and abs((cols.min() + cols.max()) / 2 - (SIZE - 1) / 2) <= 1
    assert 12 <= cols.max() - cols.min() + 1 <= 16
    print("etl.py self-test passed")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    else:
        build(Path(sys.argv[1]), Path(sys.argv[2]))
