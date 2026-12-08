/**
 * `get_editor_state` in a presentation: the document as the session and the
 * host know it, and each collaborator by the slide they're on and what they've
 * selected, told by slide numbers, section and shape names and text, read from
 * the raw shape tree; and, live, a collaborator's selection as another session
 * shares it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type {
    Peer,
    PresentationSelection,
    ShapeContainerRef,
    ShapeSelection,
    ShapeTree,
    WasmSession,
} from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { shape, shapeTree, tableFrame, viewing } from "../../model.ts";

/**
 * Someone else in the presentation: their name, their selection and where
 * their pointer is, each where they've shared it.
 */
interface Someone {
    name?: string;
    selection?: PresentationSelection;
    pointer?: { plane: number; page: number };
}

/** The planes of a presentation, by number: three with a page per slide, then the slide masters'. */
const PLANES = ["slides", "notesPages", "notesText", "slideMasters"];

/**
 * A stand-in session on a presentation of four slides, `a` to `d`, in two
 * sections, with `others` in it, whose shape trees `trees` gives.
 */
function presentationWith(
    others: Someone[],
    trees: (container: ShapeContainerRef) => ShapeTree | undefined = () => undefined,
    { format }: { format?: string } = { format: "pptx" },
): WasmSession {
    const peers: Peer[] = others.map(({ name }, index) => ({ id: `peer-${index}`, name: name ?? null }));
    const model = {
        root: {
            slideIds: () => ["a", "b", "c", "d"],
            slideSectionList: () => ({
                sections: [
                    { id: "intro", name: "Intro", slideIds: ["a", "b"] },
                    { id: "results", name: "Results", slideIds: ["c", "d"] },
                ],
            }),
        },
        shapeTree: (container: ShapeContainerRef) => ({ dump: () => trees(container) }),
    };
    return {
        docType: () => "presentation",
        sourceFormat: () => format,
        peers: () => peers,
        peerSelections: () =>
            others.flatMap(({ selection }, index) =>
                selection ? [{ peer: peers[index], selection: { presentation: selection } }] : [],
            ),
        peerPointers: () =>
            others.flatMap(({ pointer }, index) =>
                pointer ? [{ peer: peers[index], pointer: { ...pointer, point: { x: 0, y: 0 } } }] : [],
            ),
        planeKind: (plane: number) => PLANES[plane],
        presentation: { model },
    } as unknown as WasmSession;
}

/** What `get_editor_state` tells of `others`. */
async function collaborators(others: Someone[], trees?: (container: ShapeContainerRef) => ShapeTree | undefined) {
    return (await callTool(presentationWith(others, trees), "get_editor_state", {})).collaborators;
}

test("the document is told by its type, its format and the file name the host gave", async () => {
    assert.deepEqual(await callTool(presentationWith([]), "get_editor_state", {}, { fileName: "Q3 review.pptx" }), {
        document: { type: "presentation", format: "pptx", fileName: "Q3 review.pptx" },
        collaborators: [],
    });
    assert.deepEqual((await callTool(presentationWith([], undefined, {}), "get_editor_state", {})).document, {
        type: "presentation",
    });
});

test("whole slides are told by number, the collaborator on the first unless their pointer is elsewhere", async () => {
    const slides: PresentationSelection = { slides: { ids: ["c", "a", "gone"] } };
    assert.deepEqual(await collaborators([{ name: "Alice", selection: slides }]), [
        { name: "Alice", slide: 1, selected: { slides: [1, 3] } },
    ]);
    assert.deepEqual(await collaborators([{ name: "Alice", selection: slides, pointer: { plane: 0, page: 1 } }]), [
        { name: "Alice", slide: 2, selected: { slides: [1, 3] } },
    ]);
});

test("whole sections are told by name, the collaborator on their first slide", async () => {
    assert.deepEqual(await collaborators([{ name: "Bob", selection: { slideSections: { ids: ["results"] } } }]), [
        { name: "Bob", slide: 3, selected: { sections: ["Results"] } },
    ]);
});

test("text in a shape is told by the shape's name, the text and where it is, and the notes it's in", async () => {
    const asked: ShapeContainerRef[] = [];
    const selection: ShapeSelection = {
        shapeText: ["notes-body", { range: { story: "s", anchor: { offset: 0 }, focus: { offset: 2 } } }],
    } as unknown as ShapeSelection;
    const told = await collaborators(
        [
            {
                name: "Alice",
                selection: { shapes: { container: { notes: "b" }, selection } },
                pointer: { plane: 0, page: 3 },
            },
        ],
        (container) => {
            asked.push(container);
            return shapeTree(shape("notes-body", "Notes Placeholder 2", { placeholder: "body", text: ["Q3 Results"] }));
        },
    );
    assert.deepEqual(asked, [{ notes: "b" }], "the tree read is the notes'");
    assert.deepEqual(told, [
        {
            name: "Alice",
            slide: 2,
            selected: {
                textIn: { id: "notes-body", name: "Notes Placeholder 2" },
                notes: true,
                start: { offset: 0 },
                end: { offset: 2 },
                text: "Q3",
            },
        },
    ]);
});

