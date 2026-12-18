import { invoke, isTauri } from "@tauri-apps/api/core";
import { DEFAULT_SETTINGS, parseSettings, type GameSettings } from "./settings";

const STORAGE_KEY = "gaborpatch.gameSettings";

export async function loadSettings(): Promise<GameSettings> {
  const text = isTauri()
    ? await invoke<string | null>("load_game_settings")
    : localStorage.getItem(STORAGE_KEY);
  return text === null ? { ...DEFAULT_SETTINGS } : parseSettings(text);
}

export async function saveSettings(settings: GameSettings): Promise<void> {
  const text = JSON.stringify(settings, null, 2);
  if (isTauri()) {
    await invoke("save_game_settings", { settings: text });
  } else {
    localStorage.setItem(STORAGE_KEY, text);
  }
}
