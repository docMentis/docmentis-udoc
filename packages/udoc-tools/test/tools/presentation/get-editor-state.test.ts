/**
 * `get_editor_state` in a presentation: the document as the session and the
 * host know it, and each collaborator by the slide they're on and what they've
 * selected, level by level, slides by id and number, sections by name and
 * shapes by id and name, with the text selected, read from the raw shape
 * tree; and, live, a collaborator's selection as another session shares it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type {
    Animation,
    Peer,
    PresentationSelection,
    ShapeContainerRef,
    ShapeSelection,
    ShapeTree,
    WasmSession,
} from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, shape, shapeTree, tableFrame, viewing } from "../../model.ts";

/**
 * Someone else in the presentation: their name, their selection and where
 * their pointer is, each where they've shared it.
 */
interface Someone {
    name?: string;
    selection?: PresentationSelection;
    pointer?: { plane: number; page: number };
}

/** What each slide plays: a fade of a title on a click, and with it a custom entrance of its second paragraph. */
const ANIMATIONS: Animation[] = [
    {
        id: "fade",
        target: { shape: "title", name: "Title 1" },
        class: "entrance",
        preset: { class: "entrance", key: "fade" },
        start: "onClick",
        delay: 0,
        duration: 500,
        autoReverse: false,
        repeats: { times: 1 },
        rewind: false,
    },
    {
        id: "custom",
        target: { shape: "title", name: "Title 1", paragraphs: { first: 1, last: 1 } },
        class: "entrance",
        start: "withPrevious",
        delay: 250,
        duration: 500,
        autoReverse: false,
        repeats: { times: 2 },
        rewind: false,
    },
];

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
        slide: () => ({ animations: () => ({ list: ANIMATIONS, editable: true }) }),
    };
    return {
        docType: () => "presentation",
        frontier: () => VERSION,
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

/** Slide `id`, the `number`th, as told. */
function slide(id: string, number: number) {
    return { id, number };
}

/** A range from `start` to `end`, told with `text`. */
function told(start: number, end: number, text: string) {
    return { range: { start: { offset: start }, end: { offset: end }, text } };
}

/** What `get_editor_state` tells of `others`. */
async function collaborators(others: Someone[], trees?: (container: ShapeContainerRef) => ShapeTree | undefined) {
    return (await callTool(presentationWith(others, trees), "get_editor_state", {})).collaborators;
}

test("the document is told by its type, its format and the file name the host gave", async () => {
    assert.deepEqual(await callTool(presentationWith([]), "get_editor_state", {}, { fileName: "Q3 review.pptx" }), {
        document: { type: "presentation", format: "pptx", fileName: "Q3 review.pptx" },
        collaborators: [],
        version: VERSION,
    });
    assert.deepEqual((await callTool(presentationWith([], undefined, {}), "get_editor_state", {})).document, {
        type: "presentation",
    });
});

test("whole slides are told by id and number, the collaborator on the first unless their pointer is elsewhere", async () => {
    const slides: PresentationSelection = { slides: { ids: ["c", "a", "gone"] } };
    const selected = { slides: [slide("a", 1), slide("c", 3)] };
    assert.deepEqual(await collaborators([{ name: "Alice", selection: slides }]), [
        { name: "Alice", slide: slide("a", 1), selected },
    ]);
    assert.deepEqual(await collaborators([{ name: "Alice", selection: slides, pointer: { plane: 0, page: 1 } }]), [
        { name: "Alice", slide: slide("b", 2), selected },
    ]);
});

test("whole sections are told by name, with their slides, the collaborator on their first slide", async () => {
    assert.deepEqual(await collaborators([{ name: "Bob", selection: { slideSections: { ids: ["results"] } } }]), [
        {
            name: "Bob",
            slide: slide("c", 3),
            selected: { slideSections: [{ name: "Results", slides: [slide("c", 3), slide("d", 4)] }] },
        },
    ]);
});

test("animations are told by their slide, and each by its id, click, shape and what it plays", async () => {
    const picked = (...ids: string[]): Someone => ({
        name: "Cara",
        selection: { animations: { slide: "b", ids } },
    });
    const on = { name: "Cara", slide: slide("b", 2) };
    assert.deepEqual(await collaborators([picked("custom", "fade", "gone")]), [
        {
            ...on,
            selected: {
                animations: {
                    slide: slide("b", 2),
                    animations: [
                        {
                            id: "fade",
                            click: 1,
                            shape: "title",
                            name: "Title 1",
                            preset: { class: "entrance", name: "fade" },
                        },
                        {
                            id: "custom",
                            click: 1,
                            shape: "title",
                            name: "Title 1",
                            paragraphs: { from: 2, to: 2 },
                            class: "entrance",
                        },
                    ],
                },
            },
        },
    ]);
    // All deleted since.
    assert.deepEqual(await collaborators([picked("gone")]), [on]);
});

test("text in a shape is told by its slide, the notes it's in, the shape, and the range with its text", async () => {
    const asked: ShapeContainerRef[] = [];
    const selection: ShapeSelection = {
        shapeText: ["notes-body", { range: { story: "s", anchor: { offset: 0 }, focus: { offset: 2 } } }],
    } as unknown as ShapeSelection;
    const said = await collaborators(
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
    assert.deepEqual(said, [
        {
            name: "Alice",
            slide: slide("b", 2),
            selected: {
                shapes: {
                    slide: slide("b", 2),
                    notes: true,
                    selection: {
                        shapeText: {
                            shape: { id: "notes-body", name: "Notes Placeholder 2" },
                            selection: told(0, 2, "Q3"),
                        },
                    },
                },
            },
        },
    ]);
});

test("whole shapes are told by id and name, with their text cut short; a block of a table's cells by its corners and their text, a cell's text by its row and column", async () => {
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
    const said = await collaborators(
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
    const table = { id: "table", name: "Table 3" };
    const onD = (selection: unknown) => ({
        slide: slide("d", 4),
        selected: { shapes: { slide: slide("d", 4), selection } },
    });
    assert.deepEqual(said, [
        onD({
            shapes: [
                { id: "title", name: "Title 1" },
                { id: "picture", name: "Picture 2" },
            ],
            text: `${long.slice(0, 300)}…`,
        }),
        onD({ shapes: [{ id: "picture", name: "Picture 2" }] }),
        onD({
            shapeTable: {
                shape: table,
                selection: { cells: { from: { row: 2, column: 1 }, to: { row: 2, column: 2 }, text: "Q3\t12" } },
            },
        }),
        onD({
            shapeTable: {
                shape: table,
                selection: { cellText: { row: 2, column: 2, selection: told(0, 2, "12") } },
            },
        }),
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
        [{ name: "Alice", slide: slide("c", 3) }, { name: "Bob", slide: slide("a", 1) }, { name: "Carol" }, {}],
    );
});

test("a selection on a slide deleted since, or of shapes gone, tells nothing", async () => {
    const gone: PresentationSelection = { shapes: { container: { slide: "gone" }, selection: { shapes: ["x"] } } };
    const emptied: PresentationSelection = { shapes: { container: { slide: "a" }, selection: { shapes: ["x"] } } };
    assert.deepEqual(await collaborators([{ selection: gone }, { selection: emptied }], () => shapeTree()), [
        {},
        { slide: slide("a", 1) },
    ]);
});

test(
    "live: a collaborator's selection in a shape's text is told by the slide, the shape, the range and its text",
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
                const selected = collaborator && "selected" in collaborator ? collaborator.selected : undefined;
                assert.ok(
                    selected &&
                        "shapes" in selected &&
                        "selection" in selected.shapes &&
                        "shapeText" in selected.shapes.selection,
                    JSON.stringify(collaborator),
                );
                const { shape } = selected.shapes.selection.shapeText;
                const second = slide(alice.presentation.model.root.slideIds()[1]!, 2);
                assert.deepEqual(collaborator, {
                    name: "Alice",
                    slide: second,
                    selected: {
                        shapes: {
                            slide: second,
                            selection: { shapeText: { shape, selection: told(4, 30, "James Webb Space Telescope") } },
                        },
                    },
                });
                assert.equal(shape.id, inside.shapeText[0]);
                assert.match(shape.name, /\S/);
            });
        });
    },
);

test("in shared mode, the editor shared is told as a collaborator is: the slide in view and what's selected", async () => {
    const shared = (selection?: PresentationSelection) =>
        viewing(presentationWith([]), { selection: selection && { presentation: selection }, page: 3 });
    const state = await callTool(shared({ slides: { ids: ["b"] } }), "get_editor_state", {}, { mode: "shared" });
    assert.equal(state.mode, "shared");
    assert.deepEqual(state.editor, { slide: slide("d", 4), selected: { slides: [slide("b", 2)] } });
    // The person shares the editor: no collaborator.
    assert.deepEqual(state.collaborators, []);
    assert.deepEqual((await callTool(shared(), "get_editor_state", {}, { mode: "shared" })).editor, {
        slide: slide("d", 4),
    });
    assert.equal((await callTool(shared(), "get_editor_state", {}, { mode: "dedicated" })).editor, undefined);
});
