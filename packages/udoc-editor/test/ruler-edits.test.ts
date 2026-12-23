/**
 * What a drop on the ruler sends: the edit each control's move means to each
 * doc type, read off the guide and the selection's values, and whether the
 * control takes a drag at all.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Guide } from "@docmentis/udoc-wasm";
import type { SelectionCapabilities } from "@docmentis/udoc-ui/internal";

import { EMPTY_SELECTION_RULER, rulerEdit, rulerMovable } from "../src/ruler-edits.ts";
import type { SelectionRuler } from "../src/ruler-edits.ts";

type RulerGuide = Extract<Guide, { type: "ruler" }>;

/** A Letter page with 1" margins, the rulers' zero at the text area's corner. */
const GUIDE: RulerGuide = {
    type: "ruler",
    horizontal: { origin: 100, page: { start: -72, end: 540 }, margins: { start: 0, end: 468 } },
    vertical: { origin: 50, page: { start: -72, end: 720 }, margins: { start: 0, end: 648 } },
    text: {
        firstLine: 18,
        left: 0,
        right: 468,
        column: { start: 0, end: 468 },
        columns: [{ start: 0, end: 468 }],
        tabs: [{ position: 425, alignment: "right" }],
        defaultTab: 36,
    },
};

/** A cleared stop and a dot-leader right stop, in a shape with the default
 *  insets. */
const RULER: SelectionRuler = {
    tabStops: [
        { position: 36, alignment: "clear", leader: "none" },
        { position: 425, alignment: "right", leader: "dot" },
    ],
    insetLeft: 7.2,
    insetTop: 3.6,
    insetRight: 7.2,
    insetBottom: 3.6,
};

function caps(...allowed: string[]): SelectionCapabilities {
    return { count: 1, copyable: false, allowed };
}

test("each indent marker moves the indents Word's does", () => {
    const indent = (indent: "firstLine" | "hanging" | "left" | "right", by: number) =>
        rulerEdit({ control: { kind: "indent", indent }, by }, GUIDE, "wordprocessing", RULER, null);
    assert.deepEqual(indent("firstLine", 9), {
        family: "text",
        kind: "patchParagraphProperties",
        properties: { props: [{ indentFirstLine: 27 }] },
    });
    // The hanging indent's lines move; the first line stays where it was.
    assert.deepEqual(indent("hanging", 9), {
        family: "text",
        kind: "patchParagraphProperties",
        properties: { props: [{ indentLeft: 9 }, { indentFirstLine: 9 }] },
    });
    assert.deepEqual(indent("left", 9), {
        family: "text",
        kind: "patchParagraphProperties",
        properties: { props: [{ indentLeft: 9 }] },
    });
    // The right indent is measured in from the right: moving it right lessens it.
    assert.deepEqual(indent("right", 9), {
        family: "text",
        kind: "patchParagraphProperties",
        properties: { props: [{ indentRight: -9 }] },
    });
});

test("an indent marker reads its indent off the column the ruler's zero stands on", () => {
    // The second of two columns: the zero on its start, its end 3" along, the
    // page's margins measured back past the first.
    const second: RulerGuide = {
        ...GUIDE,
        horizontal: { origin: 352, page: { start: -324, end: 288 }, margins: { start: -252, end: 216 } },
        text: {
            firstLine: 36,
            left: 18,
            right: 207,
            column: { start: 0, end: 216 },
            columns: [
                { start: -252, end: -36 },
                { start: 0, end: 216 },
            ],
            tabs: [],
            defaultTab: 36,
        },
    };
    const indent = (indent: "firstLine" | "hanging" | "left" | "right", by: number) =>
        rulerEdit({ control: { kind: "indent", indent }, by }, second, "wordprocessing", EMPTY_SELECTION_RULER, null);
    assert.deepEqual(indent("left", 9), {
        family: "text",
        kind: "patchParagraphProperties",
        properties: { props: [{ indentLeft: 27 }] },
    });
    assert.deepEqual(indent("firstLine", 9), {
        family: "text",
        kind: "patchParagraphProperties",
        properties: { props: [{ indentFirstLine: 27 }] },
    });
    assert.deepEqual(indent("hanging", 9), {
        family: "text",
        kind: "patchParagraphProperties",
        properties: { props: [{ indentLeft: 27 }, { indentFirstLine: 9 }] },
    });
    assert.deepEqual(indent("right", -9), {
        family: "text",
        kind: "patchParagraphProperties",
        properties: { props: [{ indentRight: 18 }] },
    });
});

test("a moved Word tab stop is cleared where it stood; a slide's is not", () => {
    const tab = { kind: "tab", index: 0 } as const;
    assert.deepEqual(rulerEdit({ control: tab, by: -25 }, GUIDE, "wordprocessing", RULER, null), {
        family: "text",
        kind: "patchParagraphProperties",
        properties: {
            props: [
                {
                    tabStops: [
                        { position: 36, alignment: "clear", leader: "none" },
                        { position: 400, alignment: "right", leader: "dot" },
                        { position: 425, alignment: "clear", leader: "none" },
                    ],
                },
            ],
        },
    });
    assert.deepEqual(rulerEdit({ control: tab, by: -25 }, GUIDE, "presentation", RULER, null), {
        family: "text",
        kind: "patchParagraphProperties",
        properties: {
            props: [
                {
                    tabStops: [
                        { position: 36, alignment: "clear", leader: "none" },
                        { position: 400, alignment: "right", leader: "dot" },
                    ],
                },
            ],
        },
    });
});

