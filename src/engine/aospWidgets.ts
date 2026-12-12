export interface AospWidgetState {
  readonly rustActive: boolean;
  readonly framefxActive: boolean;
}

export interface AospWidgetCopy {
  readonly rustTitle: string;
  readonly rustSub: string;
  readonly framefxTitle: string;
  readonly framefxSub: string;
  readonly qssiTitle: string;
  readonly qssiSub: string;
  readonly qssiChip: string;
}

export function createAospWidgetState(): AospWidgetState {
  return {
    rustActive: true,
    framefxActive: true,
  };
}

export function toggleRustWidget(state: AospWidgetState): AospWidgetState {
  return {
    ...state,
    rustActive: !state.rustActive,
  };
}

export function toggleFramefxWidget(state: AospWidgetState): AospWidgetState {
  return {
    ...state,
    framefxActive: !state.framefxActive,
  };
}

/**
 * Computes Android 16/17 Material 3 Expressive Quick Settings tile corner radius:
 * Active tiles morph into full pills (`tileH * 0.5`), while inactive tiles settle
 * into a rounded squircle (`18px`), with a slight spring soften on hover.
 */
export function computeQsTileCornerRadius(
  tileH: number,
  activeProgress: number,
  hoverProgress: number,
): number {
  const pillR = tileH * 0.5;
  const inactiveR = Math.min(18, tileH * 0.32);
  const clampedActive = Math.max(0, Math.min(1, activeProgress));
  const clampedHover = Math.max(0, Math.min(1, hoverProgress));
  const baseR = inactiveR + (pillR - inactiveR) * clampedActive;
  const hoverTarget = clampedActive > 0.5 ? Math.max(20, pillR - 4) : inactiveR + 4;
  return baseR + (hoverTarget - baseR) * clampedHover;
}

export function getAospWidgetCopy(state: AospWidgetState): AospWidgetCopy {
  return {
    rustTitle: 'Rust Native',
    rustSub: state.rustActive ? 'Full core · Active' : 'Core · Standby',
    framefxTitle: 'Vulkan framefx',
    framefxSub: state.framefxActive ? '120 FPS · Hooked' : '60 FPS · Native',
    qssiTitle: 'QSSI 17.0',
    qssiSub: 'Android 17 base · CodeLinaro',
    qssiChip: 'AOSP 17',
  };
}
