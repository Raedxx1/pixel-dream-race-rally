/** Browser-safe display policy; never affects simulation or replay inputs. */
export function isAppDisplay(displayMode: boolean, iosStandalone: boolean, nativeShell: boolean): boolean {
  return displayMode || iosStandalone || nativeShell;
}

export function isNativeGameShell(userAgent: string, capacitorNative: boolean): boolean {
  return capacitorNative || /\bElectron\/|; wv\)|\bWebView\b/i.test(userAgent);
}

export function availableGameViewport(width: number, height: number) {
  return { width: Math.max(1, width), height: Math.max(1, height) };
}