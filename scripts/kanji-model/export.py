"""
Writes train.py's model for the app: model.json (input size, characters, layers) and model.bin (per layer: float32
scales, float32 biases, int8 weights, one scale per output channel). Batch norm is folded into the convolutions, so the
app runs only conv + ReLU, 2x2 max pool and dense layers. Checks that the stored model reads like the trained one, and
writes golden.json for the app's tests to compare its JS with: a few images with their best 5, and strokes synth.py drew.

    python export.py <work folder>/last.pt <app folder> [cache.npz]
"""

import json
import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn

import synth
from train import make_model


def fold(model: nn.Sequential) -> list[dict]:
    """The model as plain layers: conv (BN folded in, ReLU after), pool, dense (ReLU after or not), float32 weights."""
    layers, modules = [], list(model)
    for i, m in enumerate(modules):
        if isinstance(m, nn.Conv2d):
            bn = modules[i + 1]
            k = (bn.weight / torch.sqrt(bn.running_var + bn.eps)).detach()
            w = m.weight.detach() * k[:, None, None, None]
            layers.append({"kind": "conv", "in": m.in_channels, "out": m.out_channels, "w": w.reshape(m.out_channels, -1).numpy(), "b": (bn.bias.detach() - bn.running_mean * k).numpy()})
        elif isinstance(m, nn.MaxPool2d):
            layers.append({"kind": "pool"})
        elif isinstance(m, nn.Linear):
            relu = i + 1 < len(modules) and isinstance(modules[i + 1], nn.ReLU)
            layers.append({"kind": "dense", "in": m.in_features, "out": m.out_features, "relu": relu, "w": m.weight.detach().numpy(), "b": m.bias.detach().numpy()})
    return layers


def quantize(layers: list[dict]) -> None:
    """int8 weights with a float32 scale per output channel, in place; "w" becomes what the app will compute with."""
    for layer in layers:
        if "w" in layer:
            scale = np.maximum(np.abs(layer["w"]).max(1), 1e-12) / 127
            layer["q"] = np.round(layer["w"] / scale[:, None]).astype(np.int8)
            layer["scale"] = scale.astype(np.float32)
            layer["w"] = layer["q"] * layer["scale"][:, None]


def forward(layers: list[dict], image: np.ndarray) -> np.ndarray:
    """What the app runs, in numpy: the scores for one 48x48 image of 0..1 ink."""
    x = image[None].astype(np.float32)
    for layer in layers:
        if layer["kind"] == "conv":
            c, h, w = x.shape
            padded = np.pad(x, ((0, 0), (1, 1), (1, 1)))
            col = np.stack([padded[:, dy : dy + h, dx : dx + w] for dy in range(3) for dx in range(3)], 1).reshape(c * 9, h * w)
            x = np.maximum(layer["w"] @ col + layer["b"][:, None], 0).reshape(-1, h, w)
        elif layer["kind"] == "pool":
            c, h, w = x.shape
            x = x.reshape(c, h // 2, 2, w // 2, 2).max((2, 4))
        else:
            x = layer["w"] @ x.reshape(-1) + layer["b"]
            if layer["relu"]:
                x = np.maximum(x, 0)
    return x


def main(checkpoint: Path, out: Path, cache: Path | None) -> None:
    saved = torch.load(checkpoint)
    chars = saved["chars"]
    model = make_model(len(chars))
    model.load_state_dict(saved["model"])
    model.eval()
    layers = fold(model)
    quantize(layers)

    if cache:
        data = np.load(cache)
        test = np.nonzero(data["writer"] % 5 == 4)[0][:: max(1, int((data["writer"] % 5 == 4).sum()) // 500)]
        images = data["x"][test] / 255
    else:
        images = np.random.default_rng(0).random((200, 48, 48)) * (np.random.default_rng(1).random((200, 48, 48)) < 0.15)
    with torch.no_grad():
        trained = model(torch.from_numpy(images).float().unsqueeze(1)).argmax(1).numpy()
    stored = np.array([forward(layers, image).argmax() for image in images])
    agree = (trained == stored).mean()
    print(f"stored model agrees with the trained one on {agree:.1%} of {len(images)} images")
    assert agree >= 0.98, "int8 weights changed too many answers"

    out.mkdir(parents=True, exist_ok=True)
    with open(out / "model.bin", "wb") as f:
        for layer in layers:
            if "q" in layer:
                f.write(layer["scale"].tobytes() + layer["b"].astype(np.float32).tobytes() + layer["q"].tobytes())
    spec = [{k: v for k, v in layer.items() if k in ("kind", "in", "out", "relu")} for layer in layers]
    (out / "model.json").write_text(json.dumps({"size": 48, "margin": 2, "chars": "".join(chars), "layers": spec}, ensure_ascii=False))
    golden = images[:3]
    top = [np.argsort(-forward(layers, image))[:5] for image in golden]
    # A hook, a curve and a dot, so bends, ends and a one-point stroke are all compared.
    strokes = [np.array([[10.0, 10], [60, 12], [62, 40], [52, 50]]), np.array([[20.0, 30], [24, 60], [40, 70]]), np.array([[70.0, 70]])]
    (out / "golden.json").write_text(json.dumps({
        "images": [np.round(image * 255).astype(int).ravel().tolist() for image in golden],
        "top": [t.tolist() for t in top],
        "scores": [forward(layers, image)[t].round(4).tolist() for image, t in zip(golden, top)],
        "draw": {"strokes": [s.tolist() for s in strokes], "image": synth.draw(strokes, 2.0).ravel().tolist()},
    }))
    print(f"wrote {out / 'model.bin'} ({(out / 'model.bin').stat().st_size / 1e6:.1f} MB) and model.json")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]) if len(sys.argv) > 3 else None)
