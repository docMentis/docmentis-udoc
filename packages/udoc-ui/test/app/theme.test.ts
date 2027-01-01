/** Which theme shows, by what is set and by what the system says. */

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { onSystemThemeChange, resolveIsDark } from "../../src/app/theme.ts";

const DARK = "(prefers-color-scheme: dark)";
const FORCED_COLORS = "(forced-colors: active)";

/** The system: what each media query matches, and who listens to it. */
let matches: Record<string, boolean>;
let listeners: Record<string, Set<() => void>>;

beforeEach(() => {
    matches = { [DARK]: false, [FORCED_COLORS]: false };
    listeners = { [DARK]: new Set(), [FORCED_COLORS]: new Set() };
    Object.assign(globalThis, {
        matchMedia: (query: string) => ({
            matches: matches[query],
            addEventListener: (_type: string, listener: () => void) => listeners[query]!.add(listener),
            removeEventListener: (_type: string, listener: () => void) => listeners[query]!.delete(listener),
        }),
    });
});

test("a theme that is set shows whatever the system's is, and system follows it", () => {
    for (const dark of [false, true]) {
        matches[DARK] = dark;
        assert.equal(resolveIsDark("light"), false);
        assert.equal(resolveIsDark("dark"), true);
        assert.equal(resolveIsDark("system"), dark);
    }
});

test("in forced colors every theme is as dark as the system's colors", () => {
    matches[FORCED_COLORS] = true;
    for (const dark of [false, true]) {
        matches[DARK] = dark;
        for (const theme of ["light", "dark", "system"] as const) assert.equal(resolveIsDark(theme), dark);
    }
});

test("a change of either is told, until that is stopped", () => {
    let calls = 0;
    const stop = onSystemThemeChange(() => calls++);
    for (const query of [DARK, FORCED_COLORS]) for (const listener of listeners[query]!) listener();
    assert.equal(calls, 2);
    stop();
    assert.equal(listeners[DARK]!.size + listeners[FORCED_COLORS]!.size, 0);
});
