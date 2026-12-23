// Safe tactile haptic feedback for mobile devices (silent no-op where unsupported)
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
  success: () => vibrate([18, 40, 26]),
  notify: () => vibrate([25, 45, 25]),
  warning: () => vibrate([50, 40, 50]),
  danger: () => vibrate([80, 50, 80, 50, 110]),
};
