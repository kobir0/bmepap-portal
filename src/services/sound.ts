// Modern glassy/marimba Web Audio notification engine (zero external audio files)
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

interface GlassNote {
  freq: number;
  endFreq?: number;
  delay: number;
  dur: number;
  gain: number;
  type?: OscillatorType;
  cutoff?: number;
}

function playGlassNote(ctx: AudioContext, now: number, n: GlassNote): void {
  const osc = ctx.createOscillator();
  const harm = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  const harmGain = ctx.createGain();

  const start = now + n.delay;
  osc.type = n.type || 'sine';
  osc.frequency.setValueAtTime(n.freq, start);
  if (n.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(n.endFreq, start + Math.min(0.06, n.dur));
  }

  // Soft harmonic shimmer for trendy glassy/marimba warmth
  harm.type = 'triangle';
  harm.frequency.setValueAtTime(n.freq * 2, start);
  harmGain.gain.setValueAtTime(0.16, start);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(n.cutoff ?? 2800, start);
  filter.Q.setValueAtTime(0.8, start);

  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(n.gain, start + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

  osc.connect(filter);
  harm.connect(harmGain);
  harmGain.connect(filter);
  filter.connect(env);
  env.connect(ctx.destination);

  osc.start(start);
  harm.start(start);
  osc.stop(start + n.dur + 0.03);
  harm.stop(start + n.dur + 0.03);
}

const SOUND_SCENES: Record<'tap' | 'success' | 'notify' | 'warning' | 'danger', GlassNote[]> = {
  // Subtle crisp UI glass tick
  tap: [
    { freq: 640, endFreq: 520, delay: 0, dur: 0.045, gain: 0.032, cutoff: 2400 },
  ],
  // Trendy airy major-9th ascending chime (modern SaaS/fintech feel)
  success: [
    { freq: 523.25, delay: 0, dur: 0.24, gain: 0.062, cutoff: 3200 },       // C5
    { freq: 659.25, delay: 0.065, dur: 0.26, gain: 0.058, cutoff: 3400 },   // E5
    { freq: 783.99, delay: 0.13, dur: 0.34, gain: 0.056, cutoff: 3800 },    // G5
    { freq: 1174.66, delay: 0.19, dur: 0.42, gain: 0.038, cutoff: 4200 },   // D6 shimmer
  ],
  // Smooth two-note droplet bell (presence / chat reply)
  notify: [
    { freq: 587.33, endFreq: 659.25, delay: 0, dur: 0.18, gain: 0.055, cutoff: 2900 },
    { freq: 987.77, delay: 0.075, dur: 0.3, gain: 0.045, cutoff: 3400 },
  ],
  // Warm muted amber double-pulse (gentle caution, never harsh)
  warning: [
    { freq: 466.16, delay: 0, dur: 0.16, gain: 0.062, type: 'triangle', cutoff: 1700 },    // Bb4
    { freq: 392.0, delay: 0.115, dur: 0.24, gain: 0.056, type: 'triangle', cutoff: 1500 }, // G4
  ],
  // Sleek deep velvet thud-chime (serious/delete alarm without grating buzz)
  danger: [
    { freq: 293.66, endFreq: 246.94, delay: 0, dur: 0.19, gain: 0.078, type: 'triangle', cutoff: 950 },
    { freq: 220.0, endFreq: 174.61, delay: 0.15, dur: 0.32, gain: 0.075, type: 'triangle', cutoff: 820 },
  ],
};

export function playSound(kind: keyof typeof SOUND_SCENES): void {
  if (!isSoundEnabled()) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const note of SOUND_SCENES[kind]) {
      playGlassNote(ctx, now, note);
    }
  } catch {
    // silently ignore autoplay restrictions or unsupported devices
  }
}
