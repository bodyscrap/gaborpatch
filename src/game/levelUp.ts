import type { OrientationStep } from "./boardGenerator";

export const LEVEL_UP_MAX_GRID_SIZE = 12;
export const LEVEL_UP_START_GRID_SIZE = 4;
export const LEVEL_UP_START_MIN_PERCENT = 10;
export const LEVEL_UP_START_MAX_PERCENT = 15;
export const LEVEL_UP_MIN_TYPE_COUNT = 2;
export const LEVEL_UP_PERCENT_STEP = 5;
export const LEVEL_UP_STREAK_TARGET = 3;
export const LEVEL_UP_CLEAR_TIME_LIMIT_SECONDS = 180;
export const LEVEL_UP_MAX_PERCENT = 50;

export interface LevelSave {
  id: string;
  name: string;
  course: OrientationStep;
  gridSize: number;
  minTypePercent: number;
  maxTypePercent: number;
  streak: number;
  clearCount: number;
  master: boolean;
  createdAt: number;
  updatedAt: number;
}

export function createLevelSave(
  id: string,
  name: string,
  course: OrientationStep,
  now = Date.now(),
): LevelSave {
  const trimmedName = name.trim();
  if (!id || !trimmedName) throw new Error("セーブデータの名前を入力してください。");
  return {
    id,
    name: trimmedName,
    course,
    gridSize: LEVEL_UP_START_GRID_SIZE,
    minTypePercent: LEVEL_UP_START_MIN_PERCENT,
    maxTypePercent: LEVEL_UP_START_MAX_PERCENT,
    streak: 0,
    clearCount: 0,
    master: false,
    createdAt: now,
    updatedAt: now,
  };
}

// Streak earned by this clear, before a level-up resets the saved streak.
export function getClearStreak(save: LevelSave, elapsedSeconds: number) {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
    throw new RangeError("クリアタイムが正しくありません。");
  }
  if (save.master || elapsedSeconds > LEVEL_UP_CLEAR_TIME_LIMIT_SECONDS) return 0;
  return save.streak + 1;
}

export function recordLevelClear(
  save: LevelSave,
  elapsedSeconds: number,
  now = Date.now(),
): LevelSave {
  const streak = getClearStreak(save, elapsedSeconds);
  const updated = { ...save, clearCount: save.clearCount + 1, updatedAt: now };
  if (save.master || streak < LEVEL_UP_STREAK_TARGET) return { ...updated, streak };

  if (save.maxTypePercent < LEVEL_UP_MAX_PERCENT) {
    return {
      ...updated,
      minTypePercent: Math.min(
        LEVEL_UP_MAX_PERCENT,
        save.minTypePercent + LEVEL_UP_PERCENT_STEP,
      ),
      maxTypePercent: Math.min(
        LEVEL_UP_MAX_PERCENT,
        save.maxTypePercent + LEVEL_UP_PERCENT_STEP,
      ),
      streak: 0,
    };
  }

  if (save.gridSize < LEVEL_UP_MAX_GRID_SIZE) {
    return {
      ...updated,
      gridSize: save.gridSize + 1,
      minTypePercent: LEVEL_UP_START_MIN_PERCENT,
      maxTypePercent: LEVEL_UP_START_MAX_PERCENT,
      streak: 0,
    };
  }

  return { ...updated, streak: 0, master: true };
}

function isOrientationStep(value: unknown): value is OrientationStep {
  return value === 45 || value === 30 || value === 15;
}

function isPercent(value: unknown): value is number {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    // Saves created when the initial rate was 5〜10% remain loadable.
    value >= 5 &&
    value <= LEVEL_UP_MAX_PERCENT &&
    value % 5 === 0;
}

function isLevelSave(value: unknown): value is LevelSave {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const save = value as Record<string, unknown>;
  return (
    typeof save.id === "string" && Boolean(save.id) &&
    typeof save.name === "string" && Boolean(save.name.trim()) &&
    isOrientationStep(save.course) &&
    typeof save.gridSize === "number" &&
    Number.isInteger(save.gridSize) &&
    save.gridSize >= LEVEL_UP_START_GRID_SIZE &&
    save.gridSize <= LEVEL_UP_MAX_GRID_SIZE &&
    isPercent(save.minTypePercent) &&
    isPercent(save.maxTypePercent) &&
    save.minTypePercent <= save.maxTypePercent &&
    typeof save.streak === "number" &&
    Number.isInteger(save.streak) &&
    save.streak >= 0 &&
    save.streak < LEVEL_UP_STREAK_TARGET &&
    typeof save.clearCount === "number" &&
    Number.isInteger(save.clearCount) &&
    save.clearCount >= 0 &&
    typeof save.master === "boolean" &&
    typeof save.createdAt === "number" &&
    Number.isFinite(save.createdAt) &&
    typeof save.updatedAt === "number" &&
    Number.isFinite(save.updatedAt)
  );
}

export function parseLevelSaves(text: string): LevelSave[] {
  const value: unknown = JSON.parse(text);
  if (!Array.isArray(value)) throw new Error("セーブデータの形式が正しくありません。");
  return value.map((entry) => {
    if (!isLevelSave(entry)) throw new Error("セーブデータの値が正しくありません。");
    return entry;
  });
}
