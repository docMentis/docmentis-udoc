/**
 * `get_editor_state` in a PDF or an image, whose text the tools don't edit:
 * what's open, and each collaborator by the page their pointer is on; and,
 * live, a collaborator in a PDF as another session shares them.
 * Presentations, Word documents and workbooks have their own.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Peer, UDocSelection, UDocType, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../../src/call.ts";
import { live, withSample } from "../live.ts";
import { viewing } from "../model.ts";

/** Someone else in the document: their name, their selection and the page their pointer is on, each where shared. */
interface Someone {
    name?: string;
    selection?: UDocSelection;
    page?: number;
}

/** A stand-in session on a document of `docType`, opened from `format`, with `others` in it. */
function documentWith(docType: UDocType, format: string | undefined, others: Someone[]): WasmSession {
    const peers: Peer[] = others.map(({ name }, index) => ({ id: `peer-${index}`, name: name ?? null }));
    return {
        docType: () => docType,
        sourceFormat: () => format,
        peers: () => peers,
        peerSelections: () =>
            others.flatMap(({ selection }, index) => (selection ? [{ peer: peers[index], selection }] : [])),
        peerPointers: () =>
            others.flatMap(({ page }, index) =>
                page !== undefined ? [{ peer: peers[index], pointer: { plane: 0, page, point: { x: 0, y: 0 } } }] : [],
            ),
    } as unknown as WasmSession;
}

test("the document is told by its type, its format and the file name the host gave", async () => {
    assert.deepEqual(
        await callTool(documentWith("portable", "pdf", []), "get_editor_state", {}, { fileName: "fact sheet.pdf" }),
        { document: { type: "portable", format: "pdf", fileName: "fact sheet.pdf" }, collaborators: [] },
    );
    assert.deepEqual(await callTool(documentWith("image", undefined, []), "get_editor_state", {}), {
        document: { type: "image" },
        collaborators: [],
    });
});

test("a collaborator is told by name and the page their pointer is on, not by what they've selected", async () => {
    const pages: UDocSelection = { portable: { pages: { ids: ["p1"] } } };
    const told = await callTool(
        documentWith("image", "png", [{ name: "Alice", page: 2 }, { selection: pages }, {}]),
        "get_editor_state",
        {},
    );
    assert.deepEqual(told.collaborators, [{ name: "Alice", page: 3 }, {}, {}]);
});

test("the mode is told as the host gives it, and in shared mode, the page the editor shared is on", async () => {
    const pdf = () => viewing(documentWith("portable", "pdf", [{ name: "Alice", page: 0 }]), { page: 4 });
    assert.deepEqual(await callTool(pdf(), "get_editor_state", {}, { mode: "shared" }), {
        document: { type: "portable", format: "pdf" },
        mode: "shared",
        editor: { page: 5 },
        // The person shares the editor: no collaborator.
        collaborators: [{ name: "Alice", page: 1 }],
    });
    // The agent's own editor, which no one shares, is told nothing of.
    assert.deepEqual(await callTool(pdf(), "get_editor_state", {}, { mode: "dedicated" }), {
        document: { type: "portable", format: "pdf" },
        mode: "dedicated",
        collaborators: [{ name: "Alice", page: 1 }],
    });
    // A view on no page is on none.
    const image = viewing(documentWith("image", "png", []), {});
    assert.deepEqual((await callTool(image, "get_editor_state", {}, { mode: "shared" })).editor, {});
});

test("live: a collaborator in a PDF is told by name", live, async () => {
    await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (alice) => {
        await withSample("pdf/nasa-hubble-fact-sheet-mission-operations.pdf", async (agent) => {
            alice.setUserInfo("Alice");
            agent.mergePresence(alice.presence());
            assert.deepEqual(await callTool(agent, "get_editor_state", {}, { fileName: "hubble.pdf" }), {
                document: { type: "portable", format: "pdf", fileName: "hubble.pdf" },
                collaborators: [{ name: "Alice" }],
            });
        });
    });
});
