import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SETTINGS, parseSettings } from "../src/game/settings.ts";

test("settings restore all values, including disabled fractional penalty", () => {
  const settings = { maxFrequency: 3, orientationStep: 15, gridSize: 12,
    minTypePercent: 10, maxTypePercent: 45, questionType: "auto",
    penaltyEnabled: false, penaltySeconds: "0.05", showPatchCounts: true, showAnswerEvaluation: true,
    levelUp: { secondsPerTile: 12, penaltyEnabled: true, penaltyPercent: 35 } };
  assert.deepEqual(parseSettings(JSON.stringify(settings)), settings);
  assert.deepEqual(parseSettings(JSON.stringify(DEFAULT_SETTINGS)), DEFAULT_SETTINGS);
});

test("settings saved before display options existed default both options to off", () => {
  const { showPatchCounts, showAnswerEvaluation, ...previous } = DEFAULT_SETTINGS;
  assert.equal(showPatchCounts, false);
  assert.equal(showAnswerEvaluation, false);
  assert.deepEqual(parseSettings(JSON.stringify(previous)), DEFAULT_SETTINGS);
});

test("settings saved before level-up settings existed use the six-second default", () => {
  const { levelUp, ...previous } = DEFAULT_SETTINGS;
  assert.equal(levelUp.secondsPerTile, 6);
  assert.deepEqual(parseSettings(JSON.stringify(previous)), DEFAULT_SETTINGS);
});

test("level-up settings saved before penalty settings existed use the defaults", () => {
  const previous = {
    ...DEFAULT_SETTINGS,
    levelUp: { secondsPerTile: 8 },
  };
  assert.deepEqual(parseSettings(JSON.stringify(previous)), {
    ...DEFAULT_SETTINGS,
    levelUp: { ...DEFAULT_SETTINGS.levelUp, secondsPerTile: 8 },
  });
});

test("previously saved settings above the new limits are reduced to the new limits", () => {
  const previous = { ...DEFAULT_SETTINGS, maxFrequency: 8, gridSize: 20, questionType: "auto" };
  assert.deepEqual(parseSettings(JSON.stringify(previous)), {
    ...previous, maxFrequency: 7, gridSize: 12,
  });
  assert.equal(parseSettings(JSON.stringify({ ...previous, gridSize: 13 })).gridSize, 12);
});

test("corrupt and out-of-range settings are rejected", () => {
  for (const value of [
    "not json", "null", JSON.stringify({ ...DEFAULT_SETTINGS, gridSize: 21 }),
    JSON.stringify({ ...DEFAULT_SETTINGS, maxFrequency: 9 }),
    JSON.stringify({ ...DEFAULT_SETTINGS, minTypePercent: 30, maxTypePercent: 25 }),
    JSON.stringify({ ...DEFAULT_SETTINGS, orientationStep: 90 }),
    JSON.stringify({ ...DEFAULT_SETTINGS, showPatchCounts: "true" }),
    JSON.stringify({ ...DEFAULT_SETTINGS, showAnswerEvaluation: null }),
    JSON.stringify({ ...DEFAULT_SETTINGS, levelUp: { secondsPerTile: 0 } }),
    JSON.stringify({ ...DEFAULT_SETTINGS, levelUp: { secondsPerTile: 61 } }),
    JSON.stringify({ ...DEFAULT_SETTINGS, levelUp: { secondsPerTile: 1.5 } }),
    JSON.stringify({ ...DEFAULT_SETTINGS, levelUp: { ...DEFAULT_SETTINGS.levelUp, penaltyPercent: -1 } }),
    JSON.stringify({ ...DEFAULT_SETTINGS, levelUp: { ...DEFAULT_SETTINGS.levelUp, penaltyPercent: 101 } }),
    JSON.stringify({ ...DEFAULT_SETTINGS, levelUp: { ...DEFAULT_SETTINGS.levelUp, penaltyEnabled: "yes" } }),
    JSON.stringify({ ...DEFAULT_SETTINGS, levelUp: null }),
  ]) {
    assert.throws(() => parseSettings(value));
  }
});
