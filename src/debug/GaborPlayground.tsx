import { useState } from "react";
import { GaborPatch } from "../gabor/GaborPatch";
import {
  createGaborPixels,
  DEFAULT_GABOR_BACKGROUND,
  type GaborColor,
  type GaborParams,
} from "../gabor/gabor";
import "./GaborPlayground.css";

interface RangeSpec {
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

type NumericParam = Exclude<keyof GaborParams, "background">;

const CONTROLS: (RangeSpec & { key: NumericParam })[] = [
  { key: "size", label: "サイズ", unit: "px", min: 16, max: 1024, step: 1 },
  { key: "contrast", label: "コントラスト", unit: "", min: 0, max: 1, step: 0.01 },
  { key: "frequency", label: "周波数", unit: "周期/パッチ", min: 0.5, max: 64, step: 0.5 },
  { key: "orientation", label: "角度", unit: "°", min: 0, max: 180, step: 1 },
];

const BACKGROUND_ALPHA: RangeSpec = {
  label: "背景の不透明度",
  unit: "",
  min: 0,
  max: 1,
  step: 0.01,
};

const DEFAULT_PARAMS: GaborParams = {
  size: 256,
  contrast: 1,
  frequency: 8,
  orientation: 45,
  background: DEFAULT_GABOR_BACKGROUND,
};

function toHex({ r, g, b }: GaborColor) {
  return "#" + [r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Pick<GaborColor, "r" | "g" | "b"> {
  const value = parseInt(hex.slice(1), 16);
  return { r: value >> 16, g: (value >> 8) & 0xff, b: value & 0xff };
}

// 標準の背景と同じ色にして、初期状態ではパッチの外周が見えないようにする
const STAGE_BACKGROUND = toHex(DEFAULT_GABOR_BACKGROUND);

interface ParamControlProps {
  id: string;
  spec: RangeSpec;
  value: number;
  onChange: (value: number) => void;
}

function ParamControl({ id, spec, value, onChange }: ParamControlProps) {
  // 入力途中の文字列。範囲外や空欄の間は値を確定させず、フォーカスが外れたら丸める
  const [draft, setDraft] = useState<string | null>(null);
  const { label, unit, min, max, step } = spec;

  function handleDraft(text: string) {
    setDraft(text);
    const parsed = Number(text);
    if (text.trim() !== "" && parsed >= min && parsed <= max) onChange(parsed);
  }

  function commitDraft() {
    const parsed = Number(draft);
    if (draft !== null && draft.trim() !== "" && Number.isFinite(parsed)) {
      onChange(Math.min(max, Math.max(min, parsed)));
    }
    setDraft(null);
  }

  return (
    <div className="param">
      <label htmlFor={id}>
        {label}
        {unit && <span className="param-unit">{unit}</span>}
      </label>
      <div className="param-inputs">
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
        />
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          step={step}
          value={draft ?? value}
          onChange={(e) => handleDraft(e.currentTarget.value)}
          onBlur={commitDraft}
        />
      </div>
    </div>
  );
}

interface GaborPlaygroundProps {
  onBack?: () => void;
}

export function GaborPlayground({ onBack }: GaborPlaygroundProps) {
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [showFrame, setShowFrame] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const backgroundHex = toHex(params.background);

  function updateBackground(change: Partial<GaborColor>) {
    setParams((prev) => ({ ...prev, background: { ...prev.background, ...change } }));
  }

  async function savePatchAsPng() {
    setExporting(true);
    setExportError(null);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = params.size;
      canvas.height = params.size;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("PNG画像を作成できませんでした。");

      const pixels = createGaborPixels(params, params.size);
      context.putImageData(new ImageData(pixels, params.size, params.size), 0, 0);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((image) => {
          if (image) resolve(image);
          else reject(new Error("PNG画像を生成できませんでした。"));
        }, "image/png");
      });

      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = `gabor-patch-size-${params.size}-contrast-${params.contrast}-frequency-${params.frequency}-orientation-${params.orientation}.png`;
        document.body.append(link);
        link.click();
        link.remove();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (error) {
      setExportError(`PNGを保存できませんでした: ${String(error)}`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="playground">
      <aside className="playground-panel">
        <h1>ガボールパッチ確認</h1>
        {onBack && (
          <button type="button" onClick={onBack}>
            ゲーム設定へ戻る
          </button>
        )}
        {CONTROLS.map(({ key, ...spec }) => (
          <ParamControl
            key={key}
            id={`gabor-${key}`}
            spec={spec}
            value={params[key]}
            onChange={(value) => setParams((prev) => ({ ...prev, [key]: value }))}
          />
        ))}
        <div className="param">
          <label htmlFor="gabor-background">背景色</label>
          <div className="param-inputs">
            <input
              id="gabor-background"
              type="color"
              value={backgroundHex}
              onChange={(e) => updateBackground(fromHex(e.currentTarget.value))}
            />
            <code>{backgroundHex}</code>
          </div>
        </div>
        <ParamControl
          id="gabor-background-alpha"
          spec={BACKGROUND_ALPHA}
          value={params.background.a}
          onChange={(a) => updateBackground({ a })}
        />
        <label className="param-toggle">
          <input
            type="checkbox"
            checked={showFrame}
            onChange={(e) => setShowFrame(e.currentTarget.checked)}
          />
          矩形の枠を表示
        </label>
        <button type="button" onClick={() => setParams(DEFAULT_PARAMS)}>
          リセット
        </button>
        <button type="button" onClick={savePatchAsPng} disabled={exporting}>
          {exporting ? "PNGを作成中..." : "PNGとして保存"}
        </button>
        <p className="export-note">選択したサイズで保存します。背景の透明度も保持されます。</p>
        {exportError && <p className="export-error" role="alert">{exportError}</p>}
      </aside>
      <main className="playground-stage" style={{ background: STAGE_BACKGROUND }}>
        <div className={showFrame ? "playground-patch playground-patch-framed" : "playground-patch"}>
          <GaborPatch {...params} />
        </div>
      </main>
    </div>
  );
}
