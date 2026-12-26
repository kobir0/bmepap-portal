// Lightweight Web Audio API notification sound engine (zero external audio files)
const LS_SOUND = 'bmepap_sound_enabled_v1';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  try {
    const v = localStorage.getItem(LS_SOUND);
    if (v === '0' || v === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(LS_SOUND, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

type ToneStep = { freq: number; dur: number; delay: number; type?: OscillatorType; gain?: number };

const PATTERNS: Record<'success' | 'notify' | 'warning' | 'danger' | 'tap', ToneStep[]> = {
  tap: [{ freq: 520, dur: 0.035, delay: 0, type: 'sine', gain: 0.035 }],
  success: [
    { freq: 523.25, dur: 0.09, delay: 0, type: 'triangle', gain: 0.075 },
    { freq: 659.25, dur: 0.14, delay: 0.08, type: 'triangle', gain: 0.075 },
  ],
  notify: [
    { freq: 587.33, dur: 0.08, delay: 0, type: 'sine', gain: 0.06 },
    { freq: 783.99, dur: 0.11, delay: 0.07, type: 'sine', gain: 0.05 },
  ],
  warning: [
    { freq: 440, dur: 0.1, delay: 0, type: 'triangle', gain: 0.07 },
    { freq: 392, dur: 0.13, delay: 0.11, type: 'triangle', gain: 0.07 },
  ],
  danger: [
    { freq: 311.13, dur: 0.11, delay: 0, type: 'sawtooth', gain: 0.055 },
    { freq: 246.94, dur: 0.16, delay: 0.12, type: 'sawtooth', gain: 0.055 },
  ],
};

export function playSound(kind: keyof typeof PATTERNS): void {
  if (!isSoundEnabled()) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const step of PATTERNS[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = step.type || 'sine';
      osc.frequency.setValueAtTime(step.freq, now + step.delay);
      const peak = step.gain ?? 0.06;
      gain.gain.setValueAtTime(0.0001, now + step.delay);
      gain.gain.exponentialRampToValueAtTime(peak, now + step.delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + step.delay + step.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + step.delay);
      osc.stop(now + step.delay + step.dur + 0.02);
    }
  } catch {
    // silently ignore autoplay or unsupported audio contexts
  }
}