test("whole shapes are told by name, with their text cut short; a table's cells by its name and their text, a cell's text by where it is", async () => {
    const on = (selection: ShapeSelection): PresentationSelection => ({
        shapes: { container: { slide: "d" }, selection },
    });
    const long = "word ".repeat(100);
    const tree = shapeTree(
        shape("title", "Title 1", { placeholder: "title", text: [long] }),
        shape("picture", "Picture 2"),
        tableFrame("table", "Table 3", [
            ["Quarter", "Revenue"],
            ["Q3", "12"],
        ]),
    );
    const told = await collaborators(
        [
            { selection: on({ shapes: ["title", "picture"] }) },
            { selection: on({ shapes: ["picture"] }) },
            {
                selection: on({
                    shapeTable: [
                        "table",
                        {
                            cells: {
                                table: "table",
                                anchor: { row: "r1", column: "c0" },
                                focus: { row: "r1", column: "c1" },
                            },
                        },
                    ],
                }),
            },
            {
                selection: on({
                    shapeTable: [
                        "table",
                        {
                            cellText: {
                                table: "table",
                                cell: { row: "r1", column: "c1" },
                                text: { range: { story: "s", anchor: { offset: 2 }, focus: { offset: 0 } } },
                            },
                        },
                    ],
                }),
            },
        ],
        () => tree,
    );
    assert.deepEqual(told, [
        {
            slide: 4,
            selected: {
                shapes: [
                    { id: "title", name: "Title 1" },
                    { id: "picture", name: "Picture 2" },
                ],
                text: `${long.slice(0, 300)}…`,
            },
        },
        { slide: 4, selected: { shapes: [{ id: "picture", name: "Picture 2" }] } },
        { slide: 4, selected: { cellsIn: { id: "table", name: "Table 3" }, text: "Q3\t12" } },
        {
            slide: 4,
            selected: {
                cellsIn: { id: "table", name: "Table 3" },
                row: 2,
                column: 2,
                start: { offset: 0 },
                end: { offset: 2 },
                text: "12",
            },
        },
    ]);
});

test("a collaborator without a selection is where their pointer is, on a slide", async () => {
    assert.deepEqual(
        await collaborators([
            { name: "Alice", pointer: { plane: 0, page: 2 } },
            { name: "Bob", pointer: { plane: 2, page: 0 } },
            { name: "Carol", pointer: { plane: 3, page: 1 } },
            {},
        ]),
        [{ name: "Alice", slide: 3 }, { name: "Bob", slide: 1 }, { name: "Carol" }, {}],
    );
});

test("a selection on a slide deleted since, or of shapes gone, tells nothing", async () => {
    const gone: PresentationSelection = { shapes: { container: { slide: "gone" }, selection: { shapes: ["x"] } } };
    const emptied: PresentationSelection = { shapes: { container: { slide: "a" }, selection: { shapes: ["x"] } } };
    assert.deepEqual(await collaborators([{ selection: gone }, { selection: emptied }], () => shapeTree()), [
        {},
        { slide: 1 },
    ]);
});

test(
    "live: a collaborator's selection in a shape's text is told by the shape, the text and its range",
    live,
    async () => {
        await withSample("pptx/james-webb-space-telescope.pptx", async (alice) => {
            await withSample("pptx/james-webb-space-telescope.pptx", async (agent) => {
                const match = alice
                    .search(0, "James Webb Space Telescope", { caseSensitive: true, fuzzy: false, regex: false })
                    .matches.find(({ page }) => page === 1);
                assert.ok(match, "the second slide names the telescope");
                const selection = alice.searchMatchSelection(match.location);
                assert.ok(selection && "presentation" in selection);
                const { presentation } = selection;
                assert.ok(typeof presentation === "object" && "shapes" in presentation);
                const inside = presentation.shapes.selection;
                assert.ok("shapeText" in inside, JSON.stringify(inside));
                alice.setUserInfo("Alice");
                alice.setSelection(0, selection);
                agent.mergePresence(alice.presence());

                const state = await callTool(agent, "get_editor_state", {}, { fileName: "webb.pptx" });
                assert.deepEqual(state.document, { type: "presentation", format: "pptx", fileName: "webb.pptx" });
                const [collaborator, ...others] = state.collaborators;
                assert.deepEqual(others, []);
                assert.ok(
                    collaborator &&
                        "selected" in collaborator &&
                        collaborator.selected &&
                        "textIn" in collaborator.selected,
                    JSON.stringify(collaborator),
                );
                const { textIn } = collaborator.selected;
                assert.deepEqual(collaborator, {
                    name: "Alice",
                    slide: 2,
                    selected: { textIn, start: { offset: 4 }, end: { offset: 30 }, text: "James Webb Space Telescope" },
                });
                assert.equal(textIn.id, inside.shapeText[0]);
                assert.match(textIn.name, /\S/);
            });
        });
    },
);

test("in shared mode, the editor shared is told as a collaborator is: the slide in view and what's selected", async () => {
    const shared = (selection?: PresentationSelection) =>
        viewing(presentationWith([]), { selection: selection && { presentation: selection }, page: 3 });
    const told = await callTool(shared({ slides: { ids: ["b"] } }), "get_editor_state", {}, { mode: "shared" });
    assert.equal(told.mode, "shared");
    assert.deepEqual(told.editor, { slide: 4, selected: { slides: [2] } });
    // The person shares the editor: no collaborator.
    assert.deepEqual(told.collaborators, []);
    assert.deepEqual((await callTool(shared(), "get_editor_state", {}, { mode: "shared" })).editor, { slide: 4 });
    assert.equal((await callTool(shared(), "get_editor_state", {}, { mode: "dedicated" })).editor, undefined);
});
