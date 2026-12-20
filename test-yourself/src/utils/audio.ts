/**
 * Synthesized Web Audio timer chimes — zero external MP3 dependencies.
 * Wrapped safely in try/catch for restricted mobile browsers.
 */
function playToneSequence(freqs: number[], duration = 0.16, muted = false): void {
  if (muted) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * (duration + 0.05));
      gain.gain.setValueAtTime(0.001, now + idx * (duration + 0.05));
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * (duration + 0.05) + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * (duration + 0.05) + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * (duration + 0.05));
      osc.stop(now + idx * (duration + 0.05) + duration + 0.02);
    });

    setTimeout(() => {
      try {
        void ctx.close();
      } catch {
        // ignore close errors
      }
    }, 1500);
  } catch {
    // Web Audio unavailable or blocked before gesture
  }
}

export function playWarningChime(muted: boolean): void {
  playToneSequence([523.25, 659.25], 0.18, muted);
}

export function playTimeUpChime(muted: boolean): void {
  playToneSequence([659.25, 523.25, 392.0], 0.24, muted);
}
