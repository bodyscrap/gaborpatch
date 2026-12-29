import assert from "node:assert/strict";
import test from "node:test";
import {
  createLevelSave,
  getClearStreak,
  getLevelHistoryPoints,
  getLevelUpPenaltySeconds,
  getLevelUpTimeLimitSeconds,
  parseLevelSaves,
  recordLevelClear,
} from "../src/game/levelUp.ts";

const createSave = () => createLevelSave("save-1", "テスト", 45, 4, 100);
const clear = (save, seconds = 60) => recordLevelClear(save, seconds, 200);
const clearTwice = (save) => clear(clear(save));

test("new saves begin at 4x4 with the firmer initial type range", () => {
  assert.deepEqual(createSave(), {
    id: "save-1",
    name: "テスト",
    course: 45,
    gridSize: 4,
    minTypePercent: 25,
    maxTypePercent: 30,
    streak: 0,
    clearCount: 0,
    history: [],
    master: false,
    createdAt: 100,
    updatedAt: 100,
  });
});

test("new saves can begin at a chosen grid size", () => {
  const save = createLevelSave("save-1", "テスト", 45, 8, 100);
  assert.equal(save.gridSize, 8);
  assert.equal(save.minTypePercent, 25);
  assert.equal(save.maxTypePercent, 30);
  assert.equal(createLevelSave("save-1", "テスト", 45, 12, 100).gridSize, 12);
  assert.throws(() => createLevelSave("save-1", "テスト", 45, 3, 100), RangeError);
  assert.throws(() => createLevelSave("save-1", "テスト", 45, 13, 100), RangeError);
  assert.throws(() => createLevelSave("save-1", "テスト", 45, 4.5, 100), RangeError);
});

test("two consecutive clears level up and later clears level up once each", () => {
  const firstClear = clear(createSave());
  assert.equal(firstClear.minTypePercent, 25);
  assert.equal(firstClear.streak, 1);

  const save = clear(firstClear);
  assert.equal(save.minTypePercent, 30);
  assert.equal(save.maxTypePercent, 35);
  assert.equal(save.streak, 2);

  const nextLevel = clear(save);
  assert.equal(nextLevel.minTypePercent, 35);
  assert.equal(nextLevel.maxTypePercent, 40);
  assert.equal(nextLevel.streak, 2);
  assert.equal(nextLevel.clearCount, 3);
});

test("the time limit is configurable per tile and an over-limit clear resets the streak", () => {
  assert.equal(getLevelUpTimeLimitSeconds(4), 96);
  assert.equal(getLevelUpTimeLimitSeconds(12), 864);
  assert.equal(getLevelUpTimeLimitSeconds(4, 5), 80);
  assert.equal(getClearStreak(createSave(), 80, 5), 1);
  assert.equal(getClearStreak(createSave(), 80.1, 5), 0);
  assert.equal(getLevelUpPenaltySeconds(6, 50), 3);
  assert.equal(getLevelUpPenaltySeconds(6, 25), 1.5);
  const streak = clearTwice(createSave());
  assert.equal(clear(streak, 96).minTypePercent, 35);
  const overLimit = clear(streak, 96.1);
  assert.equal(overLimit.streak, 0);
  assert.equal(overLimit.minTypePercent, 30);
  const oneAfterLoss = clear(overLimit);
  assert.equal(oneAfterLoss.minTypePercent, 30);
  assert.equal(oneAfterLoss.streak, 1);
  assert.equal(clear(oneAfterLoss).minTypePercent, 35);
});

test("the streak earned by a clear is reported before a level-up resets it", () => {
  const twoClears = clearTwice(createSave());
  assert.equal(getClearStreak(twoClears, 96), 2);
  assert.equal(clear(twoClears, 96).streak, 2);
  assert.equal(getClearStreak(twoClears, 96.1), 0);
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
  assert.equal(next.minTypePercent, 25);
  assert.equal(next.maxTypePercent, 30);
  assert.equal(next.streak, 2);
});

