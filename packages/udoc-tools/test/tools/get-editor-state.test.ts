/**
 * `get_editor_state` in a PDF or an image: what's open, and each
 * collaborator by the page they're on and what they've selected, pages by
 * number, a PDF's annotations by what they are and say, and a text box
 * annotation's shapes level by level; and, live, a collaborator in a PDF as
 * another session shares them. Presentations, Word documents and workbooks
 * have their own.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Annotation, Peer, UDocSelection, UDocType, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../src/call.ts";
import { live, withSample } from "../live.ts";
import { VERSION, shape, viewing } from "../model.ts";

/** Someone else in the document: their name, their selection and the page their pointer is on, each where shared. */
interface Someone {
    name?: string;
    selection?: UDocSelection;
    page?: number;
}

/** The pages of the stand-in documents, by id, in order. */
const PAGES = ["p1", "p2", "p3"];

/**
 * The annotations on the stand-in PDF's page `p2`, by id: a note, a
 * highlight, and a text box saying `Draft`.
 */
const ANNOTATIONS: Record<string, Partial<Annotation>> = {
    note: { contents: `Check ${"this ".repeat(100)}`, kind: { text: {} } as Annotation["kind"] },
    highlight: { contents: null, kind: { highlight: {} } as Annotation["kind"] },
    box: {
        contents: "Draft",
        kind: { freeText: { shape: { root: shape("box-shape", "", { text: ["Draft"] }) } } } as Annotation["kind"],
    },
};

/** A stand-in session on a document of `docType` of three pages, opened from `format`, with `others` in it. */
function documentWith(docType: UDocType, format: string | undefined, others: Someone[]): WasmSession {
    const peers: Peer[] = others.map(({ name }, index) => ({ id: `peer-${index}`, name: name ?? null }));
    return {
        docType: () => docType,
        frontier: () => VERSION,
        sourceFormat: () => format,
        peers: () => peers,
        peerSelections: () =>
            others.flatMap(({ selection }, index) => (selection ? [{ peer: peers[index], selection }] : [])),
        peerPointers: () =>
            others.flatMap(({ page }, index) =>
                page !== undefined ? [{ peer: peers[index], pointer: { plane: 0, page, point: { x: 0, y: 0 } } }] : [],
            ),
        portable: {
            model: {
                root: {
                    pageIndexById: (id: string) => (PAGES.includes(id) ? PAGES.indexOf(id) : undefined),
                },
                page: (page: string) => ({
                    annotation: (id: string) => ({ dump: () => (page === "p2" ? ANNOTATIONS[id] : undefined) }),
                }),
            },
        },
        image: {
            model: {
                root: {
                    pageInfoByIndex: (index: number) => {
                        const id = PAGES[index];
                        return id !== undefined ? { id, width: 1, height: 1 } : undefined;
                    },
                },
            },
        },
    } as unknown as WasmSession;
}

/** What `get_editor_state` tells of `others` in a PDF. */
async function inPdf(others: Someone[]) {
    return (await callTool(documentWith("portable", "pdf", others), "get_editor_state", {})).collaborators;
}

test("the document is told by its type, its format and the file name the host gave", async () => {
    assert.deepEqual(
        await callTool(documentWith("portable", "pdf", []), "get_editor_state", {}, { fileName: "fact sheet.pdf" }),
        {
            document: { type: "portable", format: "pdf", fileName: "fact sheet.pdf" },
            collaborators: [],
            version: VERSION,
        },
    );
    assert.deepEqual(await callTool(documentWith("image", undefined, []), "get_editor_state", {}), {
        document: { type: "image" },
        collaborators: [],
        version: VERSION,
    });
});

test("in a PDF, pages and text are told by page number, the collaborator on the first unless their pointer is elsewhere", async () => {
    const pages: UDocSelection = { portable: { pages: { ids: ["p3", "p1", "gone"] } } };
    const text = (anchor: string, focus: string): UDocSelection =>
        ({
            portable: {
                documentText: {
                    anchor: { page: anchor, form: null, pos: {} },
                    focus: { page: focus, form: null, pos: {} },
                },
            },
        }) as unknown as UDocSelection;
    assert.deepEqual(
        await inPdf([
            { name: "Alice", selection: pages },
            { selection: pages, page: 1 },
            { selection: text("p3", "p2") },
            { selection: text("p2", "gone"), page: 0 },
        ]),
        [
            { name: "Alice", page: 1, selected: { pages: [1, 3] } },
            { page: 2, selected: { pages: [1, 3] } },
            { page: 2, selected: { documentText: { from: 2, to: 3 } } },
            { page: 1 },
        ],
    );
});

