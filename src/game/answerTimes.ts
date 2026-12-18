export interface AnswerTimePoint {
  frequency: number;
  elapsedSeconds: number;
  penaltySeconds: number;
}

export function getAverageAnswerTimes(points: AnswerTimePoint[]) {
  const totals = new Map<number, { count: number; elapsed: number; penalty: number }>();
  let previousElapsed = 0;
  let previousPenalty = 0;

  for (const point of points) {
    const total = totals.get(point.frequency) ?? { count: 0, elapsed: 0, penalty: 0 };
    total.count++;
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
      withPenalty: (total.elapsed + total.penalty) / total.count,
      withoutPenalty: total.elapsed / total.count,
    }));
}
