import { useEffect } from 'react';
import { buzz, playSfx } from './sound';

export const WARN_SECONDS = 5;

// Ticks through the last seconds of a question (with a light tap on the last three).
export function useCountdownCue(secondsLeft: number, active: boolean) {
  useEffect(() => {
    if (!active || secondsLeft <= 0 || secondsLeft > WARN_SECONDS) return;
    playSfx('tick');
    if (secondsLeft <= 3) buzz('light');
  }, [secondsLeft, active]);
}

// correct: true / false, or null when time ran out.
export function answerCue(correct: boolean | null) {
  if (correct) { playSfx('correct'); buzz('success'); return; }
  if (correct === false) { playSfx('wrong'); buzz('error'); return; }
  playSfx('timeup');
  buzz('warning');
}

export function outcomeCue(won: boolean) {
  playSfx(won ? 'win' : 'lose');
  buzz(won ? 'success' : 'error');
}

// Diamonds or coins landed: a coin clink with a happy buzz. `delayMs` lets it follow a win fanfare.
export function rewardCue(delayMs = 0) {
  const run = () => { playSfx('coin'); buzz('success'); };
  if (delayMs > 0) setTimeout(run, delayMs);
  else run();
}
