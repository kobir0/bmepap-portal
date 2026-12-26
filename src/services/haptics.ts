import { playSound } from './sound';

// Safe tactile haptic feedback + soft Web Audio tone (silent no-op where unsupported)
function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported contexts
  }
}

export const haptics = {
  tap: () => vibrate(14),
  success: () => {
    vibrate([18, 40, 26]);
    playSound('success');
  },
  notify: () => {
    vibrate([25, 45, 25]);
    playSound('notify');
  },
  warning: () => {
    vibrate([50, 40, 50]);
    playSound('warning');
  },
  danger: () => {
    vibrate([80, 50, 80, 50, 110]);
    playSound('danger');
  },
};
