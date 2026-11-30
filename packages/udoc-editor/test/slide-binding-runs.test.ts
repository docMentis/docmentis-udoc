/**
 * A deck's slide binding places as the thumbnails bracket them: a run for
 * each, and for each of a choice's options and its otherwise, a step of its
 * choice's bracket, each labelled by what it binds.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Binding, SlideBindingRange } from "@docmentis/udoc-wasm";
import { listSlideChoice, slideBindingPartSlides, slideBindingRuns, slidePlacesAt } from "../src/slide-binding-runs.ts";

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

test("a slide is in the slide binding places around it, outermost first, and a choice's part", () => {
    const ranges: SlideBindingRange[] = [
        {
            id: "r",
            binding: { repeat: { item: "fund", path: "funds" } },
            depth: 0,
            slides: { start: 1, end: 5 },
            options: [],
            otherwise: null,
        },
        {
            id: "k",
            binding: { choice: { path: "fund.kind" } },
            depth: 1,
            slides: { start: 2, end: 5 },
            options: [{ id: "a", binding: { values: ["pooled"] }, slides: { start: 2, end: 3 } }],
            otherwise: { id: "o", slides: { start: 3, end: 5 } },
        },
        {
            id: "e",
            binding: { condition: { not: false, path: "deal.global" } },
            depth: 0,
            slides: { start: 5, end: 5 },
            options: [],
            otherwise: null,
        },
    ];
    assert.deepEqual(
        slidePlacesAt(ranges, 4).map((place) => [place.id, place.part?.id ?? null]),
        [
            ["r", null],
            ["k", "o"],
        ],
    );
    assert.deepEqual(slidePlacesAt(ranges, 2)[1]?.part, { id: "a", binding: { option: { values: ["pooled"] } } });
    assert.deepEqual(slidePlacesAt(ranges, 0), []);
    assert.deepEqual(slidePlacesAt(ranges, 5), [], "an empty one holds no slide");
});

test("a choice of slides is listed with its parts, the one a slide is in shown", () => {
    const ranges: SlideBindingRange[] = [
        {
            id: "k",
            binding: { choice: { path: "mandate.kind" } },
            depth: 0,
            slides: { start: 2, end: 6 },
            options: [
                { id: "a", binding: { values: ["pooled"] }, slides: { start: 2, end: 3 } },
                { id: "b", binding: { values: ["segregated"] }, slides: { start: 3, end: 5 } },
            ],
            otherwise: { id: "o", slides: { start: 5, end: 6 } },
        },
    ];
    const listed = listSlideChoice(ranges, "k", 4);
    assert.deepEqual(
        listed?.options.map((option) => option.id),
        [{ slides: { id: "a" } }, { slides: { id: "b" } }],
    );
    assert.deepEqual(listed?.otherwise, { slides: { id: "o" } });
    assert.deepEqual(listed?.shown, { option: { slides: { id: "b" } } });
    assert.deepEqual(listSlideChoice(ranges, "k", 5)?.shown, { otherwise: { slides: { id: "o" } } });
    assert.deepEqual(listSlideChoice(ranges, "k", 0)?.shown, { option: { slides: { id: "a" } } });
    assert.equal(listSlideChoice(ranges, "a", 2), null, "an option is no choice");
    assert.deepEqual(slideBindingPartSlides(ranges, "b"), { start: 3, end: 5 });
    assert.deepEqual(slideBindingPartSlides(ranges, "o"), { start: 5, end: 6 });
    assert.equal(slideBindingPartSlides(ranges, "k"), null);
});
