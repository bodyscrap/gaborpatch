import { useEffect, useRef, useState } from "react";
import { DEFAULT_GABOR_BACKGROUND } from "../gabor/gabor";
import { GaborPatch } from "../gabor/GaborPatch";
import { evaluateSelection } from "./boardGenerator";
import "./TutorialMode.css";

interface TutorialModeProps {
  onBack: () => void;
}

interface TutorialTile {
  typeId: number;
  frequency: number;
  orientation: number;
}

const TUTORIAL_TYPES = [
  { frequency: 2, orientation: 0 },
  { frequency: 3, orientation: 45 },
  { frequency: 4, orientation: 90 },
  { frequency: 5, orientation: 135 },
];

const TUTORIAL_TILE_TYPES = [0, 1, 2, 3, 1, 0, 3, 2, 2, 3, 0, 1, 3, 2, 1, 0];
const TUTORIAL_TILES: TutorialTile[] = TUTORIAL_TILE_TYPES.map((typeId) => ({
  typeId,
  ...TUTORIAL_TYPES[typeId],
}));
const TUTORIAL_TILE_IDS_BY_TYPE = TUTORIAL_TYPES.map((_, typeId) =>
  TUTORIAL_TILE_TYPES.flatMap((tileTypeId, tileId) => tileTypeId === typeId ? [tileId] : []),
);
const WRONG_FEEDBACK_MS = 1200;

