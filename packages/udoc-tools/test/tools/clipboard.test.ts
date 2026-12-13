/**
 * `copy_of` and `paste_at`: what's copied, named by the reads' addresses, read
 * through the engine's `copyOf` without selecting it; the session's own
 * clipboard, each copy taking the place of the one before; a paste through
 * `pasteAt` where it's asked for, answered with where it pasted; nothing to
 * copy, nothing copied yet and a paste that pastes nothing refused, and one of
 * what each takes given; and, live, the demo's samples in every doc type, the
 * selection where it was.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocFragment, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../src/call.ts";
import { columnName, placeOf } from "../../src/tools/spreadsheet/a1.ts";
import { wordprocessingText } from "../../src/tools/wordprocessing/text.ts";
import { live, withSample } from "../live.ts";
import { VERSION, firstSection } from "../model.ts";

/** The engine's id for a cell, as the stand-in gives it: its A1 row number and column letters. */
function ref(address: string): { row: string; column: string } {
    const place = placeOf(address)!;
    return { row: String(place.row), column: columnName(place.column) };
}

/** A block of cells of sheet `s1` selected, as the editor holds it, its top-left cell active. */
function block(from: string, to = from): UDocSelection {
    const [first, last] = [ref(from), ref(to)];
    const ranges = [{ firstRow: first.row, firstCol: first.column, lastRow: last.row, lastCol: last.column }];
    return { spreadsheet: { cells: { sheet: "s1", ranges, activeRange: 0, activeCell: first, entry: null } } };
}

/**
 * A stand-in workbook with one sheet, `Sales`: its `copyOf` keeping what it's
 * asked to copy and giving a fragment of its own each time, none where
 * `copies` is false; its `pasteAt` keeping each paste and giving back its
 * target as what it pasted, none where `pastes` is false.
 */
function workbook({ copies = true, pastes = true } = {}) {
    const copied: UDocSelection[] = [];
    const pasted: [number, UDocSelection, UDocFragment][] = [];
    const session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        fontStandIns: () => [],
        planeCount: () => 1,
        planeName: () => "Sales",
        copyOf: (selection: UDocSelection) => {
            copied.push(selection);
            return copies ? ({ copy: copied.length } as unknown as UDocFragment) : undefined;
        },
        plainText: (fragment: UDocFragment) => `copy ${(fragment as unknown as { copy: number }).copy}`,
        pasteAt: (viewer: number, target: UDocSelection, fragment: UDocFragment) => {
            pasted.push([viewer, target, fragment]);
            return pastes ? target : undefined;
        },
        spreadsheet: {
            model: {
                root: {
                    sheetList: () => ({ sheets: [{ id: "s1", name: "Sales" }] }),
                    sheetIdByIndex: () => "s1",
                },
                sheet: () => ({
                    cellRef: (address: string) => ref(address),
                    cellAddress: ({ row, column }: { row: string; column: string }) => `${column}${row}`,
                }),
            },
        },
    } as unknown as WasmSession;
    return { session, copied, pasted };
}

/** What's selected in the editor shared, as get_editor_state tells it in shared mode. */
async function selectedNow(session: WasmSession) {
    const { editor } = await callTool(session, "get_editor_state", {}, { mode: "shared" });
    return editor !== undefined && "selected" in editor ? editor.selected : undefined;
}

/** The deck's slides' ids, in order. */
async function slideIds(session: WasmSession): Promise<string[]> {
    const structure = await callTool(session, "get_structure", {});
    assert.ok("slides" in structure);
    return structure.slides.map(({ id }) => id);
}

test("copy copies a block without selecting it, and paste pastes it where asked, answering where", async () => {
    const { session, copied, pasted } = workbook();
    assert.deepEqual(await callTool(session, "copy_of", { sheet: "Sales", range: "b2:c3" }), {
        text: "copy 1",
        version: VERSION,
    });
    assert.deepEqual(copied, [block("B2", "C3")]);
    assert.deepEqual(await callTool(session, "paste_at", { sheet: "Sales", range: "E5" }), {
        pasted: { cells: { sheet: "Sales", ranges: ["E5"], active: "E5" } },
        version: VERSION,
    });
    assert.deepEqual(pasted, [[0, block("E5"), { copy: 1 }]]);
});

test("a copy takes the place of the one before, and pastes as often as asked", async () => {
    const { session, pasted } = workbook();
    await callTool(session, "copy_of", { sheet: "Sales", range: "A1" });
    await callTool(session, "copy_of", { sheet: "Sales", range: "B1" });
    await callTool(session, "paste_at", { sheet: "Sales", range: "C1" });
    await callTool(session, "paste_at", { sheet: "Sales", range: "D1:E2" });
    assert.deepEqual(
        pasted.map(([, target, fragment]) => [target, fragment]),
        [
            [block("C1"), { copy: 2 }],
            [block("D1", "E2"), { copy: 2 }],
        ],
    );
});

