// Synthesized notification sounds via Web Audio (no audio assets needed).

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!audioCtx) {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => { /* ignore */ });
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(ctx: AudioContext, start: number, freq: number, dur: number, volume = 0.22): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

/** Played when a Claude task finishes: a rising two-note "ta-da" chime. */
export function playCompletionSound(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    playTone(ctx, now, 783.99, 0.16, 0.18);        // G5
    playTone(ctx, now + 0.13, 1046.5, 0.35, 0.22); // C6
  } catch {
    /* audio unavailable, ignore */
  }
}
