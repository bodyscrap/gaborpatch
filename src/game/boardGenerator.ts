export type OrientationStep = 45 | 30 | 15;

export const MINIMUM_OCCURRENCES = 2;

export interface PatchType {
  id: number;
  frequency: number;
  orientation: number;
}

export interface BoardTile extends PatchType {
  tileId: number;
}

export interface CustomGameSettings {
  maxFrequency: number;
  orientationStep: OrientationStep;
  typeCount: number;
  gridSize: number;
}

export interface CustomGameBoard {
  types: PatchType[];
  tiles: BoardTile[];
}

export function evaluateSelection(expectedIds: readonly number[], selectedIds: ReadonlySet<number>) {
  const matchedCount = expectedIds.filter((id) => selectedIds.has(id)).length;
  return {
    missing: expectedIds.length - matchedCount,
    incorrect: selectedIds.size - matchedCount,
  };
}

export function getMaxTypeCount(
  maxFrequency: number,
  orientationStep: OrientationStep,
  gridSize: number,
) {
  const frequencyCount = Math.max(0, Math.floor(maxFrequency) - 1);
  const orientationCount = 180 / orientationStep;
  const physicalTypeLimit = Math.floor((gridSize * gridSize) / MINIMUM_OCCURRENCES);
  return Math.min(frequencyCount * orientationCount, physicalTypeLimit);
}

export function getTypeCountRange(
  gridSize: number,
  minPercent: number,
  maxPercent: number,
  maxTypeCount: number,
  minTypeCount = 1,
) {
  const isValidPercent = (value: number) =>
    Number.isInteger(value) && value >= 5 && value <= 50 && value % 5 === 0;
  if (
    !Number.isInteger(gridSize) || gridSize < 1 ||
    !Number.isInteger(minTypeCount) || minTypeCount < 1 ||
    !Number.isInteger(maxTypeCount) || maxTypeCount < minTypeCount ||
    !isValidPercent(minPercent) || !isValidPercent(maxPercent) || minPercent > maxPercent
  ) {
    throw new RangeError("Invalid patch type percentage range");
  }

  const toCount = (percent: number) =>
    Math.min(maxTypeCount, Math.max(minTypeCount, Math.round((gridSize * gridSize * percent) / 100)));
  return { min: toCount(minPercent), max: toCount(maxPercent) };
}

export function pickTypeCount(
  range: { min: number; max: number },
  random: () => number = Math.random,
) {
  return range.min + Math.floor(random() * (range.max - range.min + 1));
}

function shuffle<T>(items: T[], random: () => number) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function generateCustomBoard(
  settings: CustomGameSettings,
  random: () => number = Math.random,
): CustomGameBoard {
  const { maxFrequency, orientationStep, typeCount, gridSize } = settings;
  const maxTypeCount = getMaxTypeCount(
    maxFrequency,
    orientationStep,
    gridSize,
  );
  if (!Number.isInteger(typeCount) || typeCount < 1 || typeCount > maxTypeCount) {
    throw new RangeError(`typeCount must be between 1 and ${maxTypeCount}`);
  }

  const pool: PatchType[] = [];

  for (let frequency = 2; frequency <= maxFrequency; frequency++) {
    for (let orientation = 0; orientation < 180; orientation += orientationStep) {
      pool.push({ id: pool.length, frequency, orientation });
    }
  }

  const types = shuffle(pool, random).slice(0, typeCount);
  const tileCount = gridSize * gridSize;
  const baseCount = Math.floor(tileCount / typeCount);
  const extraCount = tileCount % typeCount;
  const extraTypeIds = new Set(
    shuffle(types.map(({ id }) => id), random).slice(0, extraCount),
  );
  const counts = types.map((type) => baseCount + Number(extraTypeIds.has(type.id)));
  const pairs: [number, number][] = [];
  for (let i = 0; i < counts.length; i++) {
    for (let j = i + 1; j < counts.length; j++) {
      if (counts[i] === counts[j] && counts[i] > MINIMUM_OCCURRENCES) {
        pairs.push([i, j]);
      }
    }
  }
  if (pairs.length > 0) {
    const pair = pairs[Math.floor(random() * pairs.length)];
    const direction = Math.floor(random() * 2);
    counts[pair[direction]]--;
    counts[pair[1 - direction]]++;
  }
  const tiles: BoardTile[] = [];

  for (const [index, type] of types.entries()) {
    for (let i = 0; i < counts[index]; i++) {
      tiles.push({ ...type, tileId: tiles.length });
    }
  }

  return { types, tiles: shuffle(tiles, random) };
}
