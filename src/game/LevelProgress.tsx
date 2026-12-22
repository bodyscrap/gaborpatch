import { LEVEL_UP_STREAK_TARGET } from "./levelUp";
import "./LevelUpMode.css";

export function LevelProgress({ streak, master }: { streak: number; master: boolean }) {
  if (master) return <span className="master-badge">Master</span>;
  const label = streak >= LEVEL_UP_STREAK_TARGET
    ? "2回連続クリア達成。以後は制限時間内のクリア1回でレベルアップ"
    : `レベルアップまでの進捗: ${LEVEL_UP_STREAK_TARGET}回中${streak}回達成`;
  return (
    <span
      className="level-progress"
      role="img"
      aria-label={label}
    >
      {Array.from({ length: LEVEL_UP_STREAK_TARGET }, (_, index) => (
        <i key={index} className={`level-lamp${index < streak ? " on" : ""}`} />
      ))}
    </span>
  );
}
