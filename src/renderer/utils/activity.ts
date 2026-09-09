// Lightweight user-activity tracker.
// Records the last time the user "operated" the app (clicked, typed, scrolled,
// or brought the window into focus). Background task-reminders use this to tell
// whether the user has come back and "taken over" the program.

let lastActivity = Date.now();
let installed = false;

function bump() {
  lastActivity = Date.now();
}

/**
 * Attach global listeners once. Idempotent — safe to call from anywhere.
 * Interaction = pointer down, key press, scroll wheel, touch, or window focus.
 * Deliberately excludes plain mousemove: a resting cursor shouldn't count as
 * "the user operating the app".
 */
export function installActivityTracking(): void {
  if (installed) return;
  installed = true;
  window.addEventListener('pointerdown', bump, { passive: true });
  window.addEventListener('keydown', bump, { passive: true });
  window.addEventListener('wheel', bump, { passive: true });
  window.addEventListener('touchstart', bump, { passive: true });
  window.addEventListener('focus', bump);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') bump();
  });
}

/** Timestamp (ms) of the last detected user interaction. */
export function getLastActivity(): number {
  return lastActivity;
}
