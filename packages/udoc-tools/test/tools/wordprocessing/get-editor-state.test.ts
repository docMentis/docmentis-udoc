/**
 * `get_editor_state` in a Word document: what's open, and each collaborator
 * by the page their pointer is on and what they've selected, with where it
 * is, as the editing tools take it: text in a section, in a table cell or in
 * a text box, a caret, cells or a drawing whole, text in a header, and text
 * across sections; and, live, a collaborator's selection as another session
 * shares it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Peer, TextBlock, TextSpan, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { documentSession, paragraph, shape, table, viewing } from "../../model.ts";

/** Someone else in the document: their name, their selection and the page their pointer is on, each where shared. */
interface Someone {
    name?: string;
    selection?: unknown;
    page?: number;
}

/**
 * A stand-in Word document with `others` in it. Section `section0` holds
 * `Hello world`, from 0 to 11; a table at 12, rows `r0`, `r1` and columns
 * `c0`, `c1`; and a paragraph from 13 with text box `box`, whose shape is
 * `t`. Section `section1` holds `Next part`.
 */
function documentWith(others: Someone[], first = "Hello world"): WasmSession {
    const session = documentSession([
        [
            paragraph(first),
            {
                table: {
                    table: table([
                        ["A", "B"],
                        ["C", "D"],
                    ]),
                },
            } as unknown as TextBlock,
            paragraph([
                {
                    drawing: {
                        id: "box",
                        extents: { width: 1, height: 1 },
                        tree: { root: shape("t", "Text Box 1", { text: ["Box text"] }) },
                    },
                },
            ] as unknown as TextSpan[]),
        ],
        [paragraph("Next part")],
    ]);
    const peers: Peer[] = others.map(({ name }, index) => ({ id: `peer-${index}`, name: name ?? null }));
    return Object.assign(session, {
        sourceFormat: () => "docx",
        peers: () => peers,
        peerSelections: () =>
            others.flatMap(({ selection }, index) =>
                selection ? [{ peer: peers[index], selection: { wordprocessing: selection } as UDocSelection }] : [],
            ),
        peerPointers: () =>
            others.flatMap(({ page }, index) =>
                page !== undefined ? [{ peer: peers[index], pointer: { plane: 0, page, point: { x: 0, y: 0 } } }] : [],
            ),
    });
}

/** A text selection from `anchor` to `focus`. */
function range(anchor: number, focus: number) {
    return { range: { story: "s", anchor: { offset: anchor }, focus: { offset: focus } } };
}

/** `selection` in section `section0`'s text. */
function inSection(selection: unknown) {
    return { sectionText: { section: "section0", selection } };
}

test("the document is told by its type, its format and the file name the host gave", async () => {
    assert.deepEqual(await callTool(documentWith([]), "get_editor_state", {}, { fileName: "report.docx" }), {
        document: { type: "wordprocessing", format: "docx", fileName: "report.docx" },
        collaborators: [],
    });
});

test("text selected is told by where it is, as an address gives it, and what it says", async () => {
    const { collaborators } = await callTool(
        documentWith([
            { name: "Alice", page: 1, selection: inSection(range(11, 6)) },
            { name: "Bob", selection: inSection(range(3, 3)) },
            {
                selection: inSection({
                    table: {
                        story: "s",
                        offset: 12,
                        table: { cellText: { table: "table", cell: { row: "r1", column: "c1" }, text: range(0, 1) } },
                    },
                }),
            },
            { selection: inSection({ drawing: { story: "s", offset: 13, shape: { shapeText: ["t", range(0, 3)] } } }) },
        ]),
        "get_editor_state",
        {},
    );
    const section = "section0";
    assert.deepEqual(collaborators, [
        {
            name: "Alice",
            page: 2,
            selected: { section, start: { offset: 6 }, end: { offset: 11 }, text: "world" },
        },
        // A caret: where text they type goes.
        { name: "Bob", selected: { section, start: { offset: 3 }, end: { offset: 3 }, text: "" } },
        {
            selected: {
                section,
                table: "table",
                row: 2,
                column: 2,
                start: { offset: 0 },
                end: { offset: 1 },
                text: "D",
            },
        },
        { selected: { section, drawing: "box", start: { offset: 0 }, end: { offset: 3 }, text: "Box" } },
    ]);
});

