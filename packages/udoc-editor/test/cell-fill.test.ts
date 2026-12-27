import { test } from "node:test";
import assert from "node:assert/strict";
import type { ResolvedGridFill } from "@docmentis/udoc-wasm";
import { gridFillOf, shownCellFill } from "../src/cell-fill.ts";

const RED = { r: 255, g: 0, b: 0 };
const BLUE = { r: 0, g: 0, b: 255 };
const grid = (rgb: number) => ({ value: { rgb }, tint: 0 });

/** What a cell shows of `fill`, as the panel gives it back. */
function given(fill: ResolvedGridFill) {
    const shown = shownCellFill(fill);
    return shown && gridFillOf(shown.fill);
}

test("a cell's fill is given back as it was shown", () => {
    assert.equal(given("none"), null);
    assert.deepEqual(given({ solid: RED }), { pattern: { pattern: "solid", foreground: grid(0xffff0000) } });
    const pattern = { pattern: "darkTrellis", foreground: RED, background: BLUE } as const;
    assert.deepEqual(given({ pattern }), {
        pattern: { pattern: "darkTrellis", foreground: grid(0xffff0000), background: grid(0xff0000ff) },
    });
});

test("a cell's gradient keeps its line, or the point it spreads from", () => {
    const stops: [number, typeof RED][] = [
        [0, RED],
        [1, BLUE],
    ];
    const written = [
        { position: 0, color: grid(0xffff0000) },
        { position: 1, color: grid(0xff0000ff) },
    ];
    const none = { left: 0, top: 0, right: 0, bottom: 0 };
    const linear = { kind: "linear", degree: 45, ...none } as const;
    assert.deepEqual(given({ gradient: { ...linear, stops } }), { gradient: { ...linear, stops: written } });
    const corner = { kind: "path", degree: 0, left: 1, top: 0, right: 1, bottom: 0 } as const;
    assert.deepEqual(given({ gradient: { ...corner, stops } }), { gradient: { ...corner, stops: written } });
});
