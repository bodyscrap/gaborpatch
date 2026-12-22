export interface AnswerTimePoint {
  frequency: number;
  tileCount: number;
  elapsedSeconds: number;
  penaltySeconds: number;
}

export function getAverageAnswerTimes(points: AnswerTimePoint[]) {
  const totals = new Map<number, { tileCount: number; elapsed: number; penalty: number }>();
  let previousElapsed = 0;
  let previousPenalty = 0;

  for (const point of points) {
    const total = totals.get(point.frequency) ?? { tileCount: 0, elapsed: 0, penalty: 0 };
    total.tileCount += point.tileCount;
    total.elapsed += point.elapsedSeconds - previousElapsed;
    total.penalty += point.penaltySeconds - previousPenalty;
    totals.set(point.frequency, total);
    previousElapsed = point.elapsedSeconds;
    previousPenalty = point.penaltySeconds;
  }

  return [...totals.entries()]
    .sort(([first], [second]) => first - second)
    .map(([frequency, total]) => ({
      frequency,
      withPenalty: (total.elapsed + total.penalty) / total.tileCount,
      withoutPenalty: total.elapsed / total.tileCount,
    }));
}
