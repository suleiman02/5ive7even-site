export type HapticPattern = number | number[];

export function triggerHaptic(pattern: HapticPattern = 12): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore errors on restricted environments
  }
}

export function vibrateTap(): void {
  triggerHaptic(12);
}

export function vibrateAdd(): void {
  triggerHaptic([16, 24, 20]);
}

export function vibrateOrderPlaced(): void {
  triggerHaptic([24, 32, 48]);
}

export function vibrateWarning(): void {
  triggerHaptic([28, 36, 28]);
}
