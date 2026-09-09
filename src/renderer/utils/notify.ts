// Task-completion sound. Plays the bundled wav (assets/Alarm05.wav), delivered
// by main as a data URL and played through a plain <audio> element. Deliberately
// avoids Web Audio's AudioContext/decodeAudioData, which crashed the renderer on
// some machines (white screen) — an <audio> element is far more fault-tolerant.
import { installActivityTracking, getLastActivity } from './activity';

let idleTimer: number | null = null;
let soundUrl: string | null = null;
let loadPromise: Promise<string | null> | null = null;
let player: HTMLAudioElement | null = null;

function loadSoundUrl(): Promise<string | null> {
  if (loadPromise) return loadPromise;
  loadPromise = window.api.app
    .getCompletionSound()
    .then((url) => {
      soundUrl = url;
      return url;
    })
    .catch(() => null)
    .finally(() => {
      loadPromise = null;
    });
  return loadPromise;
}

function playOnce(): void {
  if (!soundUrl) return;
  try {
    if (!player) player = new Audio(soundUrl);
    player.pause();
    player.currentTime = 0;
    // No audio device / autoplay restriction → silently do nothing.
    player.play().catch(() => { /* ignore */ });
  } catch {
    /* ignore */
  }
}

/** Play the bundled alarm when a Claude task finishes. */
export function playCompletionSound(): void {
  if (soundUrl) {
    playOnce();
    return;
  }
  // First play triggers the one-time load, then plays.
  loadSoundUrl().then((url) => {
    if (url) playOnce();
  });
}

/**
 * Repeat the completion sound every `intervalMs` for as long as the user stays
 * away. After the task finishes, if no user interaction is detected for a full
 * interval, the sound plays again; it keeps re-playing every interval until the
 * user interacts with the app (click / key / scroll / window focus), at which
 * point the reminder cancels itself.
 */
export function startIdleReminder(intervalMs: number): void {
  stopIdleReminder();
  installActivityTracking();
  const mark = Date.now(); // only activity AFTER the task finished counts
  idleTimer = window.setInterval(() => {
    if (getLastActivity() > mark) {
      stopIdleReminder(); // user has taken over — stop reminding
      return;
    }
    playCompletionSound();
  }, intervalMs) as unknown as number;
}

/** Cancel any active idle reminder (new job starts, project switch, unmount). */
export function stopIdleReminder(): void {
  if (idleTimer !== null) {
    clearInterval(idleTimer);
    idleTimer = null;
  }
}
