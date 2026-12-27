/** True when the game runs from the Home Screen or as an installed desktop app. */
export const isStandalone = (): boolean =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const isTouch = (): boolean => window.matchMedia('(pointer: coarse)').matches;
