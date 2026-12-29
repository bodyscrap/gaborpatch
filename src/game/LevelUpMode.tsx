import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { generateCustomBoard, getMaxTypeCount, getTypeCountRange, pickTypeCount, type CustomGameBoard, type OrientationStep } from "./boardGenerator";
import {
  LEVEL_UP_MAX_GRID_SIZE,
  LEVEL_UP_MIN_TYPE_COUNT,
  LEVEL_UP_START_GRID_SIZE,
  LEVEL_UP_START_MAX_PERCENT,
  LEVEL_UP_START_MIN_PERCENT,
  MAX_LEVEL_UP_PENALTY_PERCENT,
  MAX_LEVEL_UP_SECONDS_PER_TILE,
  MIN_LEVEL_UP_PENALTY_PERCENT,
  MIN_LEVEL_UP_SECONDS_PER_TILE,
  createLevelSave,
  getLevelHistoryPoints,
  getLevelUpPenaltySeconds,
  getLevelUpTimeLimitSeconds,
  recordLevelClear,
  type PresentedTypeStat,
  type LevelSave,
} from "./levelUp";
import { LevelProgress } from "./LevelProgress";
import { loadLevelSaves, saveLevelSaves } from "./levelUpStorage";
import {
  MAX_FREQUENCY,
  type GameSettings,
  type LevelUpModeSettings,
} from "./settings";
import { GameScreen } from "./CustomGame";
import "./LevelUpMode.css";

interface LevelUpModeProps {
  settings: GameSettings;
  setSettings: Dispatch<SetStateAction<GameSettings | null>>;
  onBack: () => void;
}

