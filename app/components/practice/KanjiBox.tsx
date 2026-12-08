import { useLingui } from "@lingui/react/macro";
import { Eraser, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { firstGuess, type Stroke } from "./helpers/recognize";

/** How long after the last stroke a box counts as finished and is read. */
const SETTLE_MS = 600;

/**
 * One kanji to write: a box that records strokes with a finger, a pen or a mouse (pointer events, so the page doesn't
 * scroll under the finger), with Undo stroke and Clear under it. Once writing stops for a moment it shows what it read,
 * so a misread can be written again before checking.
 */
export function KanjiBox({
  strokes,
  onChange,
  ready,
  disabled,
  label,
}: {
  strokes: Stroke[];
  /** Takes how the strokes change, so quick strokes each build on the last. */
  onChange: (change: (strokes: Stroke[]) => Stroke[]) => void;
  /** The recognizer has loaded. */
  ready: boolean;
  disabled: boolean;
  /** "Kanji 1 of 2", for the box and its buttons. */
  label: string;
}) {
  const { t } = useLingui();
  const canvas = useRef<HTMLCanvasElement>(null);
  /** The stroke being drawn, and the pointer drawing it; a second finger or a palm is ignored. */
  const drawing = useRef<{ pointer: number; stroke: Stroke } | null>(null);
  const [settled, setSettled] = useState(true);

  useEffect(() => {
    const box = canvas.current;
    if (!box) return;
    // Sharp on any screen: the canvas has as many pixels as the screen shows it with.
    const fit = () => {
      box.width = box.clientWidth * devicePixelRatio;
      box.height = box.clientHeight * devicePixelRatio;
      draw(box, strokes);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [strokes]);

  useEffect(() => {
    setSettled(false);
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [strokes]);

  const point = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  };

  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || drawing.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = { pointer: event.pointerId, stroke: [point(event)] };
    setSettled(false);
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    if (drawing.current?.pointer !== event.pointerId) return;
    // The pen or mouse button is already up but its pointerup never came (let go past the edge): the stroke is over.
    if (event.buttons === 0) return end(event);
    drawing.current.stroke.push(point(event));
    draw(event.currentTarget, [...strokes, drawing.current.stroke]);
  };

  const end = (event: PointerEvent<HTMLCanvasElement>) => {
    if (drawing.current?.pointer !== event.pointerId) return;
    const { stroke } = drawing.current;
    drawing.current = null;
    // A cancelled touch (the system took it) is no stroke.
    if (event.type === "pointercancel") {
      draw(event.currentTarget, strokes);
      setSettled(true);
    } else onChange((all) => [...all, stroke]);
  };

  const guess = settled && ready ? firstGuess(strokes) : "";

  return (
    <div className="flex flex-col items-center gap-1.5">
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        className={cn(
          "size-28 touch-none rounded-box border-2 border-dashed border-input bg-card text-foreground md:size-36",
          disabled ? "cursor-default" : "cursor-crosshair",
        )}
      />
      <div className="flex w-full items-center justify-between">
        <Button type="button" variant="ghost" size="icon" disabled={disabled || strokes.length === 0} onClick={() => onChange((all) => all.slice(0, -1))} aria-label={t`Undo a stroke, ${label}`}>
          <Undo2 aria-hidden="true" />
        </Button>
        {/* What it read, said again by a screen reader each time it changes. */}
        <span aria-live="polite" lang="ja" className="font-jp text-xl font-semibold">
          {guess && <span className="sr-only">{t`Read as`} </span>}
          {guess}
        </span>
        <Button type="button" variant="ghost" size="icon" disabled={disabled || strokes.length === 0} onClick={() => onChange(() => [])} aria-label={t`Clear, ${label}`}>
          <Eraser aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

/** Draws `strokes` on `box`, in the box's text colour (the theme's), the line a 28th of the box wide. */
function draw(box: HTMLCanvasElement, strokes: Stroke[]) {
  const context = box.getContext("2d");
  if (!context) return;
  const scale = box.width / (box.clientWidth || 1);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, box.clientWidth, box.clientHeight);
  context.strokeStyle = getComputedStyle(box).color;
  context.lineWidth = Math.max(3, box.clientWidth / 28);
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const stroke of strokes) {
    context.beginPath();
    stroke.forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
    // A tap is a dot.
    if (stroke.length === 1) context.lineTo(stroke[0]![0] + 0.1, stroke[0]![1]);
    context.stroke();
  }
}
