import { useEffect, useRef } from "react";
import { createGaborPixels, type GaborParams } from "./gabor";

interface GaborPatchProps extends GaborParams {
  className?: string;
}

export function GaborPatch({
  size,
  contrast,
  frequency,
  orientation,
  background,
  className,
}: GaborPatchProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { r, g, b, a } = background;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    // 高 DPI 環境でもぼやけないよう、物理ピクセル単位で生成する
    const resolution = Math.max(1, Math.round(size * window.devicePixelRatio));
    canvas.width = resolution;
    canvas.height = resolution;
    const pixels = createGaborPixels(
      { contrast, frequency, orientation, background: { r, g, b, a } },
      resolution,
    );
    context.putImageData(new ImageData(pixels, resolution, resolution), 0, 0);
  }, [size, contrast, frequency, orientation, r, g, b, a]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ width: size, height: size, display: "block" }}
    />
  );
}
