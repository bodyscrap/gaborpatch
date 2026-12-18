import assert from "node:assert/strict";
import test from "node:test";
import {
  createLevelSave,
  getClearStreak,
  parseLevelSaves,
  recordLevelClear,
} from "../src/game/levelUp.ts";

const createSave = () => createLevelSave("save-1", "テスト", 45, 100);
const clear = (save, seconds = 120) => recordLevelClear(save, seconds, 200);
const clearThreeTimes = (save) => clear(clear(clear(save)));

test("new saves begin at 4x4 with the initial type range", () => {
  assert.deepEqual(createSave(), {
    id: "save-1",
    name: "テスト",
    course: 45,
    gridSize: 4,
    minTypePercent: 10,
    maxTypePercent: 15,
    streak: 0,
    clearCount: 0,
    master: false,
    createdAt: 100,
    updatedAt: 100,
  });
});

test("three clears within three minutes slide both percentage bounds upward", () => {
  const save = clearThreeTimes(createSave());
  assert.equal(save.minTypePercent, 15);
  assert.equal(save.maxTypePercent, 20);
  assert.equal(save.streak, 0);
  assert.equal(save.clearCount, 3);
});

test("a clear over three minutes resets the consecutive clear streak", () => {
  const streak = clear(clear(createSave()));
  assert.equal(clear(streak, 180.1).streak, 0);
  assert.equal(clear(streak, 180).minTypePercent, 15);
});

test("the streak earned by a clear is reported before a level-up resets it", () => {
  const twoClears = clear(clear(createSave()));
  assert.equal(getClearStreak(twoClears, 180), 3);
  assert.equal(clear(twoClears, 180).streak, 0);
  assert.equal(getClearStreak(twoClears, 180.1), 0);
  assert.equal(getClearStreak({ ...twoClears, master: true }, 60), 0);
});

test("reaching the percentage cap increases N and resets the percentage range", () => {
  const save = {
    ...createSave(),
    minTypePercent: 45,
    maxTypePercent: 50,
    streak: 2,
  };
  const next = clear(save);
  assert.equal(next.gridSize, 5);
  assert.equal(next.minTypePercent, 10);
  assert.equal(next.maxTypePercent, 15);
  assert.equal(next.streak, 0);
});

test("the final 12x12 level marks the save as Master and does not advance further", () => {
  const finalLevel = {
    ...createSave(),
    gridSize: 12,
    minTypePercent: 45,
    maxTypePercent: 50,
    streak: 2,
  };
  const master = clear(finalLevel);
  assert.equal(master.master, true);
  assert.equal(master.gridSize, 12);
  assert.equal(clear(master).master, true);
  assert.equal(clear(master).streak, 0);
});

test("saved data is validated when loaded", () => {
  assert.deepEqual(parseLevelSaves(JSON.stringify([createSave()])), [createSave()]);
  const beforeRateChange = { ...createSave(), minTypePercent: 5, maxTypePercent: 10 };
  assert.deepEqual(parseLevelSaves(JSON.stringify([beforeRateChange])), [beforeRateChange]);
  assert.throws(() => parseLevelSaves(JSON.stringify([{ ...createSave(), gridSize: 3 }])));
});
