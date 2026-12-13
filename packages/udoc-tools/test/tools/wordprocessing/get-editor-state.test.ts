/**
 * `get_editor_state` in a Word document: what's open, whether the editor
 * tracks changes, and each collaborator by the page their pointer is on and
 * what they've selected, level by level, by the ids the editing tools take:
 * text in a section, in a table cell, in a table in a cell or in a text box, a
 * caret, cells or a drawing whole, text in a header, and text across
 * sections; and, live, a collaborator's selection as another session shares
 * it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Peer, Table, TextBlock, TextSpan, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, documentSession, paragraph, shape, table, viewing } from "../../model.ts";

/** Someone else in the document: their name, their selection and the page their pointer is on, each where shared. */
interface Someone {
    name?: string;
    selection?: unknown;
    page?: number;
}

/**
 * A stand-in Word document with `others` in it. Section `section0` holds
 * `first`, `Hello world` from 0 to 11 by default; a table at 12, `cells`, by
 * default rows `r0`, `r1` and columns `c0`, `c1`; and a paragraph from 13
 * with text box `box`, whose shape is `t`. Section `section1` holds `Next
 * part`. Section `section0` gives header `h`, on every page, which section
 * `section1` takes too.
 */
function documentWith(
    others: Someone[],
    first = "Hello world",
    cells: Table = table([
        ["A", "B"],
        ["C", "D"],
    ]),
): WasmSession {
    const session = documentSession(
        [
            [
                paragraph(first),
                { table: { table: cells } } as unknown as TextBlock,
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
        ],
        [],
        [],
        { headers: { h: [paragraph("Confidential")] } },
    );
    const { root } = session.wordprocessing.model;
    const section = root.section.bind(root);
    Object.assign(root, {
        section: (id: string) => ({
            ...section(id),
            properties: () => ({ headers: id === "section0" ? [{ kind: "default", id: "h" }] : [], footers: [] }),
        }),
    });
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
        version: VERSION,
    });
});

test("while the editor tracks changes, it says so, each edit then a tracked change", async () => {
    const session = documentWith([]);
    Object.assign(session.wordprocessing, { trackRevisions: () => true });
    assert.deepEqual(await callTool(session, "get_editor_state", {}), {
        document: { type: "wordprocessing", format: "docx" },
        collaborators: [],
        trackRevisions: true,
        version: VERSION,
    });
});

/** A range from `start` to `end`, told with `text`. */
function told(start: number, end: number, text: string) {
    return { range: { start: { offset: start }, end: { offset: end }, text } };
}

test("text selected is told level by level, by the ids an address takes, with what it says", async () => {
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
        { name: "Alice", page: 2, selected: { sectionText: { section, selection: told(6, 11, "world") } } },
        // A caret: where text they type goes.
        { name: "Bob", selected: { sectionText: { section, selection: told(3, 3, "") } } },
        {
            selected: {
                sectionText: {
                    section,
                    selection: {
                        table: {
                            table: "table",
                            selection: { cellText: { row: 2, column: 2, selection: told(0, 1, "D") } },
                        },
                    },
                },
            },
        },
        {
            selected: {
                sectionText: {
                    section,
                    selection: {
                        drawing: {
                            drawing: "box",
                            selection: {
                                shapeText: { shape: { id: "t", name: "Text Box 1" }, selection: told(0, 3, "Box") },
                            },
                        },
                    },
                },
            },
        },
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
            { selection: { footerText: { section: "section1", footer: "gone", selection: range(0, 2) } } },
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
    const section = "section0";
    assert.deepEqual(collaborators, [
        {
            selected: {
                sectionText: {
                    section,
                    selection: {
                        table: {
                            table: "table",
                            selection: {
                                cells: { from: { row: 1, column: 1 }, to: { row: 2, column: 2 }, text: "A\tB\nC\tD" },
                            },
                        },
                    },
                },
            },
        },
        {
            selected: {
                sectionText: {
                    section,
                    selection: {
                        drawing: {
                            drawing: "box",
                            selection: { shapes: [{ id: "t", name: "Text Box 1" }], text: "Box text" },
                        },
                    },
                },
            },
        },
        // Its header, by its id and which pages it's on, as the section that gives it says, and what's selected in it.
        {
            selected: {
                headerText: {
                    section: "section1",
                    header: "h",
                    pages: "default",
                    selection: { range: { start: { offset: 0 }, end: { offset: 2 }, text: "Co" } },
                },
            },
        },
        // A footer gone since.
        {},
        {
            selected: {
                documentText: {
                    start: { section: "section0", offset: 6 },
                    end: { section: "section1", offset: 4 },
                    text: "world\n\nNext",
                },
            },
        },
        {},
    ]);
});

test("text in a table in a table's cell is told to its depth", async () => {
    const outer = table([["Outer", ""]]);
    // Cell 1, 2 holds an empty paragraph and then a table, at 1, whose cell 2, 1 says `Deep`.
    (outer as unknown as { rows: { regular: { cells: unknown[] } }[] }).rows[0]!.regular.cells[1] = {
        regular: {
            body: {
                content: {
                    story: {
                        id: "cell",
                        blocks: [paragraph(""), { table: { table: { ...table([["x"], ["Deep"]]), id: "inner" } } }],
                    },
                },
            },
        },
    };
    const session = documentWith(
        [
            {
                selection: inSection({
                    table: {
                        story: "s",
                        offset: 12,
                        table: {
                            cellText: {
                                table: "table",
                                cell: { row: "r0", column: "c1" },
                                text: {
                                    table: {
                                        story: "cell",
                                        offset: 1,
                                        table: {
                                            cellText: {
                                                table: "inner",
                                                cell: { row: "r1", column: "c0" },
                                                text: range(1, 4),
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                }),
            },
        ],
        undefined,
        outer,
    );
    assert.deepEqual((await callTool(session, "get_editor_state", {})).collaborators, [
        {
            selected: {
                sectionText: {
                    section: "section0",
                    selection: {
                        table: {
                            table: "table",
                            selection: {
                                cellText: {
                                    row: 1,
                                    column: 2,
                                    selection: {
                                        table: {
                                            table: "inner",
                                            selection: {
                                                cellText: { row: 2, column: 1, selection: told(1, 4, "eep") },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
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
        { selected: { sectionText: { section: "section0", selection: told(0, 400, `${"x".repeat(300)}…`) } } },
    ]);
});

test("live: a collaborator's selection is told by its section, its range and its text", live, async () => {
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
            const { selected } = collaborator;
            assert.ok("sectionText" in selected && "range" in selected.sectionText.selection, JSON.stringify(selected));
            const { section } = selected.sectionText;
            const { start, end, text } = selected.sectionText.selection.range;
            assert.equal(text, "Executive Summary");
            // The address reads what it selects.
            const { texts } = await callTool(agent, "read_text", { at: [{ section }], start });
            const block = texts[0]!.blocks[0]!;
            assert.ok(block.kind === "paragraph");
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
    assert.deepEqual(editor, { selected: { sectionText: { section: "section0", selection: told(0, 5, "Hello") } } });
    // The person shares the editor: no collaborator.
    assert.deepEqual(collaborators, []);
    const paged = viewing(documentWith([]), { page: 1 });
    assert.deepEqual((await callTool(paged, "get_editor_state", {}, { mode: "shared" })).editor, { page: 2 });
});
