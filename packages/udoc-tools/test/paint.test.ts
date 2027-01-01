/**
 * Tests for the one fill every tool takes: each kind lowered to a drawing's
 * fill and read back as it was given, a fill that can't be said so read as
 * its kind, and a tool's fill taking only the kinds it's given.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { PaintFill, PaintGradientFill } from "@docmentis/udoc-wasm";

import { type Fill, GRADIENTS, PATTERNS, fillInput, paintFill, readFill } from "../src/paint.ts";

/** Colors resolved as a theme's shaded one paints. */
const resolve = () => "#abcdef";

const stops = [
    { color: "accent1", position: 0 },
    { color: "#FF0000", position: 100 },
];

test("each kind of fill is lowered to a drawing's and read back as it was given", () => {
    const fills: Fill[] = [
        "none",
        "#FF8000",
        "accent2",
        { gradient: { type: "linear", angle: 45, stops } },
        { gradient: { type: "radial", from: "topLeft", stops } },
        { gradient: { type: "rectangular", from: "center", stops } },
        { pattern: { pattern: "smallCheckerBoard", color: "text1", background: "#FFFFFF" } },
    ];
    for (const fill of fills) {
        assert.deepEqual(readFill(paintFill(fill as Exclude<Fill, { picture: unknown }>), resolve), fill);
    }
});

test("a gradient runs 90° unless told, spreads from the center unless told, and takes its stops in order", () => {
    const fill = paintFill({
        gradient: {
            type: "radial",
            stops: [
                { color: "#FFFFFF", position: 80 },
                { color: "#000000", position: 20 },
            ],
        },
    });
    assert.deepEqual(fill, {
        gradient: {
            stops: [
                { position: 0.2, color: { base: { sRgb: { r: 0, g: 0, b: 0 } }, transforms: [] } },
                { position: 0.8, color: { base: { sRgb: { r: 255, g: 255, b: 255 } }, transforms: [] } },
            ],
            shade: { path: { kind: "circle", fillTo: { left: 0.5, top: 0.5, right: 0.5, bottom: 0.5 } } },
            tileRect: null,
            flip: "none",
            rotateWithShape: true,
        },
    });
    const linear = paintFill({ gradient: { type: "linear", stops } }) as { gradient: PaintGradientFill };
    assert.deepEqual(linear.gradient.shade, { linear: { angle: 90, scaled: false } });
});

test("a fill the tools can't say reads as its kind, and a group's as nothing", () => {
    const gradient = (shade: unknown) =>
        ({
            gradient: {
                stops: [{ position: 0, color: { base: { scheme: "accent1" }, transforms: [] } }],
                shade,
                tileRect: null,
                flip: "none",
                rotateWithShape: true,
            },
        }) as PaintFill;
    assert.equal(readFill(gradient({ path: { kind: "shape", fillTo: null } }), resolve), "gradient");
    const off = { left: 0.2, top: 0.3, right: 0.8, bottom: 0.7 };
    assert.equal(readFill(gradient({ path: { kind: "circle", fillTo: off } }), resolve), "gradient");
    // No inset rectangle spreads from the center.
    assert.deepEqual(readFill(gradient({ path: { kind: "rect", fillTo: null } }), resolve), {
        gradient: { type: "rectangular", from: "center", stops: [{ color: "accent1", position: 0 }] },
    });
    // A stop's color nothing resolves, a placeholder's outside a style.
    const placeholder = {
        gradient: {
            stops: [{ position: 0, color: { base: { scheme: "placeholder" }, transforms: [] } }],
            shade: { linear: { angle: 0, scaled: false } },
            tileRect: null,
            flip: "none",
            rotateWithShape: true,
        },
    } as PaintFill;
    assert.equal(
        readFill(placeholder, () => undefined),
        "gradient",
    );
    const blip = { blip: { blip: { embed: "i1" }, sourceRect: null, mode: { stretch: null } } } as unknown as PaintFill;
    assert.equal(readFill(blip, resolve), "picture");
    assert.equal(readFill("slideBackground", resolve), "slideBackground");
    assert.equal(readFill("group", resolve), undefined);
});

test("a tool's fill takes only the kinds it's given", () => {
    const gradient = { gradient: { type: "radial", stops } };
    const pattern = { pattern: { pattern: "pct5", color: "#000000", background: "#FFFFFF" } };
    const picture = { picture: { data: "UE5H", mimeType: "image/png" } };
    const colorOnly = fillInput({ none: true });
    assert.ok(colorOnly.safeParse("none").success);
    assert.ok(colorOnly.safeParse("accent1").success);
    for (const fill of [gradient, pattern, picture, "red"]) assert.ok(!colorOnly.safeParse(fill).success);
    const cells = fillInput({ gradients: ["linear", "rectangular"], patterns: ["pct20"] });
    assert.ok(!cells.safeParse("none").success);
    assert.ok(!cells.safeParse(gradient).success);
    assert.ok(!cells.safeParse(pattern).success);
    assert.ok(cells.safeParse({ gradient: { type: "rectangular", from: "bottomRight", stops } }).success);
    const every = fillInput({ none: true, gradients: GRADIENTS, patterns: PATTERNS, picture: true });
    for (const fill of [gradient, pattern, picture]) assert.ok(every.safeParse(fill).success, JSON.stringify(fill));
    assert.ok(!every.safeParse({ gradient: { type: "linear", stops: stops.slice(0, 1) } }).success);
});
