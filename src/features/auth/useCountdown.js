import { useCallback, useEffect, useState } from 'react';

/** One tick of the countdown, in milliseconds. */
const TICK_MS = 1000;

/**
 * A seconds countdown, e.g. before a code can be sent again.
 * @param {number} seconds - length of the countdown
 * @param {{ startRunning?: boolean }} [options] - `startRunning` starts it at once (default true)
 * @returns {{ secondsLeft: number, restart: () => void }} seconds left (0 when done) and a restart
 */
export function useCountdown(seconds, { startRunning = true } = {}) {
  const [secondsLeft, setSecondsLeft] = useState(startRunning ? seconds : 0);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setTimeout(() => setSecondsLeft((left) => left - 1), TICK_MS);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const restart = useCallback(() => setSecondsLeft(seconds), [seconds]);
  return { secondsLeft, restart };
}
