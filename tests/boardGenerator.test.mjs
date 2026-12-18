import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateSelection,
  generateCustomBoard,
  getMaxTypeCount,
  getTypeCountRange,
  pickTypeCount,
} from "../src/game/boardGenerator.ts";

test("selection evaluation counts missing and incorrectly selected tiles separately", () => {
  assert.deepEqual(evaluateSelection([1, 2, 3], new Set([1, 4, 5])), { missing: 2, incorrect: 2 });
  assert.deepEqual(evaluateSelection([1, 2], new Set()), { missing: 2, incorrect: 0 });
  assert.deepEqual(evaluateSelection([1, 2], new Set([1, 2, 3])), { missing: 0, incorrect: 1 });
  assert.deepEqual(evaluateSelection([1, 2], new Set([1, 2])), { missing: 0, incorrect: 0 });
});

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function countsFor(settings, seed = 1) {
  const board = generateCustomBoard(settings, seededRandom(seed));
  const counts = new Map(board.types.map(({ id }) => [id, 0]));
  for (const { id } of board.tiles) {
    assert.ok(counts.has(id));
    counts.set(id, counts.get(id) + 1);
  }
  assert.equal(board.tiles.length, settings.gridSize ** 2);
  assert.equal(counts.size, settings.typeCount);
  return [...counts.values()];
}

const settings = {
  maxFrequency: 10,
  orientationStep: 15,
  gridSize: 4,
  typeCount: 4,
};

test("even and uneven totals can have a two-tile spread", () => {
  assert.deepEqual(countsFor(settings).sort((a, b) => a - b), [3, 4, 4, 5]);
  assert.deepEqual(
    countsFor({ ...settings, gridSize: 5, typeCount: 3 }).sort((a, b) => a - b),
    [7, 9, 9],
  );
});

test("minimum counts and mathematically constrained boards remain valid", () => {
  assert.deepEqual(
    countsFor({ ...settings, gridSize: 2, typeCount: 2 }).sort((a, b) => a - b),
    [2, 2],
  );
  assert.deepEqual(
    countsFor({ ...settings, gridSize: 3, typeCount: 4 })
      .sort((a, b) => a - b),
    [2, 2, 2, 3],
  );
  assert.throws(() => generateCustomBoard({ ...settings, gridSize: 2, typeCount: 3 }), RangeError);
  assert.deepEqual(countsFor({ ...settings, typeCount: 1 }), [16]);
});

test("distribution varies between seeds while respecting bounds", () => {
  const allocations = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const counts = countsFor(settings, seed);
    allocations.add(counts.join(","));
    assert.ok(Math.min(...counts) >= 2);
    assert.equal(Math.max(...counts) - Math.min(...counts), 2);
  }
  assert.ok(allocations.size > 1);
});

test("percentage bounds are rounded and limited to at least one type", () => {
  assert.deepEqual(getTypeCountRange(4, 10, 30, 8), { min: 2, max: 5 });
  assert.deepEqual(getTypeCountRange(2, 5, 5, 2), { min: 1, max: 1 });
  assert.deepEqual(getTypeCountRange(5, 10, 10, 25), { min: 3, max: 3 });
});

test("a minimum type count raises both bounds without exceeding the type limit", () => {
  assert.deepEqual(getTypeCountRange(4, 5, 5, 8, 2), { min: 2, max: 2 });
  assert.deepEqual(getTypeCountRange(4, 5, 30, 8, 2), { min: 2, max: 5 });
  assert.throws(() => getTypeCountRange(4, 5, 5, 1, 2));
});

test("type range respects theoretical and physical limits", () => {
  const theoreticalLimit = getMaxTypeCount(2, 45, 10);
  assert.equal(theoreticalLimit, 4);
  assert.deepEqual(getTypeCountRange(10, 20, 50, theoreticalLimit), { min: 4, max: 4 });
  const physicalLimit = getMaxTypeCount(8, 15, 4);
  assert.equal(physicalLimit, 8);
  assert.deepEqual(getTypeCountRange(4, 10, 50, physicalLimit), { min: 2, max: 8 });
  assert.deepEqual(getTypeCountRange(4, 50, 50, physicalLimit), { min: 8, max: 8 });
  assert.equal(getMaxTypeCount(8, 15, 3), 4);
});

test("random type selection includes both bounds", () => {
  const range = getTypeCountRange(4, 10, 30, 8);
  assert.equal(pickTypeCount(range, () => 0), 2);
  assert.equal(pickTypeCount(range, () => 0.999), 5);
  assert.equal(pickTypeCount({ min: 1, max: 1 }, () => 0.5), 1);
});

test("20 by 20 boards respect the minimum count and available patterns", () => {
  const maxTypeCount = getMaxTypeCount(8, 15, 20);
  assert.equal(maxTypeCount, 84);
  const range = getTypeCountRange(20, 5, 50, maxTypeCount);
  assert.deepEqual(range, { min: 20, max: 84 });
  const counts = countsFor({
    maxFrequency: 8,
    orientationStep: 15,
    gridSize: 20,
    typeCount: range.max,
  });
  assert.ok(Math.min(...counts) >= 2);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 2);
});