test("in a PDF, annotations are told by what they are and say, a text box's text level by level", async () => {
    const on = (selection: object): UDocSelection => ({ portable: selection }) as UDocSelection;
    assert.deepEqual(
        await inPdf([
            { selection: on({ annotations: { page: "p2", ids: ["note", "highlight", "gone"] } }) },
            {
                selection: on({
                    annotationShape: {
                        page: "p2",
                        id: "box",
                        selection: {
                            shapeText: [
                                "box-shape",
                                { range: { story: "s", anchor: { offset: 5 }, focus: { offset: 0 } } },
                            ],
                        },
                    },
                }),
            },
            { selection: on({ annotations: { page: "p2", ids: ["gone"] } }), page: 0 },
            { selection: on({ objects: { page: "p3", ids: ["o1", "o2"] } }) },
            { selection: on({ objectText: { page: "p1", anchor: {}, focus: {} } }), page: 2 },
            { selection: on({ objects: { page: "gone", ids: ["o1"] } }), page: 2 },
        ]),
        [
            {
                page: 2,
                selected: {
                    annotations: {
                        page: 2,
                        annotations: [
                            { kind: "text", contents: `Check ${"this ".repeat(100)}`.slice(0, 300) + "…" },
                            { kind: "highlight" },
                        ],
                    },
                },
            },
            {
                page: 2,
                selected: {
                    annotationShape: {
                        page: 2,
                        annotation: { kind: "freeText" },
                        selection: {
                            shapeText: {
                                shape: { id: "box-shape", name: "" },
                                selection: { range: { start: { offset: 0 }, end: { offset: 5 }, text: "Draft" } },
                            },
                        },
                    },
                },
            },
            // Annotations gone from the page: the page alone, where the selection is.
            { page: 2 },
            { page: 3, selected: { objects: { page: 3, count: 2 } } },
            { page: 1, selected: { objectText: { page: 1 } } },
            // A page gone: where their pointer is.
            { page: 3 },
        ],
    );
});

test("in an image, pages are told by number and shapes by how many", async () => {
    const on = (selection: object): UDocSelection => ({ image: selection }) as UDocSelection;
    const told = await callTool(
        documentWith("image", "png", [
            { name: "Alice", page: 2 },
            { selection: on({ pages: { ids: ["p2"] } }) },
            { selection: on({ shapes: { page: "p3", selection: { shapes: ["a", "b"] } } }), page: 0 },
            { selection: on({ shapes: { page: "p1", selection: { shapeText: ["a", {}] } } }) },
            {},
        ]),
        "get_editor_state",
        {},
    );
    assert.deepEqual(told.collaborators, [
        { name: "Alice", page: 3 },
        { page: 2, selected: { pages: [2] } },
        { page: 3, selected: { shapes: { page: 3, count: 2 } } },
        { page: 1, selected: { shapes: { page: 1, count: 1 } } },
        {},
    ]);
});

test("the mode is told as the host gives it, and in shared mode, the page the editor shared is on", async () => {
    const pdf = () => viewing(documentWith("portable", "pdf", [{ name: "Alice", page: 0 }]), { page: 4 });
    assert.deepEqual(await callTool(pdf(), "get_editor_state", {}, { mode: "shared" }), {
        document: { type: "portable", format: "pdf" },
        mode: "shared",
        editor: { page: 5 },
        // The person shares the editor: no collaborator.
        collaborators: [{ name: "Alice", page: 1 }],
        version: VERSION,
    });
    // The agent's own editor, which no one shares, is told nothing of.
    assert.deepEqual(await callTool(pdf(), "get_editor_state", {}, { mode: "dedicated" }), {
        document: { type: "portable", format: "pdf" },
        mode: "dedicated",
        collaborators: [{ name: "Alice", page: 1 }],
        version: VERSION,
    });
    // A view on no page is on none; what's selected in it is told.
    const image = viewing(documentWith("image", "png", []), {
        selection: { image: { pages: { ids: ["p1"] } } } as UDocSelection,
    });
    assert.deepEqual((await callTool(image, "get_editor_state", {}, { mode: "shared" })).editor, {
        page: 1,
        selected: { pages: [1] },
    });
});

test("live: a collaborator in a PDF is told by name, and the page they've selected by number", live, async () => {
    await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (alice) => {
        await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (agent) => {
            alice.setUserInfo("Alice");
            agent.mergePresence(alice.presence());
            assert.deepEqual(await callTool(agent, "get_editor_state", {}, { fileName: "hubble.pdf" }), {
                document: { type: "portable", format: "pdf", fileName: "hubble.pdf" },
                collaborators: [{ name: "Alice" }],
                version: alice.frontier(),
            });
            const second = alice.portable.model.root.pageIdByIndex(1);
            assert.ok(second !== undefined, "the fact sheet has a second page");
            alice.setSelection(0, { portable: { pages: { ids: [second] } } });
            agent.mergePresence(alice.presence());
            assert.deepEqual((await callTool(agent, "get_editor_state", {})).collaborators, [
                { name: "Alice", page: 2, selected: { pages: [2] } },
            ]);
        });
    });
});
