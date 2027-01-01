// Which theme shows, light or dark, and when the system changes that.

import type { ThemeMode } from "./state.js";

const DARK = "(prefers-color-scheme: dark)";
const FORCED_COLORS = "(forced-colors: active)";

/** Whether `theme` shows dark. In forced colors (Windows' high contrast mode) the colors are
 *  the system's, so it is as dark as they are, whatever `theme` says. */
export function resolveIsDark(theme: ThemeMode): boolean {
    if (theme === "system" || matchMedia(FORCED_COLORS).matches) return matchMedia(DARK).matches;
    return theme === "dark";
}

/** Calls `changed` as the system turns dark or light, or forced colors on or off. Returns what
 *  stops it. */
export function onSystemThemeChange(changed: () => void): () => void {
    const queries = [matchMedia(DARK), matchMedia(FORCED_COLORS)];
    for (const query of queries) query.addEventListener("change", changed);
    return () => {
        for (const query of queries) query.removeEventListener("change", changed);
    };
}