test("cells and a drawing selected whole, a header's text, and text across sections", async () => {
    const { collaborators } = await callTool(
        documentWith([
            {
                selection: inSection({
                    table: {
                        story: "s",
                        offset: 12,
                        table: {
                            cells: {
                                table: "table",
                                anchor: { row: "r1", column: "c1" },
                                focus: { row: "r0", column: "c0" },
                            },
                        },
                    },
                }),
            },
            { selection: inSection({ drawing: { story: "s", offset: 13, shape: { shapes: ["t"] } } }) },
            { selection: { headerText: { section: "section1", header: "h", selection: range(0, 2) } } },
            {
                selection: {
                    documentText: { anchor: { section: "section1", pos: 4 }, focus: { section: "section0", pos: 6 } },
                },
            },
            { selection: "none" },
        ]),
        "get_editor_state",
        {},
    );
    assert.deepEqual(collaborators, [
        { selected: { section: "section0", table: "table", text: "A\tB\nC\tD" } },
        { selected: { section: "section0", drawing: "box", text: "" } },
        { selected: { section: "section1", header: true, text: "" } },
        { selected: { text: "world\n\nNext" } },
        {},
    ]);
});

test("a long selection is cut short", async () => {
    const long = "x".repeat(400);
    const { collaborators } = await callTool(
        documentWith([{ selection: inSection(range(0, 400)) }], long),
        "get_editor_state",
        {},
    );
    assert.deepEqual(collaborators, [
        {
            selected: {
                section: "section0",
                start: { offset: 0 },
                end: { offset: 400 },
                text: `${"x".repeat(300)}…`,
            },
        },
    ]);
});

test("live: a collaborator's selection is told by its address and its text", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (alice) => {
        await withSample("docx/nasa-artemis-status-report.docx", async (agent) => {
            const match = alice
                .search(0, "Executive Summary", { caseSensitive: true, fuzzy: false, regex: false })
                .matches.at(-1);
            assert.ok(match);
            const selection = alice.searchMatchSelection(match.location);
            assert.ok(selection);
            alice.setUserInfo("Alice");
            alice.setSelection(0, selection);
            agent.mergePresence(alice.presence());

            const state = await callTool(agent, "get_editor_state", {}, { fileName: "artemis.docx" });
            assert.deepEqual(state.document, { type: "wordprocessing", format: "docx", fileName: "artemis.docx" });
            const [collaborator, ...others] = state.collaborators;
            assert.deepEqual(others, []);
            assert.ok(collaborator && "selected" in collaborator && collaborator.selected);
            const { section, start, end, text } = collaborator.selected as {
                section: string;
                start: { offset: number };
                end: { offset: number };
                text: string;
            };
            assert.equal(text, "Executive Summary");
            // The address reads what it selects.
            const { sections } = await callTool(agent, "read_document", { from: { section, start } });
            const block = sections[0]!.blocks[0]!;
            assert.equal(block.text, "1. Executive Summary");
            assert.equal(end.offset - start.offset, text.length);
            assert.equal(start.offset - block.start.offset, "1. ".length);
        });
    });
});

test("in shared mode, the editor shared is told as a collaborator is: the page in view and the text selected", async () => {
    const session = viewing(documentWith([]), {
        selection: { wordprocessing: inSection(range(0, 5)) } as UDocSelection,
    });
    const { mode, editor, collaborators } = await callTool(session, "get_editor_state", {}, { mode: "shared" });
    assert.equal(mode, "shared");
    assert.deepEqual(editor, {
        selected: { section: "section0", start: { offset: 0 }, end: { offset: 5 }, text: "Hello" },
    });
    // The person shares the editor: no collaborator.
    assert.deepEqual(collaborators, []);
    const paged = viewing(documentWith([]), { page: 1 });
    assert.deepEqual((await callTool(paged, "get_editor_state", {}, { mode: "shared" })).editor, { page: 2 });
});
