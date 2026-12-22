import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { GaborPatch } from "../gabor/GaborPatch";
import { DEFAULT_GABOR_BACKGROUND } from "../gabor/gabor";
import {
  MINIMUM_OCCURRENCES,
  evaluateSelection,
  generateCustomBoard,
  getMaxTypeCount,
  getTypeCountRange,
  pickTypeCount,
  type BoardTile,
  type CustomGameBoard,
  type OrientationStep,
} from "./boardGenerator";
import { MAX_FREQUENCY, MAX_GRID_SIZE, type GameSettings, type QuestionType } from "./settings";
import { getAverageAnswerTimes, type AnswerTimePoint } from "./answerTimes";
import {
  LEVEL_UP_STREAK_TARGET,
  getClearStreak,
  getLevelUpTimeLimitSeconds,
  recordLevelClear,
  type LevelSave,
} from "./levelUp";
import { LevelProgress } from "./LevelProgress";
import { getGameLayout, ANSWER_GAP, SIDE_INFO_WIDTH } from "./gameLayout";
import "./CustomGame.css";

const PATCH_SIZE = 144;
const COUNTDOWN_SECONDS = 3;
const WRONG_FEEDBACK_MS = 1200;
const CORRECT_FEEDBACK_MS = 550;
const DEFAULT_MESSAGE = "盤面から同じパッチをすべて選び、右の参照パッチを押してください。";

interface ProgressPoint {
  seconds: number;
  correctCount: number;
}

interface PenaltyInterval {
  start: number;
  end: number;
  correctCount: number;
}