function TutorialPractice() {
  const [practiceType, setPracticeType] = useState<"auto" | "list">("auto");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [activeTypeId, setActiveTypeId] = useState<number | null>(null);
  const [foundTypeIds, setFoundTypeIds] = useState<Set<number>>(() => new Set());
  const [evaluation, setEvaluation] = useState<{
    typeId: number;
    missing: number;
    incorrect: number;
  } | null>(null);
  const [answerFeedback, setAnswerFeedback] = useState<{
    typeId: number;
    correct: boolean;
    key: number;
  } | null>(null);
  const [completed, setCompleted] = useState(false);
  const feedbackKey = useRef(0);
  const boardRef = useRef<HTMLDivElement>(null);
  const [tileSize, setTileSize] = useState(130);
  const targetTypeId = practiceType === "auto" ? 0 : activeTypeId;
  const targetTileIds = targetTypeId === null ? [] : TUTORIAL_TILE_IDS_BY_TYPE[targetTypeId];
  const incorrectTileId = evaluation?.incorrect
    ? TUTORIAL_TILES.findIndex((tile, tileId) =>
      selectedIds.has(tileId) && tile.typeId !== evaluation.typeId,
    )
    : -1;

  useEffect(() => {
    if (answerFeedback === null || answerFeedback.correct) return;
    const key = answerFeedback.key;
    const timeout = window.setTimeout(() => {
      setAnswerFeedback((current) => current?.key === key ? null : current);
    }, WRONG_FEEDBACK_MS);
    return () => window.clearTimeout(timeout);
  }, [answerFeedback]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const updateTileSize = () => setTileSize(board.getBoundingClientRect().width / 4);
    const observer = new ResizeObserver(updateTileSize);
    observer.observe(board);
    updateTileSize();
    return () => observer.disconnect();
  }, []);

  function toggleTile(tileId: number) {
    if (completed) return;
    const tileTypeId = TUTORIAL_TILES[tileId].typeId;
    if (practiceType === "list" && activeTypeId === null) {
      if (foundTypeIds.has(tileTypeId)) return;
      setActiveTypeId(tileTypeId);
    }
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(tileId)) next.delete(tileId);
      else next.add(tileId);
      return next;
    });
    setEvaluation(null);
    setAnswerFeedback(null);
  }

  function checkAnswer(typeId: number) {
    const result = evaluateSelection(TUTORIAL_TILE_IDS_BY_TYPE[typeId], selectedIds);
    const correct = result.missing === 0 && result.incorrect === 0;
    setAnswerFeedback({ typeId, correct, key: ++feedbackKey.current });
    setEvaluation({ typeId, ...result });
    if (correct) {
      if (practiceType === "auto") {
        setCompleted(true);
      } else {
        const nextFoundTypeIds = new Set(foundTypeIds).add(typeId);
        setFoundTypeIds(nextFoundTypeIds);
        setSelectedIds(new Set());
        setActiveTypeId(null);
        setEvaluation(null);
        if (nextFoundTypeIds.size === TUTORIAL_TYPES.length) setCompleted(true);
      }
    }
  }

  function selectPracticeType(nextType: "auto" | "list") {
    setPracticeType(nextType);
    setSelectedIds(new Set());
    setActiveTypeId(null);
    setFoundTypeIds(new Set());
    setEvaluation(null);
    setAnswerFeedback(null);
    setCompleted(false);
  }

  function restart() {
    setSelectedIds(new Set());
    setActiveTypeId(null);
    setFoundTypeIds(new Set());
    setEvaluation(null);
    setAnswerFeedback(null);
    setCompleted(false);
  }

  const instruction = completed
    ? "練習クリア！強調された同種のタイルをすべて選び、対応する正解パッチで判定できました。"
    : incorrectTileId >= 0
      ? `手順：赤い枠のタイル ${incorrectTileId + 1} は別の種類です。もう一度押して選択を解除しましょう。`
      : practiceType === "auto"
        ? "手順 1：黄色く強調された同じ模様のタイルを、順不同ですべて選びます。"
        : activeTypeId === null
          ? foundTypeIds.size === 0
            ? "手順 1：盤面からタイルを1枚選びます。そのタイルと同じ種類がすべて強調されます。"
            : "手順 1：次に答える種類のタイルを盤面から1枚選びます。"
          : `手順 1：選んだタイルと同じ種類をすべて選びます。盤面と正解リストの「パッチ ${activeTypeId + 1}」が強調されています。`;
  const answerPrompt = targetTypeId === null
    ? "まず盤面からタイルを1枚選んでください。"
    : selectedIds.size === 0
      ? "強調されたタイルをすべて選んでください。"
      : `同種の選択: ${targetTileIds.filter((tileId) => selectedIds.has(tileId)).length} / ${targetTileIds.length}枚`;

  return (
    <section className="tutorial-card tutorial-practice" aria-labelledby="tutorial-practice-title">
      <h2 id="tutorial-practice-title">4×4で練習してみよう</h2>
      <p className="tutorial-practice-intro">
        タイル番号は左上から右へ1〜16です。同じ種類のタイルをすべて選び、対応する正解パッチを押して判定します。
      </p>
      <div className="tutorial-practice-modes" role="group" aria-label="練習する出題タイプ">
        <button
          className={`secondary-button${practiceType === "auto" ? " active" : ""}`}
          type="button"
          aria-pressed={practiceType === "auto"}
          onClick={() => selectPracticeType("auto")}
        >
          オートタイプ
        </button>
        <button
          className={`secondary-button${practiceType === "list" ? " active" : ""}`}
          type="button"
          aria-pressed={practiceType === "list"}
          onClick={() => selectPracticeType("list")}
        >
          リストタイプ
        </button>
      </div>
      <p className={`tutorial-instruction${completed ? " complete" : ""}`} aria-live="polite">
        {instruction}
      </p>
      <div className={`tutorial-practice-layout${practiceType === "list" ? " list" : ""}`}>
        <div className="tutorial-board" ref={boardRef} role="group" aria-label="4×4の練習盤面">
          {TUTORIAL_TILES.map((tile, tileId) => {
            const isSelected = selectedIds.has(tileId);
            const isIncorrect = evaluation !== null && isSelected && tile.typeId !== evaluation.typeId;
            const isCandidate = targetTypeId !== null && tile.typeId === targetTypeId;
            const isFound = foundTypeIds.has(tile.typeId);
            return (
              <button
                className={`tutorial-tile${isSelected ? " selected" : ""}${isIncorrect ? " incorrect" : ""}${isCandidate ? " candidate" : ""}${isFound ? " found" : ""}`}
                type="button"
                key={tileId}
                aria-label={`タイル ${tileId + 1}${isSelected ? "、選択中" : ""}${isCandidate ? "、対象と同じ種類" : ""}${isFound ? "、回答済みの種類" : ""}`}
                aria-pressed={isSelected}
                onClick={() => toggleTile(tileId)}
              >
                <GaborPatch
                  size={120}
                  contrast={1}
                  frequency={tile.frequency}
                  orientation={tile.orientation}
                  background={DEFAULT_GABOR_BACKGROUND}
                  className="tutorial-board-patch"
                />
                <span className="tutorial-tile-number">{tileId + 1}</span>
              </button>
            );
          })}
        </div>
        <aside className="tutorial-answer-panel" aria-label="正解パッチと判定">
          <h3>{practiceType === "auto" ? "正解パッチ" : "正解パッチ一覧"}</h3>
          <div className={`tutorial-answer-list${practiceType === "list" ? " list" : ""}`}>
            {TUTORIAL_TYPES.map((type, typeId) => {
              if (practiceType === "auto" && typeId !== 0) return null;
              const isActive = targetTypeId === typeId;
              const isFound = foundTypeIds.has(typeId) ||
                (practiceType === "auto" && completed && typeId === 0);
              const feedbackMatches = answerFeedback?.typeId === typeId;
              return (
                <div className="tutorial-answer-item" key={typeId}>
                  <button
                    className={`tutorial-answer${isActive ? " active" : ""}${isFound ? " complete" : ""}`}
                    type="button"
                    aria-label={`正解パッチ ${typeId + 1}${isActive ? "、選択中の種類" : ""}${isFound ? "、回答済み" : ""}`}
                    disabled={completed}
                    style={{ width: tileSize, height: tileSize }}
                    onClick={() => checkAnswer(typeId)}
                  >
                    <GaborPatch
                      size={120}
                      contrast={1}
                      frequency={type.frequency}
                      orientation={type.orientation}
                      background={DEFAULT_GABOR_BACKGROUND}
                      className="tutorial-board-patch"
                    />
                    {feedbackMatches ? (
                      <span
                        key={answerFeedback.key}
                        className={`tutorial-answer-mark ${answerFeedback.correct ? "correct" : "wrong"}`}
                        aria-hidden="true"
                      />
                    ) : isFound ? (
                      <span className="tutorial-answer-mark correct persistent" aria-hidden="true" />
                    ) : null}
                  </button>
                  {practiceType === "list" && (
                    <span className="tutorial-answer-caption">{isFound ? "正解" : `パッチ ${typeId + 1}`}</span>
                  )}
                </div>
              );
            })}
          </div>
          <span className="tutorial-practice-count">{answerPrompt}</span>
          {evaluation && (
            <p className="tutorial-practice-evaluation" role="status">
              不足: {evaluation.missing}枚<br />
              誤選択: {evaluation.incorrect}枚
            </p>
          )}
          {completed ? (
            <button className="secondary-button tutorial-restart" type="button" onClick={restart}>
              もう一度練習
            </button>
          ) : (
            <p className="tutorial-answer-hint">
              {targetTypeId === null
                ? "盤面のタイルを選ぶと対応するパッチが強調されます"
                : practiceType === "list"
                  ? "強調されたパッチをクリック。ほかのパッチを押すと誤答になります"
                  : "すべて選んだら、強調されたパッチをクリック"}
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}

export function TutorialMode({ onBack }: TutorialModeProps) {
  return (
    <main className="tutorial-page">
      <header className="game-header">
        <div>
          <p className="eyebrow">GABOR PATCH MATCH</p>
          <h1>チュートリアル</h1>
        </div>
        <button className="secondary-button" type="button" onClick={onBack}>
          モード選択へ戻る
        </button>
      </header>

      <div className="tutorial-content">
        <section className="tutorial-card" aria-labelledby="tutorial-basics-title">
          <h2 id="tutorial-basics-title">ゲームの基本</h2>
          <ol>
            <li>盤面から、右側に表示された正解パッチと同じ種類のパッチをすべて選びます。</li>
            <li>正解パッチをクリックして答え合わせします。</li>
            <li>盤面の選択中のパッチは青い枠で示されます。誤答したら選択を直して、もう一度判定してください。</li>
          </ol>
        </section>

        <TutorialPractice />

        <section className="tutorial-card" aria-labelledby="tutorial-types-title">
          <h2 id="tutorial-types-title">出題タイプと解答方法</h2>
          <div className="tutorial-type-grid">
            <article>
              <h3>リストタイプ</h3>
              <p>正解パッチが一覧で表示されます。1種類を盤面からすべて選び、その種類の正解パッチをクリックします。正解すると一覧のそのパッチに正解マークが付き、次の種類に進めます。</p>
            </article>
            <article>
              <h3>オートタイプ</h3>
              <p>正解パッチが1種類ずつ表示されます。表示中のパッチに合う盤面のパッチをすべて選んでクリックします。正解すると短い表示のあと、自動で次の種類に切り替わります。</p>
            </article>
          </div>
          <p className="tutorial-note">レベルアップモードはオートタイプ固定です。カスタムモードでは設定から出題タイプを選べます。</p>
        </section>

        <section className="tutorial-card" aria-labelledby="tutorial-evaluation-title">
          <h2 id="tutorial-evaluation-title">「不足」「誤選択」の見方</h2>
          <p>カスタムモードで解答評価表示を有効にすると、誤答した正解パッチの右側に枚数が表示されます。レベルアップモードでは常に表示されます。</p>
          <dl className="tutorial-evaluation-list">
            <div>
              <dt>不足</dt>
              <dd>正解パッチと同じ種類なのに、選び忘れた枚数です。</dd>
            </div>
            <div>
              <dt>誤選択</dt>
              <dd>選んだパッチのうち、正解パッチと違う種類だった枚数です。</dd>
            </div>
          </dl>
          <p className="tutorial-example">例：同じ種類が4枚ある問題で、正しい3枚と別の種類を1枚選んだ場合は「不足: 1枚」「誤選択: 1枚」です。表示は次の判定時に更新され、正解すると消えます。</p>
        </section>

        <section className="tutorial-card" aria-labelledby="tutorial-level-title">
          <h2 id="tutorial-level-title">レベルアップモード</h2>
          <p>セーブデータを選ぶか新しく作成して、制限時間内のクリアを重ねながら難易度を上げていくモードです。初期盤面は4×4、パッチレートは25〜30%です。</p>
          <ul>
            <li>制限時間は「1枚あたりの秒数 × 盤面の枚数」です。初期設定は1枚あたり6秒です。</li>
            <li>制限時間内に2回連続でクリアするとレベルアップします。以後は制限時間内のクリア1回ごとにレベルアップします。</li>
            <li>レベルアップすると、同じ盤面ではパッチレートの上下限が5%ずつ上がります。パッチレートが高いほど盤面に出る種類数も増え、見分ける対象が多くなります。種類数は「盤面のマス数 × パッチレート」を基準に計算し、端数は四捨五入します。盤面ごとに上限へ達すると盤面が1段階大きくなり、パッチレートは25〜30%に戻ります。</li>
            <li>制限時間を超えてクリアすると連続クリア数がリセットされ、再び2回連続クリアが必要です。</li>
            <li>盤面は最大12×12。12×12でパッチレート上限の30%に達するとMasterです。</li>
          </ul>
          <p className="tutorial-note">誤答ペナルティが有効な場合、誤答のたびに設定した時間が加算され、その時間も制限時間の判定に含まれます。</p>
        </section>
      </div>
    </main>
  );
}
