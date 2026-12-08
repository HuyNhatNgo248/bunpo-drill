"""
Trains the kanji recognizer on etl.py's cache, on the CPU. Every 5th writer is held out to measure it on handwriting it
never saw. A checkpoint is saved after each epoch; run it again to carry on from there (a sleeping Mac loses one epoch).

    caffeinate -i python train.py <cache.npz> <work folder> [epochs]
"""

import math
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

BATCH = 256


def block(i: int, o: int) -> list[nn.Module]:
    return [nn.Conv2d(i, o, 3, padding=1, bias=False), nn.BatchNorm2d(o), nn.ReLU()]


def make_model(classes: int) -> nn.Sequential:
    """48x48 in; about 78M multiply-adds, which the app runs in plain JS in ~130 ms. export.py must follow this shape."""
    return nn.Sequential(
        *block(1, 32), nn.MaxPool2d(2),
        *block(32, 64), nn.MaxPool2d(2),
        *block(64, 128), *block(128, 128), nn.MaxPool2d(2),
        *block(128, 256), *block(256, 256), nn.MaxPool2d(2),
        nn.Flatten(), nn.Linear(2304, 512), nn.ReLU(), nn.Dropout(0.3), nn.Linear(512, classes),
    )


def augment(x: torch.Tensor) -> torch.Tensor:
    """Writing as a finger might do it: tilted, sheared, squashed, moved, with thicker or thinner lines."""
    n = x.shape[0]
    u = lambda lo, hi: torch.empty(n).uniform_(lo, hi)
    angle, shear = u(-0.14, 0.14), u(-0.2, 0.2)
    sx, sy = u(0.85, 1.12), u(0.85, 1.12)
    cos, sin = torch.cos(angle), torch.sin(angle)
    theta = torch.stack([torch.stack([cos * sx, -sin * sy + shear, u(-0.06, 0.06)], 1), torch.stack([sin * sx, cos * sy, u(-0.06, 0.06)], 1)], 1)
    x = F.grid_sample(x, F.affine_grid(theta, list(x.shape), align_corners=False), align_corners=False)
    thick = torch.rand(n) < 0.3
    x[thick] = F.max_pool2d(x[thick], 3, 1, 1)
    thin = (torch.rand(n) < 0.2) & ~thick
    x[thin] = ((x[thin] - 0.35) / 0.65).clamp(0, 1)
    return x


def evaluate(model: nn.Module, x: torch.Tensor, y: torch.Tensor) -> tuple[float, float]:
    """Top-1 and top-3 accuracy."""
    model.eval()
    top1 = top3 = 0
    with torch.no_grad():
        for i in range(0, len(y), 1024):
            best = model(x[i : i + 1024].float().div(255).unsqueeze(1)).topk(3).indices
            target = y[i : i + 1024].unsqueeze(1)
            top1 += (best[:, :1] == target).sum().item()
            top3 += (best == target).any(1).sum().item()
    return top1 / len(y), top3 / len(y)


def main(cache: Path, work: Path, epochs: int) -> None:
    work.mkdir(parents=True, exist_ok=True)
    data = np.load(cache)
    x, y, test = torch.from_numpy(data["x"]), torch.from_numpy(data["labels"].astype(np.int64)), torch.from_numpy(data["writer"] % 5 == 4)
    chars = data["chars"].tolist()
    x_train, y_train, x_test, y_test = x[~test], y[~test], x[test], y[test]
    # A fixed sample of the held-out writers each epoch; all of them after the last.
    sample = torch.randperm(len(y_test), generator=torch.Generator().manual_seed(0))[:30_000]
    log = open(work / "train.log", "a")
    say = lambda text: (print(text), print(text, file=log, flush=True))

    saved = torch.load(work / "last.pt") if (work / "last.pt").exists() else None
    epochs = saved["epochs"] if saved else epochs  # the schedule is planned for the first run's length
    torch.manual_seed(0)
    model = make_model(len(chars))
    steps = math.ceil(len(y_train) / BATCH)
    optimizer = torch.optim.AdamW(model.parameters(), lr=2e-3, weight_decay=5e-4)
    schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, max_lr=2e-3, total_steps=epochs * steps, pct_start=0.15)
    start = 0
    if saved:
        for part, state in (("model", model), ("optimizer", optimizer), ("schedule", schedule)):
            state.load_state_dict(saved[part])
        start = saved["epoch"]
        say(f"carrying on after epoch {start}")
    say(f"{len(y_train)} training samples, {len(y_test)} held out, {len(chars)} characters, {epochs} epochs")

    for epoch in range(start, epochs):
        model.train()
        began, total = time.time(), 0.0
        order = torch.randperm(len(y_train))
        for step in range(steps):
            batch = order[step * BATCH : (step + 1) * BATCH]
            loss = F.cross_entropy(model(augment(x_train[batch].float().div(255).unsqueeze(1))), y_train[batch], label_smoothing=0.1)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            schedule.step()
            total += loss.item()
            if step % 200 == 0:
                print(f"  epoch {epoch + 1} step {step}/{steps} loss {loss.item():.3f}", flush=True)
        last = epoch + 1 == epochs
        top1, top3 = evaluate(model, x_test if last else x_test[sample], y_test if last else y_test[sample])
        say(f"epoch {epoch + 1}: loss {total / steps:.3f}, held-out top-1 {top1:.2%}, top-3 {top3:.2%}, {(time.time() - began) / 60:.0f} min")
        torch.save({"model": model.state_dict(), "optimizer": optimizer.state_dict(), "schedule": schedule.state_dict(), "epoch": epoch + 1, "epochs": epochs, "chars": chars}, work / "last.pt")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 10)
