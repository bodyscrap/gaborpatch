export const BOARD_GAP = 24;
export const ANSWER_GAP = 8;
export const ANSWER_HEADING_HEIGHT = 32;
export const CAPTION_HEIGHT = 18;
// Space reserved to the right of each reference patch for the patch count and answer evaluation.
export const SIDE_INFO_WIDTH = 96;
const SCROLLBAR_WIDTH = 16;
const HEADING_MIN_WIDTH = 96;
const CAPTION_MIN_WIDTH = 58;

export interface GameLayoutInput {
  width: number;
  height: number;
  gridSize: number;
  answerCount: number;
  hasSideInfo: boolean;
}

export interface GameLayout {
  cellSize: number;
  boardLeft: number;
  itemWidth: number;
  columns: number;
  rows: number;
  listWidth: number;
  listHeight: number;
  scrolls: boolean;
}

// Sizes the board to the available height and centres it horizontally. The reference
// patches use as many columns as fit in the space to the right of the board and scroll
// when that is not enough. The board moves left of centre, and shrinks if it must, only
// when a single column would not fit otherwise.
export function getGameLayout({
  width,
  height,
  gridSize,
  answerCount,
  hasSideInfo,
}: GameLayoutInput): GameLayout {
  const sideWidth = hasSideInfo ? SIDE_INFO_WIDTH : 0;
  const itemWidthFor = (cell: number) => Math.max(cell, CAPTION_MIN_WIDTH);
  const listWidthFor = (cell: number, columns: number) =>
    columns * (itemWidthFor(cell) + sideWidth) + (columns - 1) * ANSWER_GAP;
  const panelWidthFor = (cell: number, columns: number) =>
    Math.max(HEADING_MIN_WIDTH, listWidthFor(cell, columns) + SCROLLBAR_WIDTH);

  let cellSize = Math.max(1, Math.floor(height / gridSize));
  while (cellSize > 1 && cellSize * gridSize + BOARD_GAP + panelWidthFor(cellSize, 1) > width) {
    cellSize--;
  }

  const boardWidth = cellSize * gridSize;
  const boardLeft = Math.max(0, Math.floor(Math.min(
    (width - boardWidth) / 2,
    width - boardWidth - BOARD_GAP - panelWidthFor(cellSize, 1),
  )));
  const panelSpace = width - boardLeft - boardWidth - BOARD_GAP;

  const itemHeight = cellSize + CAPTION_HEIGHT;
  const listHeight = Math.max(itemHeight, height - ANSWER_HEADING_HEIGHT);
  const maxRows = Math.max(1, Math.floor((listHeight + ANSWER_GAP) / (itemHeight + ANSWER_GAP)));
  const neededColumns = Math.max(1, Math.ceil(answerCount / maxRows));
  let columns = 1;
  while (columns < neededColumns && panelWidthFor(cellSize, columns + 1) <= panelSpace) columns++;
  const scrolls = columns < neededColumns;

  return {
    cellSize,
    boardLeft,
    itemWidth: itemWidthFor(cellSize),
    columns,
    rows: Math.max(1, Math.ceil(answerCount / columns)),
    listWidth: listWidthFor(cellSize, columns) + (scrolls ? SCROLLBAR_WIDTH : 0),
    listHeight,
    scrolls,
  };
}
