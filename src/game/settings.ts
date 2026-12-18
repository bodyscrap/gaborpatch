import type { OrientationStep } from "./boardGenerator";
import {
  DEFAULT_LEVEL_UP_PENALTY_ENABLED,
  DEFAULT_LEVEL_UP_PENALTY_PERCENT,
  DEFAULT_LEVEL_UP_SECONDS_PER_TILE,
  MAX_LEVEL_UP_PENALTY_PERCENT,
  MAX_LEVEL_UP_SECONDS_PER_TILE,
  MIN_LEVEL_UP_PENALTY_PERCENT,
  MIN_LEVEL_UP_SECONDS_PER_TILE,
} from "./levelUp.ts";

export type QuestionType = "list" | "auto";

export interface LevelUpModeSettings {
  secondsPerTile: number;
  penaltyEnabled: boolean;
  penaltyPercent: number;
}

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
  levelUp: LevelUpModeSettings;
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
  levelUp: {
    secondsPerTile: DEFAULT_LEVEL_UP_SECONDS_PER_TILE,
    penaltyEnabled: DEFAULT_LEVEL_UP_PENALTY_ENABLED,
    penaltyPercent: DEFAULT_LEVEL_UP_PENALTY_PERCENT,
  },
};

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function parseLevelUpModeSettings(value: unknown): LevelUpModeSettings | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const settings = value as Record<string, unknown>;
  const secondsPerTile = settings.secondsPerTile === undefined
    ? DEFAULT_LEVEL_UP_SECONDS_PER_TILE
    : settings.secondsPerTile;
  const penaltyEnabled = settings.penaltyEnabled === undefined
    ? DEFAULT_LEVEL_UP_PENALTY_ENABLED
    : settings.penaltyEnabled;
  const penaltyPercent = settings.penaltyPercent === undefined
    ? DEFAULT_LEVEL_UP_PENALTY_PERCENT
    : settings.penaltyPercent;
  if (
    !isIntegerInRange(secondsPerTile, MIN_LEVEL_UP_SECONDS_PER_TILE, MAX_LEVEL_UP_SECONDS_PER_TILE) ||
    typeof penaltyEnabled !== "boolean" ||
    !isIntegerInRange(
      penaltyPercent,
      MIN_LEVEL_UP_PENALTY_PERCENT,
      MAX_LEVEL_UP_PENALTY_PERCENT,
    )
  ) {
    return null;
  }
  return { secondsPerTile, penaltyEnabled, penaltyPercent };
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
  const levelUp = parseLevelUpModeSettings(
    settings.levelUp === undefined ? DEFAULT_SETTINGS.levelUp : settings.levelUp,
  );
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
    typeof showAnswerEvaluation !== "boolean" ||
    levelUp === null
  ) {
    throw new Error("設定ファイルの値が正しくありません。");
  }
  return { maxFrequency: Math.min(maxFrequency, MAX_FREQUENCY), orientationStep,
    gridSize: Math.min(gridSize, MAX_GRID_SIZE), minTypePercent, maxTypePercent,
    questionType, penaltyEnabled, penaltySeconds, showPatchCounts, showAnswerEvaluation,
    levelUp };
}