function useElementSize<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    if (!element) {
      setSize(null);
      return;
    }
    const update = () => {
      // Round down so a fractional box never makes the board overflow it.
      const rect = element.getBoundingClientRect();
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      setSize((current) =>
        current?.width === width && current.height === height ? current : { width, height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return [setElement, size] as const;
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const wholeSeconds = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${minutes}:${String(wholeSeconds).padStart(2, "0")}.${tenths}`;
}

interface ProgressChartProps {
  points: ProgressPoint[];
  penalties: PenaltyInterval[];
  duration: number;
  totalCount: number;
}

function ProgressChart({ points, penalties, duration, totalCount }: ProgressChartProps) {
  const width = 720;
  const height = 380;
  const left = 72;
  const right = 28;
  const top = 24;
  const bottom = 64;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxSeconds = Math.max(0.1, duration);
  const x = (seconds: number) => left + (seconds / maxSeconds) * plotWidth;
  const y = (correctCount: number) =>
    top + plotHeight - (correctCount / totalCount) * plotHeight;
  const firstPoint = points[0] ?? { seconds: 0, correctCount: 0 };
  let path = `M ${x(firstPoint.seconds)} ${y(firstPoint.correctCount)}`;

  for (let index = 1; index < points.length; index++) {
    const current = points[index];
    path += ` H ${x(current.seconds)} V ${y(current.correctCount)}`;
  }

  const xTicks = [0, maxSeconds / 2, maxSeconds];
  const yTicks = [...new Set([0, Math.round(totalCount / 2), totalCount])];

  return (
    <section className="progress-chart-section" aria-labelledby="progress-chart-title">
      <h2 id="progress-chart-title">正解数の推移</h2>
      <svg
        className="progress-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`クリアまで${formatTime(duration)}。横軸は時間、縦軸は正解件数。破線はペナルティによる加算時間。`}
      >
        {yTicks.map((tick) => (
          <g key={`y-${tick}`}>
            <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} className="chart-grid" />
            <text x={left - 12} y={y(tick) + 5} textAnchor="end" className="chart-tick">
              {tick}
            </text>
          </g>
        ))}
        {xTicks.map((tick, index) => (
          <g key={`x-${index}`}>
            <line x1={x(tick)} x2={x(tick)} y1={top} y2={height - bottom} className="chart-grid" />
            <text x={x(tick)} y={height - bottom + 24} textAnchor="middle" className="chart-tick">
              {tick === 0 ? "0" : tick.toFixed(1)}
            </text>
          </g>
        ))}
        <path d={path} className="chart-progress-line" />
        {penalties.map((penalty, index) => (
          <line
            key={index}
            x1={x(penalty.start)}
            x2={x(penalty.end)}
            y1={y(penalty.correctCount)}
            y2={y(penalty.correctCount)}
            className="chart-penalty-line"
          />
        ))}
        {points.map((point, index) => (
          <circle
            key={`${point.correctCount}-${index}`}
            cx={x(point.seconds)}
            cy={y(point.correctCount)}
            r="4"
            className="chart-progress-point"
          />
        ))}
        <text
          x={left + plotWidth / 2}
          y={height - 12}
          textAnchor="middle"
          className="chart-axis-label"
        >
          時間（秒）
        </text>
        <text
          x="18"
          y={top + plotHeight / 2}
          textAnchor="middle"
          transform={`rotate(-90 18 ${top + plotHeight / 2})`}
          className="chart-axis-label"
        >
          正解件数
        </text>
      </svg>
      <div className="chart-legend" aria-label="グラフの凡例">
        <span><i className="legend-progress" aria-hidden="true" />経過時間</span>
        <span><i className="legend-penalty" aria-hidden="true" />ペナルティ加算時間</span>
      </div>
    </section>
  );
}

interface CustomGameProps {
  onOpenDebug: () => void;
  onBack: () => void;
  settings: GameSettings;
  setSettings: Dispatch<SetStateAction<GameSettings | null>>;
}

interface GameScreenProps {
  board: CustomGameBoard;
  gridSize: number;
  questionType: QuestionType;
  penaltyEnabled: boolean;
  penaltySeconds: number;
  showPatchCounts: boolean;
  showAnswerEvaluation: boolean;
  levelSave?: LevelSave;
  levelUpSecondsPerTile?: number;
  levelUpPenaltyPercent?: number;
  onComplete?: (elapsedSeconds: number) => void;
  onNext?: () => void;
  onBack: () => void;
}

export function GameScreen({
  board,
  gridSize,
  questionType,
  penaltyEnabled,
  penaltySeconds,
  showPatchCounts,
  showAnswerEvaluation,
  levelSave,
  levelUpSecondsPerTile,
  levelUpPenaltyPercent,
  onComplete,
  onNext,
  onBack,
}: GameScreenProps) {
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [foundTypeIds, setFoundTypeIds] = useState<Set<number>>(() => new Set());
  const [countdown, setCountdown] = useState<number | null>(COUNTDOWN_SECONDS);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [completedSeconds, setCompletedSeconds] = useState<number | null>(null);
  const [progressPoints, setProgressPoints] = useState<ProgressPoint[]>([
    { seconds: 0, correctCount: 0 },
  ]);
  const [penaltyIntervals, setPenaltyIntervals] = useState<PenaltyInterval[]>([]);
  const [answerTimePoints, setAnswerTimePoints] = useState<AnswerTimePoint[]>([]);
  const [wrongCount, setWrongCount] = useState(0);
  const [wrongTypeId, setWrongTypeId] = useState<number | null>(null);
  const [answerEvaluation, setAnswerEvaluation] = useState<{
    typeId: number;
    missing: number;
    incorrect: number;
  } | null>(null);
  const [autoIndex, setAutoIndex] = useState(0);
  const [message, setMessage] = useState("");
  const startTimeRef = useRef<number | null>(null);
  const totalPenaltyRef = useRef(0);
  const completionReportedRef = useRef(false);
  const wrongFeedbackTimerRef = useRef<number | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const hasSideInfo = showPatchCounts || showAnswerEvaluation;
  const [layoutRef, layoutSize] = useElementSize<HTMLDivElement>();
  const layout = getGameLayout({
    width: layoutSize?.width ?? 0,
    height: layoutSize?.height ?? 0,
    gridSize,
    answerCount: questionType === "auto" ? 1 : board.types.length,
    hasSideInfo,
  });
  const { cellSize } = layout;

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (countdown === 1) {
        startTimeRef.current = performance.now();
        setCountdown(null);
      } else {
        setCountdown((current) => (current === null ? null : current - 1));
      }
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [countdown]);

  useEffect(() => {
    if (countdown !== null || completedSeconds !== null) return;
    const interval = window.setInterval(() => {
      if (startTimeRef.current !== null) {
        setElapsedSeconds(
          (performance.now() - startTimeRef.current) / 1000 + totalPenaltyRef.current,
        );
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [countdown, completedSeconds]);

  useEffect(() => {
    if (completedSeconds === null || !onComplete || completionReportedRef.current) return;
    completionReportedRef.current = true;
    onComplete(completedSeconds);
  }, [completedSeconds, onComplete]);

  useEffect(
    () => () => {
      if (wrongFeedbackTimerRef.current !== null) {
        window.clearTimeout(wrongFeedbackTimerRef.current);
      }
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
      }
    },
    [],
  );

  function toggleTile(tile: BoardTile) {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(tile.tileId)) next.delete(tile.tileId);
      else next.add(tile.tileId);
      return next;
    });
    setMessage("");
  }

  function checkType(typeId: number) {
    if (foundTypeIds.has(typeId)) return;
    const startedAt = startTimeRef.current;
    if (startedAt === null) throw new Error("Cannot check an answer before the game starts");
    const actualElapsedAtAnswer = (performance.now() - startedAt) / 1000;
    const elapsedAtAnswer = actualElapsedAtAnswer + totalPenaltyRef.current;
    const expectedIds = board.tiles
      .filter((tile) => tile.id === typeId)
      .map((tile) => tile.tileId);
    const evaluation = evaluateSelection(expectedIds, selectedIds);
    const isExact = evaluation.missing === 0 && evaluation.incorrect === 0;

    if (!isExact) {
      if (showAnswerEvaluation) setAnswerEvaluation({ typeId, ...evaluation });
      setWrongCount((count) => count + 1);
      if (penaltySeconds > 0) {
        setPenaltyIntervals((previous) => [
          ...previous,
          {
            start: elapsedAtAnswer,
            end: elapsedAtAnswer + penaltySeconds,
            correctCount: foundTypeIds.size,
          },
        ]);
      }
      totalPenaltyRef.current += penaltySeconds;
      setElapsedSeconds(elapsedAtAnswer + penaltySeconds);
      setMessage(
        penaltySeconds > 0
          ? `選択が一致しません。ペナルティ +${penaltySeconds}秒`
          : "選択が一致しません。選択を見直してください。",
      );
      setWrongTypeId(typeId);
      if (wrongFeedbackTimerRef.current !== null) {
        window.clearTimeout(wrongFeedbackTimerRef.current);
      }
      wrongFeedbackTimerRef.current = window.setTimeout(() => {
        setWrongTypeId((current) => (current === typeId ? null : current));
        wrongFeedbackTimerRef.current = null;
      }, WRONG_FEEDBACK_MS);
      return;
    }

    setAnswerEvaluation(null);
    if (wrongFeedbackTimerRef.current !== null) {
      window.clearTimeout(wrongFeedbackTimerRef.current);
      wrongFeedbackTimerRef.current = null;
    }
    setWrongTypeId(null);
    const nextFoundTypeIds = new Set(foundTypeIds).add(typeId);
    const answeredType = board.types.find((type) => type.id === typeId);
    if (!answeredType) throw new Error(`Unknown patch type: ${typeId}`);
    setAnswerTimePoints((previous) => [
      ...previous,
      {
        frequency: answeredType.frequency,
        tileCount: expectedIds.length,
        elapsedSeconds: actualElapsedAtAnswer,
        penaltySeconds: totalPenaltyRef.current,
      },
    ]);
    setFoundTypeIds(nextFoundTypeIds);
    setSelectedIds(new Set());
    setMessage("正解です。次のパッチを探してください。");
    const completedAt = elapsedAtAnswer;
    setElapsedSeconds(completedAt);
    setProgressPoints((previous) => [
      ...previous,
      { seconds: completedAt, correctCount: nextFoundTypeIds.size },
    ]);
    if (nextFoundTypeIds.size === board.types.length) {
      setCompletedSeconds(completedAt);
    } else if (questionType === "auto") {
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        setAutoIndex((current) => current + 1);
        autoAdvanceTimerRef.current = null;
      }, CORRECT_FEEDBACK_MS);
    }
  }

  const isComplete = foundTypeIds.size === board.types.length;
  // levelSave is the save as it was when this game started, so the result reflects this game.
  const clearStreak = levelSave && completedSeconds !== null
    ? getClearStreak(levelSave, completedSeconds, levelUpSecondsPerTile)
    : null;
  const nextLevel = levelSave && completedSeconds !== null && clearStreak === LEVEL_UP_STREAK_TARGET
    ? recordLevelClear(levelSave, completedSeconds, Date.now(), levelUpSecondsPerTile)
    : null;
  const answerTimeAverages = isComplete ? getAverageAnswerTimes(answerTimePoints) : [];
  const levelTimeLimit = levelSave
    ? getLevelUpTimeLimitSeconds(levelSave.gridSize, levelUpSecondsPerTile)
    : null;
  const levelTimeOver = levelTimeLimit !== null && elapsedSeconds > levelTimeLimit;
  const completedTimeOver = levelTimeLimit !== null &&
    completedSeconds !== null &&
    completedSeconds > levelTimeLimit;

  return (
    <main className={`game-page${isComplete ? " game-page-complete" : ""}`}>
      <header className="game-header">
        <div>
          <p className="eyebrow">{levelSave ? "LEVEL UP MODE" : "CUSTOM MODE"}</p>
          <h1>{levelSave ? "レベルアップモード" : "カスタムモード"}</h1>
          {levelSave && (
            <p className="level-status">
              <span>
                {levelSave.gridSize} × {levelSave.gridSize}・パッチレート {levelSave.minTypePercent}〜{levelSave.maxTypePercent}%
              </span>
              <LevelProgress streak={clearStreak ?? levelSave.streak} master={levelSave.master} />
            </p>
          )}
        </div>
        <div className="game-header-actions">
          <output
            className={`timer-display${levelTimeOver ? " overtime" : ""}`}
            aria-label={
              levelTimeLimit === null
                ? "経過時間"
                : levelTimeOver
                  ? `制限時間超過 ${formatTime(elapsedSeconds - levelTimeLimit)}`
                  : `制限時間残り ${formatTime(levelTimeLimit - elapsedSeconds)}`
            }
          >
            {levelTimeLimit === null
              ? formatTime(elapsedSeconds)
              : levelTimeOver
                ? `+${formatTime(elapsedSeconds - levelTimeLimit)}`
                : formatTime(levelTimeLimit - elapsedSeconds)}
          </output>
          <button className="secondary-button" type="button" onClick={onBack}>
            {levelSave ? "セーブデータへ戻る" : "設定に戻る"}
          </button>
        </div>
      </header>

      {countdown !== null ? (
        <section className="countdown-screen" aria-live="assertive">
          <span>ゲーム開始まで</span>
          <strong key={countdown}>{countdown}</strong>
          <p>カウントダウン中は盤面を表示しません</p>
        </section>
      ) : isComplete ? (
        <section className="completion-screen">
          <ProgressChart
            points={progressPoints}
            penalties={penaltyIntervals}
            duration={completedSeconds ?? elapsedSeconds}
            totalCount={board.types.length}
          />
          <div className="completion-details">
            <div className="completion-summary">
              <p className="eyebrow">COMPLETE</p>
              <h2>クリア！</h2>
              <p>タイム: <strong>{formatTime(completedSeconds ?? elapsedSeconds)}</strong></p>
              {levelTimeLimit !== null && (
                <>
                  <p>制限時間: <strong>{formatTime(levelTimeLimit)}</strong></p>
                  {completedTimeOver && (
                    <p className="time-limit-overrun">
                      制限時間超過: +{formatTime((completedSeconds ?? 0) - levelTimeLimit)}
                    </p>
                  )}
                </>
              )}
              {levelSave && clearStreak !== null && (
                <p className="level-status">
                  <span>このゲームの結果</span>
                  <LevelProgress streak={clearStreak} master={levelSave.master} />
                </p>
              )}
              {nextLevel && (
                <div className="level-up-notice" role="status">
                  <span className="level-up-notice-title">
                    {nextLevel.master ? "Master 到達！" : "レベルアップ！"}
                  </span>
                  <span>
                    {nextLevel.master
                      ? "最高レベルをクリアしました。"
                      : `次のレベル: ${nextLevel.gridSize} × ${nextLevel.gridSize}・パッチレート ${nextLevel.minTypePercent}〜${nextLevel.maxTypePercent}%`}
                  </span>
                </div>
              )}
              <dl className="completion-stats">
                <div><dt>誤答回数</dt><dd>{wrongCount}回</dd></div>
                <div>
                  <dt>ペナルティ</dt>
                  <dd>
                    {!penaltyEnabled
                      ? "無効"
                      : levelUpPenaltyPercent === undefined
                        ? `${penaltySeconds}秒 / 回`
                        : `${levelUpPenaltyPercent}%（${penaltySeconds}秒 / 回）`}
                  </dd>
                </div>
                <div>
                  <dt>合計加算時間</dt>
                  <dd>{totalPenaltyRef.current.toLocaleString("ja-JP", { maximumFractionDigits: 10 })}秒</dd>
                </div>
              </dl>
              {onNext && (
                <button className="primary-button next-game-button" type="button" onClick={onNext}>
                  次のゲームへ
                </button>
              )}
            </div>
            <section className="frequency-stats" aria-labelledby="frequency-stats-title">
              <h2 id="frequency-stats-title">周波数ごとの平均解答時間</h2>
              <p>ゲーム開始または直前の正解から今回の正解までの時間とペナルティを、正解したパッチの枚数で割って周波数ごとに集計します。</p>
              <div className="frequency-stats-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">周波数</th>
                      <th scope="col">ペナルティ込み</th>
                      <th scope="col">ペナルティ除く</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: MAX_FREQUENCY - 1 }, (_, index) => {
                      const frequency = index + 2;
                      const average = answerTimeAverages.find((item) => item.frequency === frequency);
                      return (
                        <tr key={frequency}>
                          <th scope="row">{frequency}</th>
                          <td>{average ? `${average.withPenalty.toFixed(2)}秒` : "-"}</td>
                          <td>{average ? `${average.withoutPenalty.toFixed(2)}秒` : "-"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </section>
      ) : (
        <>
          <div className="game-status" aria-live="polite">
            {questionType === "list" && (
              <span>見つけたパッチ: {foundTypeIds.size} / {board.types.length}</span>
            )}
            <span>{message || DEFAULT_MESSAGE}</span>
          </div>

          <div
            className="game-layout"
            ref={layoutRef}
            style={{ visibility: layoutSize ? undefined : "hidden" }}
          >
            <section
              className="game-board"
              aria-label={`${gridSize}×${gridSize} のパッチ盤面`}
              style={{
                width: cellSize * gridSize,
                marginLeft: layout.boardLeft,
                gridTemplateColumns: `repeat(${gridSize}, ${cellSize}px)`,
              }}
            >
              {board.tiles.map((tile, index) => {
                const isSelected = selectedIds.has(tile.tileId);
                return (
                  <button
                    className={`game-tile${isSelected ? " selected" : ""}`}
                    type="button"
                    key={tile.tileId}
                    aria-label={`盤面 ${index + 1} 番`}
                    aria-pressed={isSelected}
                    onClick={() => toggleTile(tile)}
                  >
                    <GaborPatch
                      size={PATCH_SIZE}
                      contrast={1}
                      frequency={tile.frequency}
                      orientation={tile.orientation}
                      background={DEFAULT_GABOR_BACKGROUND}
                      className="game-patch"
                    />
                  </button>
                );
              })}
            </section>

            <aside className="answer-panel">
              <h2>正解パッチ</h2>
              <div
                className={`answer-list${layout.scrolls ? " scrolls" : ""}`}
                style={{
                  width: layout.listWidth,
                  maxHeight: layout.listHeight,
                  gridTemplateRows: `repeat(${layout.rows}, auto)`,
                  gridAutoColumns: layout.itemWidth,
                  columnGap: ANSWER_GAP + (hasSideInfo ? SIDE_INFO_WIDTH : 0),
                }}
              >
                {board.types.map((type, index) => {
                  if (questionType === "auto" && index !== autoIndex) return null;
                  const isFound = foundTypeIds.has(type.id);
                  return (
                    <div className="answer-item" key={type.id}>
                      <button
                        className={`answer-card${isFound ? " found" : ""}${wrongTypeId === type.id ? " wrong" : ""}`}
                        type="button"
                        aria-label={
                          questionType === "auto"
                            ? `正解パッチ${isFound ? "、正解済み" : ""}`
                            : `正解パッチ ${index + 1}${isFound ? "、正解済み" : ""}`
                        }
                        disabled={isFound}
                        style={{ width: cellSize, height: cellSize }}
                        onClick={(event) => {
                          // Keep the result beside this patch visible when the list scrolls.
                          event.currentTarget.parentElement?.scrollIntoView({ block: "nearest" });
                          checkType(type.id);
                        }}
                      >
                        <GaborPatch
                          size={PATCH_SIZE}
                          contrast={1}
                          frequency={type.frequency}
                          orientation={type.orientation}
                          background={DEFAULT_GABOR_BACKGROUND}
                          className="answer-patch"
                        />
                        {(isFound || wrongTypeId === type.id) && (
                          <span
                            className={`answer-mark ${isFound ? "correct" : "wrong"}`}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                      <span className="answer-caption">
                        {isFound ? "正解" : questionType === "auto" ? "パッチ" : `パッチ ${index + 1}`}
                      </span>
                      {hasSideInfo && (
                        <div className="answer-side" style={{ height: cellSize }}>
                          {showPatchCounts && (
                            <span>
                              パッチ数: {board.tiles.filter((tile) => tile.id === type.id).length}枚
                            </span>
                          )}
                          {showAnswerEvaluation && (
                            <div className="answer-evaluation">
                              {answerEvaluation?.typeId === type.id && (
                                <span role="status">
                                  不足: {answerEvaluation.missing}枚
                                  <br />
                                  誤選択: {answerEvaluation.incorrect}枚
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </aside>
          </div>
        </>
      )}
    </main>
  );
}

export function CustomGame({ onOpenDebug, onBack, settings, setSettings }: CustomGameProps) {
  const { maxFrequency, orientationStep, gridSize, minTypePercent, maxTypePercent,
    questionType, penaltyEnabled, penaltySeconds, showPatchCounts, showAnswerEvaluation } = settings;
  const [board, setBoard] = useState<CustomGameBoard | null>(null);

  function updateSettings(change: Partial<GameSettings>) {
    setSettings((current) => current && { ...current, ...change });
  }

  const theoreticalTypeCount = (maxFrequency - 1) * (180 / orientationStep);
  const physicalTypeLimit = Math.floor((gridSize * gridSize) / MINIMUM_OCCURRENCES);
  const maxTypeCount = getMaxTypeCount(
    maxFrequency,
    orientationStep,
    gridSize,
  );
  const typeCountRange = getTypeCountRange(
    gridSize,
    minTypePercent,
    maxTypePercent,
    maxTypeCount,
  );

  function updateMaxFrequency(value: number) {
    if (!Number.isInteger(value) || value < 2 || value > MAX_FREQUENCY) return;
    updateSettings({ maxFrequency: value });
  }

  function updateOrientationStep(value: OrientationStep) {
    updateSettings({ orientationStep: value });
  }

  function updateGridSize(value: number) {
    updateSettings({ gridSize: value });
  }

  function startGame() {
    setBoard(
      generateCustomBoard({
        maxFrequency,
        orientationStep,
        typeCount: pickTypeCount(typeCountRange),
        gridSize,
      }),
    );
  }

  if (board) {
    return (
      <GameScreen
        board={board}
        gridSize={gridSize}
        questionType={questionType}
        penaltyEnabled={penaltyEnabled}
        penaltySeconds={penaltyEnabled ? Number(penaltySeconds) : 0}
        showPatchCounts={showPatchCounts}
        showAnswerEvaluation={showAnswerEvaluation}
        onBack={() => setBoard(null)}
      />
    );
  }

  return (
    <main className="setup-page">
      <header className="game-header">
        <div>
          <p className="eyebrow">GABOR PATCH MATCH</p>
          <h1>カスタムモード</h1>
        </div>
        <div className="game-header-actions">
          <button className="secondary-button" type="button" onClick={onBack}>
            モード選択に戻る
          </button>
          <button className="secondary-button" type="button" onClick={onOpenDebug}>
            パッチ確認
          </button>
        </div>
      </header>

      <section className="setup-card" aria-labelledby="setup-title">
        <h2 id="setup-title">ゲーム設定</h2>
        <form onSubmit={(event) => {
          event.preventDefault();
          startGame();
        }}>
        <div className="setup-fields">
          <label className="setup-field" htmlFor="max-frequency">
            <span>パッチの周波数上限</span>
            <span className="field-control">
              <select
                id="max-frequency"
                value={maxFrequency}
                onChange={(event) => updateMaxFrequency(Number(event.currentTarget.value))}
              >
                {Array.from({ length: MAX_FREQUENCY - 1 }, (_, index) => index + 2).map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
              <span>（周波数 2 から整数刻み）</span>
            </span>
          </label>

          <label className="setup-field" htmlFor="orientation-step">
            <span>パッチ角度の分解能</span>
            <select
              id="orientation-step"
              value={orientationStep}
              onChange={(event) =>
                updateOrientationStep(Number(event.currentTarget.value) as OrientationStep)
              }
            >
              <option value={45}>45°</option>
              <option value={30}>30°</option>
              <option value={15}>15°</option>
            </select>
          </label>

          <label className="setup-field" htmlFor="grid-size">
            <span>分解能 N（N × N マトリックス）</span>
            <select
              id="grid-size"
              value={gridSize}
              onChange={(event) => updateGridSize(Number(event.currentTarget.value))}
            >
              {Array.from({ length: MAX_GRID_SIZE - 3 }, (_, index) => index + 4).map((size) => (
                <option key={size} value={size}>
                  {size} × {size}（{size * size} 枚）
                </option>
              ))}
            </select>
          </label>

          <div className="setup-field">
            <span>パッチレート</span>
            <div className="type-percent-controls">
              <label className="field-control">
                <span>下限</span>
                <select
                  aria-label="パッチレート 下限"
                  value={minTypePercent}
                  onChange={(event) => {
                    const value = Number(event.currentTarget.value);
                    updateSettings({ minTypePercent: value, maxTypePercent: Math.max(maxTypePercent, value) });
                  }}
                >
                  {Array.from({ length: 10 }, (_, index) => (index + 1) * 5).map((value) => (
                    <option key={value} value={value}>{value}%</option>
                  ))}
                </select>
              </label>
              <label className="field-control">
                <span>上限</span>
                <select
                  aria-label="パッチレート 上限"
                  value={maxTypePercent}
                  onChange={(event) => {
                    const value = Number(event.currentTarget.value);
                    updateSettings({ maxTypePercent: value, minTypePercent: Math.min(minTypePercent, value) });
                  }}
                >
                  {Array.from({ length: 10 }, (_, index) => (index + 1) * 5).map((value) => (
                    <option key={value} value={value}>{value}%</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <label className="setup-field" htmlFor="question-type">
            <span>出題タイプ</span>
            <select
              id="question-type"
              value={questionType}
              onChange={(event) =>
                updateSettings({ questionType: event.currentTarget.value === "auto" ? "auto" : "list" })
              }
            >
              <option value="list">リストタイプ</option>
              <option value="auto">オートタイプ</option>
            </select>
          </label>

          <div className="setup-field">
            <span>誤答時ペナルティ</span>
            <div className="penalty-controls">
              <label className="penalty-toggle">
                <input
                  type="checkbox"
                  checked={penaltyEnabled}
                  onChange={(event) => updateSettings({ penaltyEnabled: event.currentTarget.checked })}
                />
                ペナルティを有効にする
              </label>
              <label className="field-control">
                <span>加算秒数</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required={penaltyEnabled}
                  disabled={!penaltyEnabled}
                  value={penaltySeconds}
                  onChange={(event) => updateSettings({ penaltySeconds: event.currentTarget.value })}
                />
                <span>秒</span>
              </label>
            </div>
          </div>

          <div className="setup-field">
            <span>パッチ数の表示</span>
            <label className="penalty-toggle">
              <input
                type="checkbox"
                checked={showPatchCounts}
                onChange={(event) => updateSettings({ showPatchCounts: event.currentTarget.checked })}
              />
              各パッチの枚数を表示する
            </label>
          </div>

          <div className="setup-field">
            <span>解答評価表示</span>
            <label className="penalty-toggle">
              <input
                type="checkbox"
                checked={showAnswerEvaluation}
                onChange={(event) => updateSettings({ showAnswerEvaluation: event.currentTarget.checked })}
              />
              不足・誤選択の枚数を表示する
            </label>
          </div>
        </div>

        <p className="type-capacity">
          種別数上限: 理論 {theoreticalTypeCount} 種・盤面条件 {physicalTypeLimit} 種
          → 最大 {maxTypeCount} 種
          <br />
          出題される種別数: {typeCountRange.min}〜{typeCountRange.max} 種
          （割合を四捨五入し、上限に合わせて調整）
        </p>
        <button className="primary-button" type="submit">
          ゲーム開始
        </button>
        </form>
      </section>
    </main>
  );
}
