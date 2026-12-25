export function shouldCountPlayTime({ gameState, subState = 0, minigamePaused = false, hidden = false }) {
  if (hidden) return false;
  if (gameState === 15) return subState !== 27;
  return gameState === 30 && !minigamePaused;
}

export function formatPlayTime(playTimeMs) {
  const totalMinutes = Math.floor(Math.max(0, Number(playTimeMs) || 0) / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `PLAYED ${hours}H ${String(minutes).padStart(2, "0")}M`;
}
