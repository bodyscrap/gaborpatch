import type { OrientationStep } from "./boardGenerator";

export const LEVEL_UP_MAX_GRID_SIZE = 12;
export const LEVEL_UP_START_GRID_SIZE = 4;
export const LEVEL_UP_START_MIN_PERCENT = 25;
export const LEVEL_UP_START_MAX_PERCENT = 30;
export const LEVEL_UP_MIN_TYPE_COUNT = 2;
export const LEVEL_UP_PERCENT_STEP = 5;
export const LEVEL_UP_STREAK_TARGET = 2;
export const LEVEL_UP_MAX_PERCENT = 50;
export const DEFAULT_LEVEL_UP_SECONDS_PER_TILE = 6;
export const MIN_LEVEL_UP_SECONDS_PER_TILE = 1;
export const MAX_LEVEL_UP_SECONDS_PER_TILE = 60;
export const LEGACY_LEVEL_UP_SECONDS_PER_TILE = 5;
export const DEFAULT_LEVEL_UP_PENALTY_ENABLED = true;
export const DEFAULT_LEVEL_UP_PENALTY_PERCENT = 50;
export const MIN_LEVEL_UP_PENALTY_PERCENT = 0;
export const MAX_LEVEL_UP_PENALTY_PERCENT = 100;

export interface PresentedTypeStat {
  frequency: number;
  orientationIndex: number;
  count: number;
}

export interface LevelPlayHistory {
  playedAt: number;
  course: OrientationStep;
  gridSize: number;
  minTypePercent: number;
  maxTypePercent: number;
  presentedTypes?: PresentedTypeStat[];
  secondsPerTile: number;
  penaltyEnabled: boolean;
  penaltyPercent: number;
  elapsedSeconds: number;
}

export interface LevelHistoryPoint {
  history: LevelPlayHistory;
  level: number;
}

type StoredLevelPlayHistory = Omit<
  LevelPlayHistory,
  "secondsPerTile" | "penaltyEnabled" | "penaltyPercent"
> & Partial<Pick<LevelPlayHistory, "secondsPerTile" | "penaltyEnabled" | "penaltyPercent">>;

export interface LevelSave {
  id: string;
  name: string;
  course: OrientationStep;
  gridSize: number;
  minTypePercent: number;
  maxTypePercent: number;
  streak: number;
  clearCount: number;
  history: LevelPlayHistory[];
  master: boolean;
  createdAt: number;
  updatedAt: number;
}

export function getLevelHistoryPoints(history: LevelPlayHistory[]): LevelHistoryPoint[] {
  const levelKey = (play: LevelPlayHistory) =>
    `${play.gridSize}:${play.minTypePercent}:${play.maxTypePercent}`;
  const levels = [...new Map(
    history.map((play) => [levelKey(play), play] as const),
  ).values()].sort((a, b) =>
    a.gridSize - b.gridSize ||
    a.maxTypePercent - b.maxTypePercent ||
    a.minTypePercent - b.minTypePercent,
  );
  const levelByKey = new Map(levels.map((play, index) => [levelKey(play), index + 1]));

  return history
    .map((play) => {
      const level = levelByKey.get(levelKey(play));
      if (level === undefined) throw new Error("プレイ履歴のレベルを計算できません。");
      return { history: play, level };
    })
    .sort((a, b) => a.history.playedAt - b.history.playedAt);
}

type StoredLevelSave = Omit<LevelSave, "history"> & { history?: StoredLevelPlayHistory[] };

export function getLevelUpTimeLimitSeconds(
  gridSize: number,
  secondsPerTile = DEFAULT_LEVEL_UP_SECONDS_PER_TILE,
) {
  return gridSize * gridSize * secondsPerTile;
}

export function getLevelUpPenaltySeconds(secondsPerTile: number, penaltyPercent: number) {
  return secondsPerTile * penaltyPercent / 100;
}

function getGridMaxTypePercent(gridSize: number) {
  if (gridSize <= 6) return LEVEL_UP_MAX_PERCENT;
  if (gridSize <= 8) return 40;
  if (gridSize <= 10) return 35;
  return 30;
}

