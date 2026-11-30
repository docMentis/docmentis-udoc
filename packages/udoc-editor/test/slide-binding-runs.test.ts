/**
 * A deck's slide binding places as the thumbnails bracket them: a run for
 * each, and for each of a choice's options and its otherwise, a step of its
 * choice's bracket, each labelled by what it binds.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Binding, SlideBindingRange } from "@docmentis/udoc-wasm";
import { slideBindingRuns } from "../src/slide-binding-runs.ts";

/** A binding's kind, as a label. */
const label = (binding: Binding): string => Object.keys(binding)[0]!;

test("a repeat over slides is a run of its slides, labelled as its bar", () => {
    const ranges: SlideBindingRange[] = [
        {
            id: "r",
            binding: { repeat: { item: "fund", path: "funds" } },
            depth: 0,
            slides: { start: 1, end: 3 },
            options: [],
            otherwise: null,
        },
    ];
    assert.deepEqual(slideBindingRuns(ranges, label), [
        { id: "r", start: 1, end: 3, depth: 0, label: "repeat", part: false },
    ]);
});

test("a choice's options and its otherwise are steps of its bracket", () => {
    const ranges: SlideBindingRange[] = [
        {
            id: "k",
            binding: { choice: { path: "mandate.kind" } },
            depth: 1,
            slides: { start: 4, end: 7 },
            options: [{ id: "a", binding: { values: ["pooled"] }, slides: { start: 4, end: 5 } }],
            otherwise: { id: "o", slides: { start: 5, end: 7 } },
        },
    ];
    const runs = slideBindingRuns(ranges, label);
    assert.deepEqual(
        runs.map(({ id, start, end, depth, part }) => ({ id, start, end, depth, part })),
        [
            { id: "k", start: 4, end: 7, depth: 1, part: false },
            { id: "a", start: 4, end: 5, depth: 1, part: true },
            { id: "o", start: 5, end: 7, depth: 1, part: true },
        ],
    );
    assert.deepEqual(
        runs.map((run) => run.label),
        ["choice", "option", "otherwise"],
    );
});

test("an empty slide binding place is a run holding no slide, its parts no steps", () => {
    const ranges: SlideBindingRange[] = [
        {
            id: "k",
            binding: { choice: { path: "mandate.kind" } },
            depth: 0,
            slides: { start: 2, end: 2 },
            options: [{ id: "a", binding: { values: ["pooled"] }, slides: { start: 2, end: 2 } }],
            otherwise: null,
        },
    ];
    assert.deepEqual(slideBindingRuns(ranges, label), [
        { id: "k", start: 2, end: 2, depth: 0, label: "choice", part: false },
    ]);
});
