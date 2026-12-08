/**
 * The kanji recognizer that scripts/kanji-model trains, run in plain JS: a box's strokes drawn into a small image the way
 * training drew them, then convolution + ReLU, 2x2 max pool and dense layers with int8 weights (export.py's model.bin).
 */

/** A stroke as the pointer went: its points, in any units. */
export type Stroke = [number, number][];

type Weights = { out: number; scale: Float32Array; bias: Float32Array; weight: Int8Array };
type Layer = { kind: "pool" } | ({ kind: "conv"; in: number } & Weights) | ({ kind: "dense"; in: number; relu: boolean } & Weights);

export type KanjiModel = { size: number; margin: number; chars: string[]; layers: Layer[] };

/** export.py's model.json. */
export type ModelSpec = { size: number; margin: number; chars: string; layers: { kind: Layer["kind"]; in?: number; out?: number; relu?: boolean }[] };

/** Pen width in model pixels; training drew 1.3–2.8. */
const WIDTH = 2;
/** Each model pixel is 4x4 samples, as training drew 4x larger and shrank. */
const SUPER = 4;

/** The model from export.py's two files: per layer, float32 scales, float32 biases, then int8 weights. */
export function readModel(spec: ModelSpec, bin: ArrayBuffer): KanjiModel {
  let at = 0;
  const take = <T>(bytes: number, make: (part: ArrayBuffer) => T) => make(bin.slice(at, (at += bytes)));
  const layers = spec.layers.map((layer): Layer => {
    if (layer.kind === "pool") return { kind: "pool" };
    const out = layer.out!;
    const inputs = layer.kind === "conv" ? layer.in! * 9 : layer.in!;
    const weights = {
      out,
      scale: take(4 * out, (part) => new Float32Array(part)),
      bias: take(4 * out, (part) => new Float32Array(part)),
      weight: take(out * inputs, (part) => new Int8Array(part)),
    };
    return layer.kind === "conv" ? { kind: "conv", in: layer.in!, ...weights } : { kind: "dense", in: layer.in!, relu: layer.relu!, ...weights };
  });
  if (at !== bin.byteLength) throw new Error(`model.bin has ${bin.byteLength} bytes, its layers ${at}`);
  return { size: spec.size, margin: spec.margin, chars: [...spec.chars], layers };
}

/**
 * The strokes as the model sees them, as synth.py's draw() makes them: scaled to fill `size - 2 * margin` on their
 * longer side, centred, drawn WIDTH pixels wide with round ends, as 0..1 ink, row by row.
 */
export function toImage(strokes: Stroke[], size: number, margin: number): Float32Array {
  const image = new Float32Array(size * size);
  const points = strokes.flat();
  if (points.length === 0) return image;
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [wide, tall] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const inner = size - 2 * margin;
  const scale = inner / Math.max(wide, tall, 1e-6);
  const [dx, dy] = [margin + (inner - wide * scale) / 2, margin + (inner - tall * scale) / 2];

  // Samples sit on whole coordinates, as PIL draws them; a sample within r of a stroke's line is ink.
  const n = size * SUPER;
  const r = (WIDTH * SUPER) / 2;
  const ink = new Uint8Array(n * n);
  for (const stroke of strokes) {
    const p = stroke.map(([x, y]) => [((x - left) * scale + dx) * SUPER, ((y - top) * scale + dy) * SUPER] as const);
    for (let i = 0; i < Math.max(1, p.length - 1); i++) {
      const [ax, ay] = p[i]!;
      const [bx, by] = p[i + 1] ?? p[i]!;
      const [ux, uy] = [bx - ax, by - ay];
      const length = ux * ux + uy * uy;
      for (let y = Math.max(0, Math.floor(Math.min(ay, by) - r)); y <= Math.min(n - 1, Math.ceil(Math.max(ay, by) + r)); y++) {
        for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - r)); x <= Math.min(n - 1, Math.ceil(Math.max(ax, bx) + r)); x++) {
          const t = length ? Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy) / length)) : 0;
          const [ex, ey] = [ax + t * ux - x, ay + t * uy - y];
          if (ex * ex + ey * ey <= r * r) ink[y * n + x] = 1;
        }
      }
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) image[Math.floor(y / SUPER) * size + Math.floor(x / SUPER)]! += ink[y * n + x]! / (SUPER * SUPER);
  return image;
}

