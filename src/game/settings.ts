import type { OrientationStep } from "./boardGenerator";

export type QuestionType = "list" | "auto";

export interface GameSettings {
  maxFrequency: number;
  orientationStep: OrientationStep;
  gridSize: number;
  minTypePercent: number;
  maxTypePercent: number;
  questionType: QuestionType;
  penaltyEnabled: boolean;
  penaltySeconds: string;
  showPatchCounts: boolean;
  showAnswerEvaluation: boolean;
}

export const MAX_FREQUENCY = 7;
export const MAX_GRID_SIZE = 12;

export const DEFAULT_SETTINGS: GameSettings = {
  maxFrequency: MAX_FREQUENCY,
  orientationStep: 45,
  gridSize: 4,
  minTypePercent: 25,
  maxTypePercent: 25,
  questionType: "list",
  penaltyEnabled: true,
  penaltySeconds: "5",
  showPatchCounts: false,
  showAnswerEvaluation: false,
};

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function parseSettings(text: string): GameSettings {
  const value: unknown = JSON.parse(text);
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("設定ファイルの形式が正しくありません。");
  }
  const settings = value as Record<string, unknown>;
  const { maxFrequency, orientationStep, gridSize, minTypePercent, maxTypePercent,
    questionType, penaltyEnabled, penaltySeconds,
    showPatchCounts = false, showAnswerEvaluation = false } = settings;
  if (
    !isIntegerInRange(maxFrequency, 2, 8) ||
    (orientationStep !== 45 && orientationStep !== 30 && orientationStep !== 15) ||
    !isIntegerInRange(gridSize, 4, 20) ||
    !isIntegerInRange(minTypePercent, 5, 50) || minTypePercent % 5 !== 0 ||
    !isIntegerInRange(maxTypePercent, 5, 50) || maxTypePercent % 5 !== 0 ||
    minTypePercent > maxTypePercent ||
    (questionType !== "list" && questionType !== "auto") ||
    typeof penaltyEnabled !== "boolean" ||
    typeof penaltySeconds !== "string" ||
    typeof showPatchCounts !== "boolean" ||
    typeof showAnswerEvaluation !== "boolean"
  ) {
    throw new Error("設定ファイルの値が正しくありません。");
  }
  return { maxFrequency: Math.min(maxFrequency, MAX_FREQUENCY), orientationStep,
    gridSize: Math.min(gridSize, MAX_GRID_SIZE), minTypePercent, maxTypePercent,
    questionType, penaltyEnabled, penaltySeconds, showPatchCounts, showAnswerEvaluation };
}
