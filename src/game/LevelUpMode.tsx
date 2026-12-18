import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { generateCustomBoard, getMaxTypeCount, getTypeCountRange, pickTypeCount, type CustomGameBoard, type OrientationStep } from "./boardGenerator";
import {
  LEVEL_UP_MIN_TYPE_COUNT,
  MAX_LEVEL_UP_SECONDS_PER_TILE,
  MIN_LEVEL_UP_SECONDS_PER_TILE,
  createLevelSave,
  getLevelUpTimeLimitSeconds,
  recordLevelClear,
  type LevelSave,
} from "./levelUp";
import { LevelProgress } from "./LevelProgress";
import { loadLevelSaves, saveLevelSaves } from "./levelUpStorage";
import {
  MAX_FREQUENCY,
  type GameSettings,
} from "./settings";
import { GameScreen } from "./CustomGame";
import "./LevelUpMode.css";

interface LevelUpModeProps {
  settings: GameSettings;
  setSettings: Dispatch<SetStateAction<GameSettings | null>>;
  onBack: () => void;
}

export function LevelUpMode({ settings, setSettings, onBack }: LevelUpModeProps) {
  const [saves, setSaves] = useState<LevelSave[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [course, setCourse] = useState<OrientationStep>(settings.orientationStep);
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

  function createSave() {
    if (!saves) return;
    try {
      const newSave = createLevelSave(crypto.randomUUID(), name, course);
      if (!persistSaves([...saves, newSave])) return;
      setName("");
      setCreating(false);
      setSelectedId(newSave.id);
    } catch (createError) {
      setError(String(createError));
    }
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
    const updatedSave = recordLevelClear(
      game.save,
      elapsedSeconds,
      Date.now(),
      settings.levelUp.secondsPerTile,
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
        penaltyEnabled={settings.penaltyEnabled}
        penaltySeconds={settings.penaltyEnabled ? Number(settings.penaltySeconds) : 0}
        showPatchCounts={settings.showPatchCounts}
        showAnswerEvaluation={settings.showAnswerEvaluation}
        levelSave={game.save}
        levelUpSecondsPerTile={settings.levelUp.secondsPerTile}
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
                  setSettings((current) => current && ({
                    ...current,
                    levelUp: { ...current.levelUp, secondsPerTile },
                  }));
                }
              }}
            />
            <span>秒</span>
          </span>
        </label>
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
          <div className="level-up-actions">
            <button className="primary-button" type="button" onClick={() => startGame(selectedSave)}>
              ゲーム開始
            </button>
            <button className="secondary-button" type="button" onClick={() => setSelectedId(null)}>
              セーブ一覧に戻る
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
            <p className="level-up-note">4 × 4・パッチレート10〜15%から開始し、1マス5秒の制限時間内に3回連続でクリアすると難易度が上がります。</p>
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
                  <button className="secondary-button" type="button" onClick={() => setSelectedId(save.id)}>
                    開く
                  </button>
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