test("a Word margin edge sets the section's page margin on its side", () => {
    const margin = (edge: "left" | "top" | "right" | "bottom", by: number) =>
        rulerEdit({ control: { kind: "margin", edge }, by }, GUIDE, "wordprocessing", RULER, null);
    assert.deepEqual(margin("left", 18), { family: "section", kind: "patchSectionPageMargins", left: 90 });
    assert.deepEqual(margin("right", -18), { family: "section", kind: "patchSectionPageMargins", right: 90 });
    assert.deepEqual(margin("top", 9), { family: "section", kind: "patchSectionPageMargins", top: 81 });
    assert.deepEqual(margin("bottom", 9), { family: "section", kind: "patchSectionPageMargins", bottom: 63 });
});

test("a Word header or footer's vertical margin edges set its distance and the body's margin", () => {
    // A header half an inch down, the body from an inch: the vertical ruler runs between them.
    const header: RulerGuide = { ...GUIDE, vertical: { ...GUIDE.vertical, margins: { start: -36, end: 0 } } };
    const footer: RulerGuide = { ...GUIDE, vertical: { ...GUIDE.vertical, margins: { start: 648, end: 684 } } };
    const margin = (guide: RulerGuide, band: "header" | "footer", edge: "left" | "top" | "bottom", by: number) =>
        rulerEdit({ control: { kind: "margin", edge }, by }, guide, "wordprocessing", RULER, band);
    assert.deepEqual(margin(header, "header", "top", 9), {
        family: "section",
        kind: "patchSectionPageMargins",
        header: 45,
    });
    assert.deepEqual(margin(header, "header", "bottom", 9), {
        family: "section",
        kind: "patchSectionPageMargins",
        top: 81,
    });
    assert.deepEqual(margin(footer, "footer", "top", 9), {
        family: "section",
        kind: "patchSectionPageMargins",
        bottom: 63,
    });
    assert.deepEqual(margin(footer, "footer", "bottom", -9), {
        family: "section",
        kind: "patchSectionPageMargins",
        footer: 45,
    });
    assert.deepEqual(
        margin(header, "header", "left", 18),
        { family: "section", kind: "patchSectionPageMargins", left: 90 },
        "the horizontal edges set the page's margins, as in the body",
    );
});

test("a slide's margin edge sets its shape's text inset", () => {
    const margin = (edge: "left" | "right", by: number) =>
        rulerEdit({ control: { kind: "margin", edge }, by }, GUIDE, "presentation", RULER, null);
    assert.deepEqual(margin("left", 3.6), {
        family: "shape",
        kind: "patchShapeTextBodyProperties",
        properties: { insetLeft: 7.2 + 3.6 },
    });
    assert.deepEqual(margin("right", 3.6), {
        family: "shape",
        kind: "patchShapeTextBodyProperties",
        properties: { insetRight: 7.2 - 3.6 },
    });
});

test("a PDF margin edge sets the box's side in page-local points, but not its bottom", () => {
    const margin = (edge: "left" | "bottom", by: number) =>
        rulerEdit({ control: { kind: "margin", edge }, by }, GUIDE, "portable", EMPTY_SELECTION_RULER, null);
    assert.deepEqual(margin("left", 10), {
        family: "object",
        kind: "resizeTextBox",
        frame: { x0: 82, y0: 72, x1: 540, y1: 720 },
    });
    assert.equal(margin("bottom", 10), null, "the box's height follows its lines");
});

test("a control moves only where its edit is gated on, and a tab stop where the tab stops agree", () => {
    const left = { kind: "indent", indent: "left" } as const;
    const tab = { kind: "tab", index: 0 } as const;
    const edge = { kind: "margin", edge: "left" } as const;
    const paragraphs = caps("text.patchParagraphProperties");
    assert.ok(rulerMovable(left, GUIDE, "wordprocessing", paragraphs, RULER, null));
    assert.ok(!rulerMovable(left, GUIDE, "wordprocessing", caps(), RULER, null), "gated off");
    assert.ok(
        rulerMovable(left, GUIDE, "wordprocessing", paragraphs, EMPTY_SELECTION_RULER, null),
        "an indent marker moves whatever the selected paragraphs hold",
    );
    assert.ok(rulerMovable(tab, GUIDE, "wordprocessing", paragraphs, RULER, null));
    assert.ok(
        !rulerMovable(tab, GUIDE, "wordprocessing", paragraphs, { ...RULER, tabStops: null }, null),
        "the paragraphs disagree on their tab stops",
    );
    assert.ok(rulerMovable(edge, GUIDE, "wordprocessing", caps("section.patchSectionPageMargins"), RULER, null));
    assert.ok(rulerMovable(edge, GUIDE, "presentation", caps("shape.patchShapeTextBodyProperties"), RULER, null));
    assert.ok(rulerMovable(edge, GUIDE, "portable", caps("object.resizeTextBox"), EMPTY_SELECTION_RULER, null));
    assert.ok(
        !rulerMovable(edge, GUIDE, "portable", caps("section.patchSectionPageMargins"), EMPTY_SELECTION_RULER, null),
    );
});
