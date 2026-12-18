import { parseLevelSaves, type LevelSave } from "./levelUp";

const STORAGE_KEY = "gaborpatch.levelUpSaves";

export function loadLevelSaves(): LevelSave[] {
  const text = localStorage.getItem(STORAGE_KEY);
  return text === null ? [] : parseLevelSaves(text);
}

export function saveLevelSaves(saves: LevelSave[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saves, null, 2));
}
