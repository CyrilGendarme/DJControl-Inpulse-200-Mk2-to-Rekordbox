import type { RekordJogApi } from "@rekordjog/core";

/** Bridge exposed by the Electron preload (apps/desktop/preload.cjs); undefined in a browser. */
export interface DesktopBridge {
  isDesktop: true;
  platform: string;
  openExternal(url: string): void;
}

declare global {
  interface Window {
    popuri?: DesktopBridge;
    rekordjog?: RekordJogApi;
  }
}

export const desktop = typeof window !== "undefined" ? window.popuri : undefined;

/** Opens a link in the system browser on desktop. */
export function openLink(url: string) {
  if (desktop) desktop.openExternal(url);
  else window.open(url, "_blank", "noopener");
}