test("nothing there to copy, nothing copied yet and a paste that pastes nothing are refused", async () => {
    const empty = workbook({ copies: false });
    await assert.rejects(callTool(empty.session, "paste_at", { sheet: "Sales", range: "A1" }), {
        code: "empty_clipboard",
    });
    assert.deepEqual(empty.pasted, []);
    await assert.rejects(callTool(empty.session, "copy_of", { sheet: "Sales", range: "A1" }), {
        code: "nothing_copied",
    });
    await assert.rejects(callTool(empty.session, "paste_at", { sheet: "Sales", range: "A1" }), {
        code: "empty_clipboard",
    });
    const refusing = workbook({ pastes: false });
    await callTool(refusing.session, "copy_of", { sheet: "Sales", range: "A1" });
    await assert.rejects(callTool(refusing.session, "paste_at", { sheet: "Sales", range: "B1" }), {
        code: "not_pasted",
        message: "What was copied doesn't paste there: copied cells paste over a worksheet's cells.",
    });
    await assert.rejects(callTool(refusing.session, "copy_of", { sheet: "Costs", range: "A1" }), { code: "no_sheet" });
    await assert.rejects(callTool(refusing.session, "copy_of", { sheet: "Sales", range: "C:C" }), {
        code: "bad_range",
    });
});

test("copy takes one of what it copies, and paste one place", async () => {
    const pdf = { docType: () => "portable", frontier: () => VERSION } as unknown as WasmSession;
    await assert.rejects(callTool(pdf, "copy_of", {}), {
        code: "bad_input",
        message: "Give one of `pages`, `objects`, `annotations`: what to copy.",
    });
    await assert.rejects(callTool(pdf, "copy_of", { pages: [1], objects: { page: 1, objects: ["o1"] } }), {
        code: "bad_input",
    });
    const deck = { docType: () => "presentation", frontier: () => VERSION } as unknown as WasmSession;
    await assert.rejects(callTool(deck, "paste_at", {}), {
        code: "bad_input",
        message: "Give one of `shapes`, `text`, `cells`: where to paste.",
    });
});

test(
    "live: the sample Word document's heading, cells and picture copied and pasted, the caret kept",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const { section, blocks } = await firstSection(session);
            const at = [{ section }] as [{ section: string }];
            const heading = blocks.find(({ text }) => text === "2.1 Background")!;
            const figure = blocks.find(({ text }) => text?.startsWith("Figure 1."))!;
            const after = blocks.find(({ text }) => text?.startsWith("Authorized under"))!;
            // The person's caret, in a paragraph after where the paste goes.
            const story = wordprocessingText.textAt(session, { at }).story!.id;
            const caret = after.start.offset + 5;
            session.setSelection(0, {
                wordprocessing: {
                    sectionText: {
                        section,
                        selection: { range: { story, anchor: { offset: caret }, focus: { offset: caret } } },
                    },
                },
            });
            // The heading's paragraph whole, its end's mark too, as a triple click selects it.
            const whole = { at, start: heading.start, end: { offset: heading.end.offset + 1 } };
            const copied = await callTool(session, "copy_of", { text: whole });
            assert.equal(copied.text, "2.1 Background");
            const place = { offset: figure.start.offset - 2 };
            const pasted = await callTool(session, "paste_at", { text: { at, start: place, end: place } });
            const went = "2.1 Background".length + 1;
            assert.deepEqual(pasted.pasted, {
                sectionText: {
                    section,
                    selection: {
                        range: {
                            start: { offset: place.offset + went },
                            end: { offset: place.offset + went },
                            text: "",
                        },
                    },
                },
            });
            const now = (await firstSection(session)).blocks;
            const landed = now.find(({ start }) => start.offset === place.offset)!;
            assert.equal(landed.text, "2.1 Background");
            assert.equal(landed.style, "heading 2");
            assert.deepEqual(await selectedNow(session), {
                sectionText: {
                    section,
                    selection: { range: { start: { offset: caret + went }, end: { offset: caret + went }, text: "" } },
                },
            });

            const table = now.find(({ kind }) => kind === "table")!;
            await callTool(session, "copy_of", {
                cells: { at, table: table.table!, from: { row: 2, column: 1 }, to: { row: 2, column: 2 } },
            });
            await callTool(session, "paste_at", {
                cells: { at, table: table.table!, from: { row: 3, column: 1 }, to: { row: 3, column: 1 } },
            });
            const rows = (await firstSection(session)).blocks.find(({ table: id }) => id === table.table)!.cells!;
            const texts = (row: number) =>
                rows[row - 1]!.slice(0, 2).map(({ blocks: cell }) => (cell[0] as { text?: string }).text);
            assert.deepEqual(texts(3), texts(2));

            const picture = now.find(({ drawings }) => drawings?.length)!;
            const pictures = () =>
                firstSection(session).then(({ blocks: all }) => all.flatMap(({ drawings }) => drawings ?? []));
            const was = (await pictures()).length;
            await callTool(session, "copy_of", { shapes: { at, shapes: [picture.drawings![0]!.id] } });
            await callTool(session, "paste_at", { text: { at, start: place, end: place } });
            assert.equal((await pictures()).length, was + 1);

            for (let step = 0; step < 3; step++) await callTool(session, "undo", {});
            assert.deepEqual(
                (await firstSection(session)).blocks.map(({ text }) => text),
                blocks.map(({ text }) => text),
            );
        });
    },
);