/** The model's score for each of its characters, for one image from toImage(). */
export function scores(model: KanjiModel, image: Float32Array): Float32Array {
  let x = image;
  let channels = 1;
  let side = model.size;
  for (const layer of model.layers) {
    if (layer.kind === "conv") x = conv(x, channels, side, layer);
    else if (layer.kind === "pool") x = pool(x, channels, side);
    else x = dense(x, layer);
    if (layer.kind === "pool") side >>= 1;
    else channels = layer.out;
  }
  return x;
}

/** The `count` best characters, best first. */
export function best(model: KanjiModel, strokes: Stroke[], count: number): string[] {
  const all = scores(model, toImage(strokes, model.size, model.margin));
  return [...all.keys()]
    .sort((a, b) => all[b]! - all[a]!)
    .slice(0, count)
    .map((i) => model.chars[i]!);
}

/** A 3x3 convolution (padded) + ReLU, as dot products over each position's 3x3 inputs, 4 outputs at a time. */
function conv(input: Float32Array, channels: number, side: number, { out, scale, bias, weight }: Weights): Float32Array {
  const positions = side * side;
  const k = channels * 9;
  const columns = new Float32Array(positions * k);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const row = (y * side + x) * k;
      for (let c = 0; c < channels; c++) {
        for (let ky = 0; ky < 3; ky++) {
          const yy = y + ky - 1;
          if (yy < 0 || yy >= side) continue;
          for (let kx = 0; kx < 3; kx++) {
            const xx = x + kx - 1;
            if (xx >= 0 && xx < side) columns[row + c * 9 + ky * 3 + kx] = input[(c * side + yy) * side + xx]!;
          }
        }
      }
    }
  }
  const result = new Float32Array(out * positions);
  for (let o = 0; o < out; o += 4) {
    const [w0, w1, w2, w3] = [o * k, (o + 1) * k, (o + 2) * k, (o + 3) * k];
    for (let p = 0; p < positions; p++) {
      const row = p * k;
      let [a, b, c, d] = [0, 0, 0, 0];
      for (let i = 0; i < k; i++) {
        const v = columns[row + i]!;
        a += weight[w0 + i]! * v;
        b += weight[w1 + i]! * v;
        c += weight[w2 + i]! * v;
        d += weight[w3 + i]! * v;
      }
      result[o * positions + p] = Math.max(0, a * scale[o]! + bias[o]!);
      result[(o + 1) * positions + p] = Math.max(0, b * scale[o + 1]! + bias[o + 1]!);
      result[(o + 2) * positions + p] = Math.max(0, c * scale[o + 2]! + bias[o + 2]!);
      result[(o + 3) * positions + p] = Math.max(0, d * scale[o + 3]! + bias[o + 3]!);
    }
  }
  return result;
}

function pool(input: Float32Array, channels: number, side: number): Float32Array {
  const half = side >> 1;
  const result = new Float32Array(channels * half * half);
  for (let c = 0; c < channels; c++) {
    for (let y = 0; y < half; y++) {
      for (let x = 0; x < half; x++) {
        const i = (c * side + 2 * y) * side + 2 * x;
        result[(c * half + y) * half + x] = Math.max(input[i]!, input[i + 1]!, input[i + side]!, input[i + side + 1]!);
      }
    }
  }
  return result;
}

function dense(input: Float32Array, { out, scale, bias, weight, relu }: Weights & { relu: boolean }): Float32Array {
  const result = new Float32Array(out);
  const k = input.length;
  for (let o = 0; o < out; o++) {
    let sum = 0;
    for (let i = 0; i < k; i++) sum += weight[o * k + i]! * input[i]!;
    const value = sum * scale[o]! + bias[o]!;
    result[o] = relu ? Math.max(0, value) : value;
  }
  return result;
}
