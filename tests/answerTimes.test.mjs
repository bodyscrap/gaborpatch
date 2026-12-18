import assert from "node:assert/strict";
import test from "node:test";
import { getAverageAnswerTimes } from "../src/game/answerTimes.ts";

test("averages successive answer intervals and penalties by answered frequency", () => {
  const points = [
    { frequency: 3, elapsedSeconds: 4, penaltySeconds: 5 },
    { frequency: 2, elapsedSeconds: 10, penaltySeconds: 15 },
    { frequency: 3, elapsedSeconds: 18, penaltySeconds: 15 },
  ];
  assert.deepEqual(getAverageAnswerTimes(points), [
    { frequency: 2, withPenalty: 16, withoutPenalty: 6 },
    { frequency: 3, withPenalty: 8.5, withoutPenalty: 6 },
  ]);
});

test("without penalties both averages match and absent frequencies are omitted", () => {
  assert.deepEqual(getAverageAnswerTimes([
    { frequency: 7, elapsedSeconds: 2.5, penaltySeconds: 0 },
    { frequency: 7, elapsedSeconds: 6, penaltySeconds: 0 },
  ]), [{ frequency: 7, withPenalty: 3, withoutPenalty: 3 }]);
  assert.deepEqual(getAverageAnswerTimes([]), []);
});
