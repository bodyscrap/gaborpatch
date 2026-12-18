export interface GaborColor {
  /** 0–255 */
  r: number;
  /** 0–255 */
  g: number;
  /** 0–255 */
  b: number;
  /** 不透明度 (0–1)。0 で完全に透過 */
  a: number;
}

export interface GaborParams {
  /** パッチの一辺 (CSS px) */
  size: number;
  /** コントラスト (0–1)。縞の最も濃い部分の不透明度 */
  contrast: number;
  /** 空間周波数 (パッチ一辺あたりの周期数) */
  frequency: number;
  /** 縞の角度 (度)。0 で縦縞、正の値で時計回り */
  orientation: number;
  /** 背景色。縞はこの上に白と黒の半透明として重なる */
  background: GaborColor;
}

/** 標準の背景 (不透明な中間グレー)。明暗どちらの縞も同じ幅で振れる */
export const DEFAULT_GABOR_BACKGROUND: GaborColor = { r: 128, g: 128, b: 128, a: 1 };

// 固定の減衰窓。内接円の外周で窓が 0 になり、縞が矩形の端で途切れない
const WINDOW_FALLOFF = 12.5;
const WINDOW_EDGE = Math.exp(-WINDOW_FALLOFF / 4);

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * resolution × resolution の RGBA (非乗算アルファ) ピクセル列を生成する。
 * 周波数はパッチ一辺を基準にするため、解像度を変えても見た目は同じになる。
 *
 * 縞は明るい側を白、暗い側を黒の半透明レイヤーとして背景色に重ねる。
 * 中間グレーの上では通常のガボールパッチになり、背景が透過していれば
 * 下に見えている色を中心に明暗が付く。
 *
 * 固定の減衰窓は内接円の縁で 0 になるため、縞は矩形の端で途切れない。
 */
export function createGaborPixels(
  { contrast, frequency, orientation, background }: Omit<GaborParams, "size">,
  resolution: number,
): Uint8ClampedArray<ArrayBuffer> {
  const n = Math.max(1, Math.round(resolution));
  const pixels = new Uint8ClampedArray(n * n * 4);

  const theta = (orientation * Math.PI) / 180;
  const kx = 2 * Math.PI * frequency * Math.cos(theta);
  const ky = 2 * Math.PI * frequency * Math.sin(theta);
  const strength = clamp(contrast, 0, 1);
  const envelopeScale = strength / (1 - WINDOW_EDGE);

  // 背景色 (乗算済みアルファ)
  const backgroundAlpha = clamp(background.a, 0, 1);
  const backgroundR = clamp(background.r, 0, 255) * backgroundAlpha;
  const backgroundG = clamp(background.g, 0, 255) * backgroundAlpha;
  const backgroundB = clamp(background.b, 0, 255) * backgroundAlpha;

  // 中心を原点、一辺を 1 とした座標
  const coords = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    coords[i] = (i + 0.5) / n - 0.5;
  }

  let offset = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const carrier = Math.cos(kx * coords[x] + ky * coords[y]);
      const radiusSquared = coords[x] * coords[x] + coords[y] * coords[y];
      const weight =
        Math.max(0, Math.exp(-WINDOW_FALLOFF * radiusSquared) - WINDOW_EDGE) * envelopeScale;
      const stripeAlpha = weight * Math.abs(carrier);
      const stripe = carrier >= 0 ? 255 * stripeAlpha : 0;

      // 縞を背景色の上に合成する
      const rest = 1 - stripeAlpha;
      const alpha = stripeAlpha + backgroundAlpha * rest;
      const scale = alpha > 0 ? 1 / alpha : 0;
      pixels[offset] = (stripe + backgroundR * rest) * scale;
      pixels[offset + 1] = (stripe + backgroundG * rest) * scale;
      pixels[offset + 2] = (stripe + backgroundB * rest) * scale;
      pixels[offset + 3] = alpha * 255;
      offset += 4;
    }
  }
  return pixels;
}