function LevelHistoryChart({ save }: { save: LevelSave }) {
  const points = getLevelHistoryPoints(save.history);
  if (points.length === 0) {
    return <p className="level-up-note">クリア履歴がありません。ゲームをクリアすると推移グラフが表示されます。</p>;
  }

  const width = 720;
  const height = 300;
  const left = 64;
  const right = 24;
  const top = 24;
  const bottom = 58;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const firstTime = points[0].history.playedAt;
  const lastTime = points[points.length - 1].history.playedAt;
  const duration = lastTime - firstTime;
  const maxLevel = Math.max(...points.map((point) => point.level));
  const x = (playedAt: number, index: number) => duration > 0
    ? left + ((playedAt - firstTime) / duration) * plotWidth
    : points.length > 1
      ? left + (index / (points.length - 1)) * plotWidth
      : left + plotWidth / 2;
  const y = (level: number) =>
    top + plotHeight - ((level - 0.5) / maxLevel) * plotHeight;
  const levelTicks = maxLevel <= 8
    ? Array.from({ length: maxLevel }, (_, index) => index + 1)
    : [...new Set([1, Math.round(maxLevel / 2), maxLevel])];
  const dateIndexes = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
  const formatDate = (timestamp: number) =>
    new Intl.DateTimeFormat("ja-JP", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(timestamp);
  const formatDateTime = (timestamp: number) =>
    new Intl.DateTimeFormat("ja-JP", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(timestamp);
  let path = `M ${x(points[0].history.playedAt, 0)} ${y(points[0].level)}`;
  for (let index = 1; index < points.length; index++) {
    const point = points[index];
    path += ` H ${x(point.history.playedAt, index)} V ${y(point.level)}`;
  }

  return (
    <section className="level-history-chart" aria-labelledby="level-history-title">
      <h3 id="level-history-title">レベル推移</h3>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${points.length}回のクリア履歴。横軸はクリア日時、縦軸は難易度レベル。`}
      >
        {levelTicks.map((tick) => (
          <g key={`level-${tick}`}>
            <line
              x1={left}
              x2={width - right}
              y1={y(tick)}
              y2={y(tick)}
              className="level-history-grid"
            />
            <text x={left - 12} y={y(tick) + 5} textAnchor="end" className="level-history-tick">
              {tick}
            </text>
          </g>
        ))}
        {dateIndexes.map((index) => {
          const point = points[index];
          return (
            <g key={`date-${index}`}>
              <line
                x1={x(point.history.playedAt, index)}
                x2={x(point.history.playedAt, index)}
                y1={top}
                y2={height - bottom}
                className="level-history-grid"
              />
              <text
                x={x(point.history.playedAt, index)}
                y={height - bottom + 22}
                textAnchor="middle"
                className="level-history-tick"
              >
                {formatDate(point.history.playedAt)}
              </text>
            </g>
          );
        })}
        <path d={path} className="level-history-line" />
        {points.map(({ history, level }, index) => (
          <circle
            key={`${history.playedAt}-${index}`}
            cx={x(history.playedAt, index)}
            cy={y(level)}
            r="4"
            className="level-history-point"
          >
            <title>
              {`${formatDateTime(history.playedAt)}・レベル${level}・${history.gridSize} × ${history.gridSize}・パッチレート${history.minTypePercent}〜${history.maxTypePercent}%`}
            </title>
          </circle>
        ))}
        <text
          x={left + plotWidth / 2}
          y={height - 10}
          textAnchor="middle"
          className="level-history-axis-label"
        >
          クリア日時
        </text>
        <text
          x="18"
          y={top + plotHeight / 2}
          textAnchor="middle"
          transform={`rotate(-90 18 ${top + plotHeight / 2})`}
          className="level-history-axis-label"
        >
          レベル
        </text>
      </svg>
      <p className="level-up-note">点にカーソルを合わせると日時と当時の難易度を確認できます。</p>
    </section>
  );
}

export function LevelUpMode({ settings, setSettings, onBack }: LevelUpModeProps) {
  const [saves, setSaves] = useState<LevelSave[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [course, setCourse] = useState<OrientationStep>(settings.orientationStep);
  const [startGridSize, setStartGridSize] = useState(LEVEL_UP_START_GRID_SIZE);
  const [game, setGame] = useState<{ id: number; board: CustomGameBoard; save: LevelSave } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    try {
      setSaves(loadLevelSaves());
    } catch (loadError) {
      setError(String(loadError));
      setLoadFailed(true);
    }
  }, []);

  function persistSaves(nextSaves: LevelSave[]) {
    try {
      saveLevelSaves(nextSaves);
      setSaves(nextSaves);
      setError(null);
      return true;
    } catch (saveError) {
      setError(String(saveError));
      return false;
    }
  }

  const selectedSave = saves?.find((save) => save.id === selectedId) ?? null;

  function updateLevelUpSettings(change: Partial<LevelUpModeSettings>) {
    setSettings((current) => current && ({
      ...current,
      levelUp: { ...current.levelUp, ...change },
    }));
  }

  function createSave() {
    if (!saves) return;
    try {
      const newSave = createLevelSave(crypto.randomUUID(), name, course, startGridSize);
      if (!persistSaves([...saves, newSave])) return;
      setName("");
      setCreating(false);
      setSelectedId(newSave.id);
    } catch (createError) {
      setError(String(createError));
    }
  }

  function deleteSave(save: LevelSave) {
    if (!saves || !window.confirm(`セーブデータ「${save.name}」を削除しますか？この操作は取り消せません。`)) {
      return;
    }
    if (!persistSaves(saves.filter((entry) => entry.id !== save.id))) return;
    if (selectedId === save.id) setSelectedId(null);
  }

  function startGame(save: LevelSave) {
    const maxTypeCount = getMaxTypeCount(MAX_FREQUENCY, save.course, save.gridSize);
    const range = getTypeCountRange(
      save.gridSize,
      save.minTypePercent,
      save.maxTypePercent,
      maxTypeCount,
      LEVEL_UP_MIN_TYPE_COUNT,
    );
    const board = generateCustomBoard({
      maxFrequency: MAX_FREQUENCY,
      orientationStep: save.course,
      typeCount: pickTypeCount(range),
      gridSize: save.gridSize,
    });
    setGame((current) => ({ id: (current?.id ?? 0) + 1, board, save }));
  }

  function recordClear(elapsedSeconds: number) {
    if (!saves || !game) return;
    const presentedTypes: PresentedTypeStat[] = game.board.types.map((type) => ({
      frequency: type.frequency,
      orientationIndex: Math.round(type.orientation / game.save.course),
      count: game.board.tiles.filter((tile) => tile.id === type.id).length,
    }));
    const updatedSave = recordLevelClear(
      game.save,
      elapsedSeconds,
      Date.now(),
      settings.levelUp.secondsPerTile,
      settings.levelUp.penaltyEnabled,
      settings.levelUp.penaltyPercent,
      presentedTypes,
    );
    persistSaves(saves.map((save) => save.id === updatedSave.id ? updatedSave : save));
  }

  if (game && selectedSave) {
    return (
      <GameScreen
        key={game.id}
        board={game.board}
        gridSize={game.save.gridSize}
        questionType="auto"
        penaltyEnabled={settings.levelUp.penaltyEnabled}
        penaltySeconds={settings.levelUp.penaltyEnabled
          ? getLevelUpPenaltySeconds(
            settings.levelUp.secondsPerTile,
            settings.levelUp.penaltyPercent,
          )
          : 0}
        showPatchCounts={settings.showPatchCounts}
        showAnswerEvaluation
        levelSave={game.save}
        levelUpSecondsPerTile={settings.levelUp.secondsPerTile}
        levelUpPenaltyPercent={settings.levelUp.penaltyPercent}
        onComplete={recordClear}
        onNext={() => startGame(selectedSave)}
        onBack={() => setGame(null)}
      />
    );
  }

  return (
    <main className="level-up-page">
      <header className="game-header">
        <div>
          <p className="eyebrow">LEVEL UP MODE</p>
          <h1>レベルアップモード</h1>
        </div>
        <button className="secondary-button" type="button" onClick={onBack}>
          モード選択に戻る
        </button>
      </header>

      {error && <p className="level-up-error" role="alert">セーブデータを処理できませんでした: {error}</p>}

      <section className="level-up-card" aria-labelledby="level-up-settings-title">
        <h2 id="level-up-settings-title">レベルアップモード設定</h2>
        <label className="level-up-field" htmlFor="level-up-seconds-per-tile">
          <span>時間制限（1枚あたり）</span>
          <span className="field-control">
            <input
              id="level-up-seconds-per-tile"
              type="number"
              min={MIN_LEVEL_UP_SECONDS_PER_TILE}
              max={MAX_LEVEL_UP_SECONDS_PER_TILE}
              step={1}
              value={settings.levelUp.secondsPerTile}
              onChange={(event) => {
                const secondsPerTile = Number(event.currentTarget.value);
                if (
                  Number.isInteger(secondsPerTile) &&
                  secondsPerTile >= MIN_LEVEL_UP_SECONDS_PER_TILE &&
                  secondsPerTile <= MAX_LEVEL_UP_SECONDS_PER_TILE
                ) {
                  updateLevelUpSettings({ secondsPerTile });
                }
              }}
            />
            <span>秒</span>
          </span>
        </label>
        <label className="level-up-field level-up-penalty-toggle">
          <span>誤答ペナルティ</span>
          <span>
            <input
              type="checkbox"
              checked={settings.levelUp.penaltyEnabled}
              onChange={(event) =>
                updateLevelUpSettings({ penaltyEnabled: event.currentTarget.checked })
              }
            />
            有効
          </span>
        </label>
        <label className="level-up-field" htmlFor="level-up-penalty-percent">
          <span>ペナルティ（1枚あたり時間の割合）</span>
          <span className="field-control">
            <input
              id="level-up-penalty-percent"
              type="number"
              min={MIN_LEVEL_UP_PENALTY_PERCENT}
              max={MAX_LEVEL_UP_PENALTY_PERCENT}
              step={1}
              value={settings.levelUp.penaltyPercent}
              disabled={!settings.levelUp.penaltyEnabled}
              onChange={(event) => {
                const penaltyPercent = Number(event.currentTarget.value);
                if (
                  Number.isInteger(penaltyPercent) &&
                  penaltyPercent >= MIN_LEVEL_UP_PENALTY_PERCENT &&
                  penaltyPercent <= MAX_LEVEL_UP_PENALTY_PERCENT
                ) {
                  updateLevelUpSettings({ penaltyPercent });
                }
              }}
            />
            <span>%</span>
          </span>
        </label>
        <p className="level-up-note">
          {settings.levelUp.penaltyEnabled
            ? `誤答1回あたり、1枚の制限時間の${settings.levelUp.penaltyPercent}%（現在の設定では${
              getLevelUpPenaltySeconds(settings.levelUp.secondsPerTile, settings.levelUp.penaltyPercent)
                .toLocaleString("ja-JP", { maximumFractionDigits: 2 })
            }秒）を加算します。`
            : "誤答ペナルティは無効です。"}
        </p>
        <p className="level-up-note">
          制限時間は盤面の枚数に応じて計算します（現在の設定では4 × 4で{getLevelUpTimeLimitSeconds(4, settings.levelUp.secondsPerTile)}秒）。
          カスタムモードの設定とは別に保存されます。
        </p>
      </section>

      {loadFailed ? (
        <section className="level-up-card" role="alert">
          セーブデータを読み込めません。内容を確認してから再読み込みしてください。
        </section>
      ) : !saves ? (
        <section className="level-up-card">セーブデータを読み込み中...</section>
      ) : selectedSave ? (
        <section className="level-up-card" aria-labelledby="level-save-title">
          <p className="eyebrow">SAVE DATA</p>
          <h2 id="level-save-title">{selectedSave.name}</h2>
          <dl className="level-save-stats">
            <div><dt>コース（角度分解能）</dt><dd>{selectedSave.course}°</dd></div>
            <div><dt>現在の盤面</dt><dd>{selectedSave.gridSize} × {selectedSave.gridSize}</dd></div>
            <div>
              <dt>パッチレート</dt>
              <dd>{selectedSave.minTypePercent}〜{selectedSave.maxTypePercent}%</dd>
            </div>
            <div><dt>レベルアップへの進捗</dt><dd><LevelProgress streak={selectedSave.streak} master={selectedSave.master} /></dd></div>
            <div><dt>クリア回数</dt><dd>{selectedSave.clearCount}回</dd></div>
            <div><dt>保存済みプレイ履歴</dt><dd>{selectedSave.history.length}件</dd></div>
          </dl>
          <LevelHistoryChart save={selectedSave} />
          <div className="level-up-actions">
            <button className="primary-button" type="button" onClick={() => startGame(selectedSave)}>
              ゲーム開始
            </button>
            <button className="secondary-button" type="button" onClick={() => setSelectedId(null)}>
              セーブ一覧に戻る
            </button>
            <button className="danger-button" type="button" onClick={() => deleteSave(selectedSave)}>
              このセーブデータを削除
            </button>
          </div>
        </section>
      ) : creating ? (
        <section className="level-up-card" aria-labelledby="new-save-title">
          <h2 id="new-save-title">新しいゲームを作成</h2>
          <form onSubmit={(event) => {
            event.preventDefault();
            createSave();
          }}>
            <label className="level-up-field">
              <span>セーブデータ名</span>
              <input
                autoFocus
                required
                maxLength={40}
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
              />
            </label>
            <label className="level-up-field">
              <span>コース（パッチ角度の分解能）</span>
              <select
                value={course}
                onChange={(event) => setCourse(Number(event.currentTarget.value) as OrientationStep)}
              >
                <option value={45}>45°</option>
                <option value={30}>30°</option>
                <option value={15}>15°</option>
              </select>
            </label>
            <label className="level-up-field">
              <span>開始する盤面サイズ</span>
              <select
                value={startGridSize}
                onChange={(event) => setStartGridSize(Number(event.currentTarget.value))}
              >
                {Array.from(
                  { length: LEVEL_UP_MAX_GRID_SIZE - LEVEL_UP_START_GRID_SIZE + 1 },
                  (_, index) => LEVEL_UP_START_GRID_SIZE + index,
                ).map((size) => (
                  <option key={size} value={size}>{size} × {size}</option>
                ))}
              </select>
            </label>
            <p className="level-up-note">{startGridSize} × {startGridSize}・パッチレート{LEVEL_UP_START_MIN_PERCENT}〜{LEVEL_UP_START_MAX_PERCENT}%から開始します。制限時間内に2回連続でクリアすると進級し、以後は1回のクリアで進級します。盤面サイズが大きいほどパッチレート上限は低くなります。制限時間を超えると連続達成がリセットされます。</p>
            <div className="level-up-actions">
              <button className="primary-button" type="submit">作成</button>
              <button className="secondary-button" type="button" onClick={() => setCreating(false)}>
                キャンセル
              </button>
            </div>
          </form>
        </section>
      ) : (
        <section className="level-up-card" aria-labelledby="level-saves-title">
          <h2 id="level-saves-title">セーブデータ</h2>
          <p className="level-up-note">プレイヤーごとにセーブデータを作成できます。共有端末では名前を分けてください。</p>
          {saves.length === 0 ? (
            <p className="level-up-note">セーブデータはありません。新しいゲームを作成してください。</p>
          ) : (
            <ul className="level-save-list">
              {saves.map((save) => (
                <li key={save.id}>
                  <div>
                    <strong>{save.name}</strong>
                    <span>{save.course}° コース・{save.gridSize} × {save.gridSize}</span>
                    {save.master && <span className="master-badge">Master</span>}
                  </div>
                  <div className="level-save-actions">
                    <button className="secondary-button" type="button" onClick={() => setSelectedId(save.id)}>
                      開く
                    </button>
                    <button
                      className="danger-button"
                      type="button"
                      aria-label={`セーブデータ「${save.name}」を削除`}
                      onClick={() => deleteSave(save)}
                    >
                      削除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <button className="primary-button" type="button" onClick={() => setCreating(true)}>
            新規ゲーム作成
          </button>
        </section>
      )}
    </main>
  );
}
