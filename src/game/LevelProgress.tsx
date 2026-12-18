import { LEVEL_UP_STREAK_TARGET } from "./levelUp";
import "./LevelUpMode.css";

export function LevelProgress({ streak, master }: { streak: number; master: boolean }) {
  if (master) return <span className="master-badge">Master</span>;
  return (
    <span
      className="level-progress"
      role="img"
      aria-label={`レベルアップまでの進捗: ${LEVEL_UP_STREAK_TARGET}回中${streak}回達成`}
    >
      {Array.from({ length: LEVEL_UP_STREAK_TARGET }, (_, index) => (
        <i key={index} className={`level-lamp${index < streak ? " on" : ""}`} />
      ))}
    </span>
  );
}