export function createLevelSave(
  id: string,
  name: string,
  course: OrientationStep,
  gridSize = LEVEL_UP_START_GRID_SIZE,
  now = Date.now(),
): LevelSave {
  const trimmedName = name.trim();
  if (!id || !trimmedName) throw new Error("セーブデータの名前を入力してください。");
  if (
    !Number.isInteger(gridSize) ||
    gridSize < LEVEL_UP_START_GRID_SIZE ||
    gridSize > LEVEL_UP_MAX_GRID_SIZE
  ) {
    throw new RangeError("開始する盤面サイズが正しくありません。");
  }
  return {
    id,
    name: trimmedName,
    course,
    gridSize,
    minTypePercent: LEVEL_UP_START_MIN_PERCENT,
    maxTypePercent: LEVEL_UP_START_MAX_PERCENT,
    streak: 0,
    clearCount: 0,
    history: [],
    master: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function getClearStreak(
  save: LevelSave,
  elapsedSeconds: number,
  secondsPerTile = DEFAULT_LEVEL_UP_SECONDS_PER_TILE,
) {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
    throw new RangeError("クリアタイムが正しくありません。");
  }
  if (save.master || elapsedSeconds > getLevelUpTimeLimitSeconds(save.gridSize, secondsPerTile)) return 0;
  return Math.min(save.streak + 1, LEVEL_UP_STREAK_TARGET);
}

export function recordLevelClear(
  save: LevelSave,
  elapsedSeconds: number,
  now = Date.now(),
  secondsPerTile = DEFAULT_LEVEL_UP_SECONDS_PER_TILE,
  penaltyEnabled = DEFAULT_LEVEL_UP_PENALTY_ENABLED,
  penaltyPercent = DEFAULT_LEVEL_UP_PENALTY_PERCENT,
  presentedTypes?: PresentedTypeStat[],
): LevelSave {
  const streak = getClearStreak(save, elapsedSeconds, secondsPerTile);
  const updated = {
    ...save,
    clearCount: save.clearCount + 1,
    history: [
      ...save.history,
      {
        playedAt: now,
        course: save.course,
        gridSize: save.gridSize,
        minTypePercent: save.minTypePercent,
        maxTypePercent: save.maxTypePercent,
        ...(presentedTypes === undefined ? {} : { presentedTypes }),
        secondsPerTile,
        penaltyEnabled,
        penaltyPercent,
        elapsedSeconds,
      },
    ],
    updatedAt: now,
  };
  if (save.master || streak < LEVEL_UP_STREAK_TARGET) return { ...updated, streak };

  if (save.maxTypePercent < getGridMaxTypePercent(save.gridSize)) {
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
      streak,
    };
  }

  if (save.gridSize < LEVEL_UP_MAX_GRID_SIZE) {
    return {
      ...updated,
      gridSize: save.gridSize + 1,
      minTypePercent: LEVEL_UP_START_MIN_PERCENT,
      maxTypePercent: LEVEL_UP_START_MAX_PERCENT,
      streak,
    };
  }

  return { ...updated, streak, master: true };
}

function isOrientationStep(value: unknown): value is OrientationStep {
  return value === 45 || value === 30 || value === 15;
}

function isPercent(value: unknown): value is number {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    // Saves created when the initial rate was below 20〜25% remain loadable.
    value >= 5 &&
    value <= LEVEL_UP_MAX_PERCENT &&
    value % 5 === 0;
}

function isPresentedTypeStats(
  value: unknown,
  course: OrientationStep,
  gridSize: number,
): value is PresentedTypeStat[] {
  if (!Array.isArray(value) || value.length < LEVEL_UP_MIN_TYPE_COUNT) return false;
  const seen = new Set<string>();
  let totalCount = 0;

  for (const entry of value) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return false;
    const type = entry as Record<string, unknown>;
    if (
      typeof type.frequency !== "number" ||
      !Number.isInteger(type.frequency) ||
      type.frequency < 2 ||
      typeof type.orientationIndex !== "number" ||
      !Number.isInteger(type.orientationIndex) ||
      type.orientationIndex < 0 ||
      type.orientationIndex >= 180 / course ||
      typeof type.count !== "number" ||
      !Number.isInteger(type.count) ||
      type.count < 2
    ) {
      return false;
    }

    const key = `${type.frequency}:${type.orientationIndex}`;
    if (seen.has(key)) return false;
    seen.add(key);
    totalCount += type.count;
  }

  return totalCount === gridSize * gridSize;
}

function isLevelPlayHistory(value: unknown): value is StoredLevelPlayHistory {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const play = value as Record<string, unknown>;
  return (
    typeof play.playedAt === "number" &&
    Number.isFinite(play.playedAt) &&
    isOrientationStep(play.course) &&
    typeof play.gridSize === "number" &&
    Number.isInteger(play.gridSize) &&
    play.gridSize >= LEVEL_UP_START_GRID_SIZE &&
    play.gridSize <= LEVEL_UP_MAX_GRID_SIZE &&
    isPercent(play.minTypePercent) &&
    isPercent(play.maxTypePercent) &&
    play.minTypePercent <= play.maxTypePercent &&
    (play.presentedTypes === undefined ||
      isPresentedTypeStats(play.presentedTypes, play.course, play.gridSize)) &&
    (play.secondsPerTile === undefined ||
      (typeof play.secondsPerTile === "number" &&
        Number.isInteger(play.secondsPerTile) &&
        play.secondsPerTile >= MIN_LEVEL_UP_SECONDS_PER_TILE &&
        play.secondsPerTile <= MAX_LEVEL_UP_SECONDS_PER_TILE)) &&
    (play.penaltyEnabled === undefined || typeof play.penaltyEnabled === "boolean") &&
    (play.penaltyPercent === undefined ||
      (typeof play.penaltyPercent === "number" &&
        Number.isInteger(play.penaltyPercent) &&
        play.penaltyPercent >= MIN_LEVEL_UP_PENALTY_PERCENT &&
        play.penaltyPercent <= MAX_LEVEL_UP_PENALTY_PERCENT)) &&
    typeof play.elapsedSeconds === "number" &&
    Number.isFinite(play.elapsedSeconds) &&
    play.elapsedSeconds >= 0
  );
}

function isLevelSave(value: unknown): value is StoredLevelSave {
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
    save.streak <= LEVEL_UP_STREAK_TARGET &&
    typeof save.clearCount === "number" &&
    Number.isInteger(save.clearCount) &&
    save.clearCount >= 0 &&
    (save.history === undefined ||
      (Array.isArray(save.history) && save.history.every(isLevelPlayHistory))) &&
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
    return {
      ...entry,
      history: (entry.history ?? []).map((play) => ({
        ...play,
        secondsPerTile: play.secondsPerTile ?? LEGACY_LEVEL_UP_SECONDS_PER_TILE,
        penaltyEnabled: play.penaltyEnabled ?? DEFAULT_LEVEL_UP_PENALTY_ENABLED,
        penaltyPercent: play.penaltyPercent ?? DEFAULT_LEVEL_UP_PENALTY_PERCENT,
      })),
    };
  });
}
