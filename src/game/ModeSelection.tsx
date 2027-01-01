import "./ModeSelection.css";

interface ModeSelectionProps {
  onSelectCustom: () => void;
  onSelectLevelUp: () => void;
  onSelectTutorial: () => void;
  onOpenDebug: () => void;
}

export function ModeSelection({
  onSelectCustom,
  onSelectLevelUp,
  onSelectTutorial,
  onOpenDebug,
}: ModeSelectionProps) {
  return (
    <main className="mode-selection-page">
      <header className="game-header">
        <div>
          <p className="eyebrow">GABOR PATCH MATCH</p>
          <h1>ゲームモードを選択</h1>
        </div>
        <button className="secondary-button" type="button" onClick={onOpenDebug}>
          パッチ確認
        </button>
      </header>
      <section className="mode-selection-cards" aria-label="ゲームモード">
        <article className="mode-selection-card">
          <p className="eyebrow">CUSTOM MODE</p>
          <h2>カスタムモード</h2>
          <p>盤面やパッチの条件を設定してプレイします。</p>
          <button className="primary-button" type="button" onClick={onSelectCustom}>
            カスタムモードを開く
          </button>
        </article>
        <article className="mode-selection-card">
          <p className="eyebrow">LEVEL UP MODE</p>
          <h2>レベルアップモード</h2>
          <p>セーブデータを選ぶか、新しいコースで進行を始めます。</p>
          <button className="primary-button" type="button" onClick={onSelectLevelUp}>
            レベルアップモードを開く
          </button>
        </article>
        <article className="mode-selection-card">
          <p className="eyebrow">TUTORIAL</p>
          <h2>チュートリアル</h2>
          <p>解答のしかたや表示の見方、レベルアップのルールを確認します。</p>
          <button className="primary-button" type="button" onClick={onSelectTutorial}>
            遊び方を見る
          </button>
        </article>
      </section>
    </main>
  );
}
