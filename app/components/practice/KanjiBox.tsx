import { useLingui } from "@lingui/react/macro";
import { Eraser, Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import type { Stroke } from "./helpers/recognize";

/**
 * The pointer's buttons that make it an eraser: a pen's side button (the right button, 2) or its eraser end (32).
 * Chrome on Android keeps the S Pen's side button for its own text selection, so there the Eraser button does it.
 */
const ERASER_BUTTONS = 2 | 32;

/**
 * One kanji to write: a box that records strokes with a finger, a pen or a mouse (pointer events, so the page doesn't
 * scroll under the finger), with Undo stroke, Eraser and Clear under it. With the Eraser on, or a pen's side button held
 * where the browser passes it on, the pointer erases each stroke it touches. It is read only on Check, so writing never
 * waits for it.
 */
export function KanjiBox({
  strokes,
  onChange,
  disabled,
  label,
}: {
  strokes: Stroke[];
  /** Takes how the strokes change, so quick strokes each build on the last. */
  onChange: (change: (strokes: Stroke[]) => Stroke[]) => void;
  disabled: boolean;
  /** "Kanji 1 of 2", for the box and its buttons. */
  label: string;
}) {
  const { t } = useLingui();
  const canvas = useRef<HTMLCanvasElement>(null);
  /** The stroke being drawn (null while erasing), and the pointer drawing it; a second finger or a palm is ignored. */
  const drawing = useRef<{ pointer: number; stroke: Stroke | null } | null>(null);
  const [eraser, setEraser] = useState(false);
  // An empty box has nothing to erase: the Eraser goes off, so the next stroke writes.
  if (eraser && strokes.length === 0) setEraser(false);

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

  const point = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  };

  /** Takes away every stroke within the pen's reach of `at`. */
  const erase = (box: HTMLCanvasElement, at: [number, number]) => {
    const reach = Math.max(6, box.clientWidth / 14);
    if (strokes.some((stroke) => touches(stroke, at, reach))) onChange((all) => all.filter((stroke) => !touches(stroke, at, reach)));
  };

  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || drawing.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const erasing = eraser || (event.buttons & ERASER_BUTTONS) !== 0;
    drawing.current = { pointer: event.pointerId, stroke: erasing ? null : [point(event)] };
    if (erasing) erase(event.currentTarget, point(event));
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = drawing.current;
    if (current?.pointer !== event.pointerId) return;
    // The pen or mouse button is already up but its pointerup never came (let go past the edge): the stroke is over.
    if (event.buttons === 0) return end(event);
    // The side button pressed mid-stroke: that stroke is dropped, and the pen erases until it's lifted.
    if (current.stroke && event.buttons & ERASER_BUTTONS) {
      current.stroke = null;
      draw(event.currentTarget, strokes);
    }
    if (!current.stroke) return erase(event.currentTarget, point(event));
    current.stroke.push(point(event));
    draw(event.currentTarget, [...strokes, current.stroke]);
  };

  const end = (event: PointerEvent<HTMLCanvasElement>) => {
    if (drawing.current?.pointer !== event.pointerId) return;
    const { stroke } = drawing.current;
    drawing.current = null;
    if (!stroke) return;
    // A cancelled touch (the system took it) is no stroke.
    if (event.type === "pointercancel") draw(event.currentTarget, strokes);
    else onChange((all) => [...all, stroke]);
  };

  return (
    // select-none: Chrome on Android selects text when a pen drags with its side button held.
    <div className="flex select-none flex-col items-center gap-1.5">
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        // The side button is the right button: no menu, it erases.
        onContextMenu={(event) => event.preventDefault()}
        className={cn(
          "size-28 touch-none rounded-box border-2 border-input bg-card text-foreground md:size-36",
          disabled ? "cursor-default" : "cursor-crosshair",
        )}
      />
      <div className="flex w-full items-center justify-between">
        <Button type="button" variant="ghost" size="icon" disabled={disabled || strokes.length === 0} onClick={() => onChange((all) => all.slice(0, -1))} aria-label={t`Undo a stroke, ${label}`}>
          <Undo2 aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled || strokes.length === 0}
          aria-pressed={eraser}
          onClick={() => setEraser(!eraser)}
          aria-label={t`Eraser, ${label}`}
          className="aria-pressed:bg-primary-soft aria-pressed:text-primary-soft-foreground"
        >
          <Eraser aria-hidden="true" />
        </Button>
        <Button type="button" variant="ghost" size="icon" disabled={disabled || strokes.length === 0} onClick={() => onChange(() => [])} aria-label={t`Clear, ${label}`}>
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

/** Whether `stroke` passes within `reach` of `[x, y]`. */
function touches(stroke: Stroke, [x, y]: [number, number], reach: number): boolean {
  return stroke.some(([ax, ay], i) => {
    const [bx, by] = stroke[i + 1] ?? [ax, ay];
    const [ux, uy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)));
    return Math.hypot(ax + t * ux - x, ay + t * uy - y) <= reach;
  });
}

/**
 * Draws a practice book's guide, a dotted cross through the middle in the box's border colour, then `strokes` in its
 * text colour (the theme's), the line a 28th of the box wide.
 */
function draw(box: HTMLCanvasElement, strokes: Stroke[]) {
  const context = box.getContext("2d");
  if (!context) return;
  const [width, height] = [box.clientWidth, box.clientHeight];
  const style = getComputedStyle(box);
  const scale = box.width / (width || 1);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, width, height);
  context.strokeStyle = style.borderTopColor;
  context.lineWidth = 1;
  context.setLineDash([width / 36, width / 36]);
  context.beginPath();
  context.moveTo(width / 2, 0);
  context.lineTo(width / 2, height);
  context.moveTo(0, height / 2);
  context.lineTo(width, height / 2);
  context.stroke();
  context.setLineDash([]);
  context.strokeStyle = style.color;
  context.lineWidth = Math.max(3, width / 28);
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