test("live: the sample deck's slide, shape and text copied and pasted on other slides", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const ids = await slideIds(session);
        const selection = await selectedNow(session);
        const [first, second, third] = ids as [string, string, string];
        const shapes = (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!.shapes;
        const titled = shapes.find((shape) => shape.text !== undefined)!;

        await callTool(session, "copy_of", { slides: [first] });
        const slide = await callTool(session, "paste_at", { shapes: { at: [{ slide: third }] } });
        assert.ok(slide.pasted !== undefined && "slides" in slide.pasted);
        const copy = slide.pasted.slides[0]!;
        assert.equal(copy.number, 4);
        assert.deepEqual(await slideIds(session), [first, second, third, copy.id, ...ids.slice(3)]);

        await callTool(session, "copy_of", { shapes: { at: [{ slide: second }], shapes: [titled.id] } });
        const shape = await callTool(session, "paste_at", { shapes: { at: [{ slide: third }] } });
        assert.ok(shape.pasted !== undefined && "shapes" in shape.pasted);
        assert.ok("slide" in shape.pasted.shapes);
        assert.equal(shape.pasted.shapes.slide.id, third);

        const text = await callTool(session, "copy_of", { text: { at: [{ slide: second }, { shape: titled.id }] } });
        assert.ok(text.text.length > 0);
        const box = await callTool(session, "paste_at", { shapes: { at: [{ slide: third }] } });
        assert.ok(box.pasted !== undefined && "shapes" in box.pasted);
        assert.ok("selection" in box.pasted.shapes && "shapes" in box.pasted.shapes.selection);
        assert.equal(box.pasted.shapes.selection.text, text.text);

        // The sample's slides have no speaker notes to paste among.
        await assert.rejects(callTool(session, "paste_at", { shapes: { at: [{ notes: third }] } }), {
            code: "not_pasted",
            message: `Slide ${third}'s notes page isn't there: the slide has no notes.`,
        });

        assert.deepEqual(await selectedNow(session), selection);
        for (let step = 0; step < 3; step++) await callTool(session, "undo", {});
        assert.deepEqual(await slideIds(session), ids);
    });
});

test("live: the sample workbook's cells copied and pasted further down, the selection where it was", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const structure = await callTool(session, "get_structure", {});
        assert.ok("sheets" in structure);
        const selection = await selectedNow(session);
        const sheet = structure.sheets[0]!.name;
        const read = async (range: string) =>
            (await callTool(session, "read_sheet_cells", { sheet, range })).rows.map(({ cells }) => cells);
        const copied = await callTool(session, "copy_of", { sheet, range: "B2:B3" });
        assert.match(copied.text, /^FY2026/u);
        const pasted = await callTool(session, "paste_at", { sheet, range: "H40" });
        assert.ok(pasted.pasted !== undefined && "cells" in pasted.pasted);
        assert.equal(pasted.pasted.cells.active, "H40");
        assert.deepEqual(
            (await read("H40:H41")).map(([cell]) => cell),
            ["FY2026", "Q2"],
        );
        assert.deepEqual(await selectedNow(session), selection);
        await callTool(session, "undo", {});
        assert.deepEqual(await read("H40:H41"), []);
    });
});

test("live: the sample PDF's object and page copied and pasted on and after another page", live, async () => {
    await withSample("pdf/nasa-earth-art.pdf", async (session) => {
        const count = async (page: number) => (await callTool(session, "list_objects", { page })).objects.length;
        const [object] = (await callTool(session, "list_objects", { page: 1 })).objects;
        const was = await count(2);
        await callTool(session, "copy_of", { objects: { page: 1, objects: [object!.id] } });
        const pasted = await callTool(session, "paste_at", { page: 2 });
        assert.ok(pasted.pasted !== undefined && "objects" in pasted.pasted);
        assert.equal(await count(2), was + 1);
        await callTool(session, "copy_of", { pages: [1] });
        assert.deepEqual((await callTool(session, "paste_at", { page: 2 })).pasted, { pages: [3] });
        await callTool(session, "undo", {});
        await callTool(session, "undo", {});
        assert.equal(await count(2), was);
    });
});

test("live: a sample image's page copies, but a PNG keeps its one page", live, async () => {
    await withSample("image/stephans-quintet.png", async (session) => {
        assert.equal((await callTool(session, "copy_of", { pages: [1] })).text, "");
        await assert.rejects(callTool(session, "paste_at", { page: 1 }), { code: "not_pasted" });
    });
});