test("percentage caps taper on larger boards and legacy saves advance at the next clear", () => {
  const cases = [
    { gridSize: 7, minTypePercent: 35, maxTypePercent: 40, expectedGridSize: 8 },
    { gridSize: 9, minTypePercent: 30, maxTypePercent: 35, expectedGridSize: 10 },
    { gridSize: 11, minTypePercent: 25, maxTypePercent: 30, expectedGridSize: 12 },
    { gridSize: 9, minTypePercent: 45, maxTypePercent: 50, expectedGridSize: 10 },
  ];

  for (const { gridSize, minTypePercent, maxTypePercent, expectedGridSize } of cases) {
    const next = clear({
      ...createSave(),
      gridSize,
      minTypePercent,
      maxTypePercent,
      streak: 2,
    });
    assert.equal(next.gridSize, expectedGridSize);
    assert.equal(next.minTypePercent, 25);
    assert.equal(next.maxTypePercent, 30);
  }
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
  const progressionReadySave = { ...createSave(), streak: 2 };
  assert.deepEqual(
    parseLevelSaves(JSON.stringify([progressionReadySave])),
    [progressionReadySave],
  );
  const secondSave = createLevelSave("save-2", "もう一人", 30, 6, 101);
  assert.deepEqual(
    parseLevelSaves(JSON.stringify([createSave(), secondSave])),
    [createSave(), secondSave],
  );
  const legacySave = { ...createSave() };
  delete legacySave.history;
  assert.deepEqual(parseLevelSaves(JSON.stringify([legacySave])), [{ ...legacySave, history: [] }]);
  const legacyHistorySave = {
    ...createSave(),
    history: [{
      playedAt: 200,
      course: 45,
      gridSize: 4,
      minTypePercent: 10,
      maxTypePercent: 15,
      elapsedSeconds: 42.5,
    }],
  };
  assert.deepEqual(parseLevelSaves(JSON.stringify([legacyHistorySave]))[0].history, [{
    ...legacyHistorySave.history[0],
    secondsPerTile: 5,
    penaltyEnabled: true,
    penaltyPercent: 50,
  }]);
  for (const [minTypePercent, maxTypePercent] of [[5, 10], [10, 15]]) {
    const beforeRateChange = { ...createSave(), minTypePercent, maxTypePercent };
    assert.deepEqual(parseLevelSaves(JSON.stringify([beforeRateChange])), [beforeRateChange]);
  }
  assert.throws(() => parseLevelSaves(JSON.stringify([{ ...createSave(), gridSize: 3 }])));
  assert.throws(() => parseLevelSaves(JSON.stringify([{
    ...createSave(),
    history: [{ playedAt: 200, course: 45, gridSize: 4, minTypePercent: 10, maxTypePercent: 15, elapsedSeconds: -1 }],
  }])));
});

test("each clear appends a snapshot of the completed level and elapsed time", () => {
  const presentedTypes = [
    { frequency: 2, orientationIndex: 0, count: 8 },
    { frequency: 4, orientationIndex: 3, count: 8 },
  ];
  const save = recordLevelClear(createSave(), 42.5, 200, 5, false, 75, presentedTypes);
  assert.deepEqual(save.history, [{
    playedAt: 200,
    course: 45,
    gridSize: 4,
    minTypePercent: 25,
    maxTypePercent: 30,
    presentedTypes,
    secondsPerTile: 5,
    penaltyEnabled: false,
    penaltyPercent: 75,
    elapsedSeconds: 42.5,
  }]);
  assert.deepEqual(
    parseLevelSaves(JSON.stringify([save]))[0].history[0].presentedTypes,
    presentedTypes,
  );
});

test("saved presented types validate orientation indexes and tile totals", () => {
  const history = {
    playedAt: 200,
    course: 45,
    gridSize: 4,
    minTypePercent: 25,
    maxTypePercent: 30,
    elapsedSeconds: 42.5,
    presentedTypes: [
      { frequency: 2, orientationIndex: 0, count: 8 },
      { frequency: 4, orientationIndex: 3, count: 8 },
    ],
  };
  assert.deepEqual(
    parseLevelSaves(JSON.stringify([{ ...createSave(), history: [history] }]))[0]
      .history[0].presentedTypes,
    history.presentedTypes,
  );
  assert.throws(() => parseLevelSaves(JSON.stringify([{
    ...createSave(),
    history: [{ ...history, presentedTypes: [{ ...history.presentedTypes[0], orientationIndex: 4 }] }],
  }])));
  assert.throws(() => parseLevelSaves(JSON.stringify([{
    ...createSave(),
    history: [{
      ...history,
      presentedTypes: [
        { ...history.presentedTypes[0], count: 7 },
        history.presentedTypes[1],
      ],
    }],
  }])));
});

test("level history points are chronological and assign higher levels to harder settings", () => {
  const first = clear(createSave(), 42);
  const second = recordLevelClear({
    ...first,
    minTypePercent: 30,
    maxTypePercent: 35,
  }, 50, 300);
  const points = getLevelHistoryPoints([
    second.history[1],
    first.history[0],
  ]);
  assert.deepEqual(points.map(({ history, level }) => [history.playedAt, level]), [
    [200, 1],
    [300, 2],
  ]);
});
