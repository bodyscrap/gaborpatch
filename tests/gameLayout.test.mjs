import assert from "node:assert/strict";
import test from "node:test";
import {
  ANSWER_GAP,
  ANSWER_HEADING_HEIGHT,
  BOARD_GAP,
  CAPTION_HEIGHT,
  getGameLayout,
} from "../src/game/gameLayout.ts";

const base = { width: 2000, height: 500, gridSize: 12, answerCount: 24, hasSideInfo: false };

function listContentHeight(layout) {
  return layout.rows * (layout.cellSize + CAPTION_HEIGHT) + (layout.rows - 1) * ANSWER_GAP;
}

function rightEdge(layout, gridSize) {
  return layout.boardLeft + layout.cellSize * gridSize + BOARD_GAP + layout.listWidth;
}

test("a short list keeps one column beside a centred, full-height board", () => {
  const layout = getGameLayout({ ...base, gridSize: 4, answerCount: 2 });
  assert.equal(layout.cellSize, 125);
  assert.equal(layout.boardLeft, 750);
  assert.equal(layout.columns, 1);
  assert.equal(layout.rows, 2);
  assert.equal(layout.scrolls, false);
});

test("a long list spreads over columns to the right of the centred board", () => {
  for (const hasSideInfo of [false, true]) {
    const layout = getGameLayout({ ...base, hasSideInfo });
    assert.equal(layout.cellSize, 41);
    assert.equal(layout.boardLeft, 754);
    assert.equal(layout.scrolls, false);
    assert.ok(layout.columns > 1);
    assert.ok(layout.rows * layout.columns >= 24);
    assert.ok(ANSWER_HEADING_HEIGHT + listContentHeight(layout) <= 500);
    assert.ok(rightEdge(layout, 12) <= 2000);
  }
});

test("the board stays centred and the list scrolls when the right side is too narrow", () => {
  const layout = getGameLayout({ ...base, width: 1400, answerCount: 72, hasSideInfo: true });
  assert.equal(layout.boardLeft, 454);
  assert.equal(layout.scrolls, true);
  assert.ok(layout.rows * layout.columns >= 72);
  assert.ok(rightEdge(layout, 12) <= 1400);
  assert.ok(listContentHeight(layout) > layout.listHeight);
});

test("the board leaves the centre, then shrinks, only so one answer column still fits", () => {
  const offCentre = getGameLayout({ ...base, width: 700, hasSideInfo: true });
  assert.equal(offCentre.cellSize, 41);
  assert.ok(offCentre.boardLeft < (700 - 41 * 12) / 2);
  assert.equal(offCentre.columns, 1);
  assert.ok(rightEdge(offCentre, 12) <= 700);

  const shrunk = getGameLayout({ ...base, width: 400, height: 900, gridSize: 4, answerCount: 2 });
  assert.equal(shrunk.boardLeft, 0);
  assert.ok(shrunk.cellSize < 225);
  assert.ok(rightEdge(shrunk, 4) <= 400);
});
