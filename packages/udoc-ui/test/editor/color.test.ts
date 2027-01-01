/**
 * The custom colour picker's arithmetic: the hex a reader types, read the ways
 * a reader writes one, and HSV to and from hex — the square and strip the
 * picker drags agreeing with the hex it shows. Then the contrast that a
 * document's own colours are held to where the UI shows them.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
    blackOrWhiteOn,
    contrastRatio,
    hexToHsv,
    hsvToHex,
    mixColors,
    outlineItemColor,
    parseHex,
    readableOn,
    rgbToHex,
    sheetTabColors,
} from "../../src/app/color.ts";

test("a hex is read with or without its #, short or long, in either case", () => {
    assert.equal(parseHex("#FF8800"), "#ff8800");
    assert.equal(parseHex("ff8800"), "#ff8800");
    assert.equal(parseHex(" #f80 "), "#ff8800");
    assert.equal(parseHex("F80"), "#ff8800");
});

test("what is not a hex is refused", () => {
    for (const text of ["", "#", "#ff88", "#ff88000", "#gg0000", "red", "rgb(255, 0, 0)"]) {
        assert.equal(parseHex(text), null, text);
    }
});

test("the primaries and greys land where the picker draws them", () => {
    assert.deepEqual(hexToHsv("#ff0000"), { h: 0, s: 1, v: 1 });
    assert.deepEqual(hexToHsv("#00ff00"), { h: 120, s: 1, v: 1 });
    assert.deepEqual(hexToHsv("#0000ff"), { h: 240, s: 1, v: 1 });
    assert.deepEqual(hexToHsv("#000000"), { h: 0, s: 0, v: 0 });
    assert.deepEqual(hexToHsv("#ffffff"), { h: 0, s: 0, v: 1 });
    assert.equal(hsvToHex({ h: 300, s: 1, v: 1 }), "#ff00ff");
    assert.equal(hsvToHex({ h: 37, s: 0, v: 0.5 }), "#808080");
});

test("every hex comes back from HSV as itself", () => {
    for (let n = 0; n < 0x1000000; n += 0x010203) {
        const hex = rgbToHex(n >> 16, (n >> 8) & 0xff, n & 0xff);
        assert.equal(hsvToHex(hexToHsv(hex)), hex);
    }
});

test("channels out of range are clamped", () => {
    assert.equal(rgbToHex(-3, 255.4, 300), "#00ffff");
});

/** The panel, in the light theme and the dark. */
const PANELS = ["#f3f3f3", "#252525"];
/** The web-safe colours: every sixth of the cube. */
const LEVELS = ["00", "33", "66", "99", "cc", "ff"];
const WEB_SAFE = LEVELS.flatMap((r) => LEVELS.flatMap((g) => LEVELS.map((b) => `#${r}${g}${b}`)));

test("contrast is counted as WCAG counts it, whichever colour comes first", () => {
    assert.equal(contrastRatio("#000000", "#ffffff").toFixed(2), "21.00");
    assert.equal(contrastRatio("#ffffff", "#000000").toFixed(2), "21.00");
    assert.equal(contrastRatio("#ff0000", "#ff0000"), 1);
    assert.equal(contrastRatio("#777777", "#ffffff").toFixed(2), "4.48");
    assert.equal(contrastRatio("#ff0000", "#ffffff").toFixed(2), "4.00");
});

test("a mix takes its share of each colour", () => {
    assert.equal(mixColors("#ff0000", 0.5, "#0000ff"), "#800080");
    assert.equal(mixColors("#123456", 1, "#ffffff"), "#123456");
    assert.equal(mixColors("#123456", 0, "#ffffff"), "#ffffff");
});

test("black or white reads on any colour", () => {
    for (const hex of WEB_SAFE) assert.ok(contrastRatio(blackOrWhiteOn(hex), hex) >= 4.5, hex);
    assert.equal(blackOrWhiteOn("#ff0000"), "#000000");
    assert.equal(blackOrWhiteOn("#0000ff"), "#ffffff");
});

test("a colour that reads is left as it is", () => {
    assert.equal(readableOn("#000080", "#f3f3f3"), "#000080");
    assert.equal(readableOn("#ffff00", "#252525"), "#ffff00");
});

test("a faint colour is brought to where it reads, and keeps its hue", () => {
    for (const panel of PANELS) {
        for (const hex of WEB_SAFE)
            assert.ok(contrastRatio(readableOn(hex, panel), panel) >= 4.5, `${hex} on ${panel}`);
    }
    const yellow = hexToHsv(readableOn("#ffff00", "#f3f3f3"));
    assert.ok(Math.abs(yellow.h - 60) < 1 && yellow.s > 0.99);
    const navy = hexToHsv(readableOn("#000080", "#252525"));
    assert.ok(Math.abs(navy.h - 240) < 1);
    // No darker than it needs to be.
    assert.ok(contrastRatio(readableOn("#ffff00", "#f3f3f3"), "#f3f3f3") < 4.8);
});

test("an outline item of any colour reads on the panel, with the pointer over it too", () => {
    for (const [panel, ink] of [
        ["#f3f3f3", "#1f1f1f"],
        ["#252525", "#e8e8e8"],
    ] as const) {
        const hovered = mixColors(ink, 0.06, panel);
        for (const hex of WEB_SAFE) {
            const shown = outlineItemColor(hex, panel);
            assert.ok(contrastRatio(shown, panel) >= 4.5, `${hex} on ${panel}`);
            assert.ok(contrastRatio(shown, hovered) >= 4.5, `${hex} on ${panel}, hovered`);
        }
    }
});

test("one that reads keeps its colour, and so does any on a panel that isn't known", () => {
    assert.equal(outlineItemColor("#000080", "#f3f3f3"), "#000080");
    assert.equal(outlineItemColor("#ffff00", "#252525"), "#ffff00");
    assert.equal(outlineItemColor("#ffff00", null), "#ffff00");
});

test("a sheet tab's label reads on it, open and closed", () => {
    for (const background of [...PANELS, null]) {
        for (const hex of WEB_SAFE) {
            const { open, closed } = sheetTabColors(hex, background);
            assert.equal(open.fill, hex);
            assert.ok(contrastRatio(open.label, open.fill) >= 4.5, `${hex}, open`);
            assert.ok(contrastRatio(closed.label, closed.fill) >= 4.5, `${hex}, closed on ${background}`);
        }
    }
});

test("a closed tab is half its colour over the status bar", () => {
    assert.equal(sheetTabColors("#ff0000", "#f3f3f3").closed.fill, "#f97a7a");
    assert.equal(sheetTabColors("#ff0000", null).closed.fill, "#ff0000");
});
