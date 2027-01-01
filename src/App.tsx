import { useEffect, useRef, useState } from "react";
import { CustomGame } from "./game/CustomGame";
import { GaborPlayground } from "./debug/GaborPlayground";
import { LevelUpMode } from "./game/LevelUpMode";
import { ModeSelection } from "./game/ModeSelection";
import { TutorialMode } from "./game/TutorialMode";
import type { GameSettings } from "./game/settings";
import { loadSettings, saveSettings } from "./game/settingsStorage";
import "./App.css";

function App() {
  const [showDebug, setShowDebug] = useState(false);
  const [mode, setMode] = useState<"select" | "custom" | "level-up" | "tutorial">("select");
  const [settings, setSettings] = useState<GameSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveVersion = useRef(0);

  useEffect(() => {
    let active = true;
    loadSettings().then(
      (loaded) => { if (active) setSettings(loaded); },
      (error: unknown) => { if (active) setLoadError(String(error)); },
    );
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!settings) return;
    const version = ++saveVersion.current;
    saveQueue.current = saveQueue.current.then(() => saveSettings(settings)).then(
      () => { if (version === saveVersion.current) setSaveError(null); },
      (error: unknown) => { if (version === saveVersion.current) setSaveError(String(error)); },
    );
  }, [settings]);

  if (loadError) {
    return (
      <main className="settings-load-error" role="alert">
        <p>設定を読み込めませんでした。設定ファイルを確認してから再読み込みしてください。</p>
        <p>{loadError}</p>
        <button type="button" onClick={() => window.location.reload()}>再読み込み</button>
      </main>
    );
  }
  if (!settings) return <main className="settings-load-error">設定を読み込み中...</main>;

  return (
    <>
      {saveError && <p className="settings-save-error" role="alert">設定を保存できませんでした: {saveError}</p>}
      {showDebug ? (
        <GaborPlayground onBack={() => setShowDebug(false)} />
      ) : mode === "select" ? (
        <ModeSelection
          onSelectCustom={() => setMode("custom")}
          onSelectLevelUp={() => setMode("level-up")}
          onSelectTutorial={() => setMode("tutorial")}
          onOpenDebug={() => setShowDebug(true)}
        />
      ) : mode === "tutorial" ? (
        <TutorialMode onBack={() => setMode("select")} />
      ) : mode === "level-up" ? (
      <LevelUpMode
        settings={settings}
        setSettings={setSettings}
        onBack={() => setMode("select")}
      />
      ) : (
        <CustomGame
          settings={settings}
          setSettings={setSettings}
          onBack={() => setMode("select")}
          onOpenDebug={() => setShowDebug(true)}
        />
      )}
    </>
  );
}

export default App;
