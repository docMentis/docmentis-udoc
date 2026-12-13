/**
 * Revisions, tracked changes, in a Word document: an edit suggested as one
 * under the agent's name, this minute, where `track` asks and wherever the
 * editor tracks revisions, the tools no revision can record refusing then
 * and changing nothing, and a presentation's tools taking no `track`; the
 * revisions listed where they are, a row's in its table's text, one
 * author's alone or a range's; settled by an id, the whole revision it's
 * in, or all, an id no revision holds refused; and, live, the demo's sample document's
 * words replaced as a suggestion, listed, rejected, then with Track Changes
 * on its rows added and its columns refused, and all of it accepted.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { initSync } from "@docmentis/udoc-wasm";
import type { RevisionGroup, TextBlock, TextSpan, UDocCommand } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";
import { bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import type { SectionTextPath } from "../../../src/tools/wordprocessing/address.ts";
import { live, withSample } from "../../live.ts";
import {
    type DocumentParts,
    VERSION,
    documentSession,
    editOnly,
    executing,
    firstSection,
    paragraph,
    shape,
    slidesSession,
    table,
} from "../../model.ts";

// A preset's definition is the engine's, read with no session.
initSync({ module: readFileSync(new URL(bundledWasmUrl)) });

/** A minute, as a tracked change is dated: local time with its offset from UTC. */
const MINUTE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:00(?:Z|[+-]\d\d:\d\d)$/u;

const body = [{ section: "section0" }] as SectionTextPath;

/** A drawing `id` of `node`, in the text. */
function drawing(id: string, node: unknown): TextSpan {
    return { drawing: { id, extents: { width: 1, height: 1 }, tree: { root: node } } } as unknown as TextSpan;
}

/**
 * A stand-in Word document with `parts`, executing nothing. Section
 * `section0` holds `Hello world`, from 0 to 11; a table at 12, rows `r0`,
 * `r1` and columns `c0`, `c1`; and `End.`, from 13 to 17. Section `section1`
 * holds a paragraph with text box `box`, whose shape is `t`, at 0.
 */
function documentOf(parts: DocumentParts = {}) {
    return executing(
        documentSession(
            [
                [
                    paragraph("Hello world"),
                    {
                        table: {
                            table: table([
                                ["A", "B"],
                                ["C", "D"],
                            ]),
                        },
                    } as unknown as TextBlock,
                    paragraph("End."),
                ],
                [paragraph([drawing("box", shape("t", "Text Box 1", { text: ["Box text"], line: null }))])],
            ],
            [],
            [],
            parts,
        ),
    );
}

/** What `command` records its edit in, found as deep as it's carried: none where it records none. */
function revisionOf(command: UDocCommand | undefined): { author: string; date: string } | undefined {
    if (command === null || typeof command !== "object") return undefined;
    if ("revision" in command) return (command as { revision: { author: string; date: string } }).revision;
    for (const inner of Object.values(command)) {
        const found = revisionOf(inner as UDocCommand);
        if (found) return found;
    }
    return undefined;
}

/** The command `command` runs on section `section0`'s text. */
function inBody(command: UDocCommand | undefined): Record<string, unknown> {
    return (command as { wordprocessing: { editSectionText: { command: Record<string, unknown> } } }).wordprocessing
        .editSectionText.command;
}

/** Whether `answer`, an edit's, says it's a tracked change. */
function trackedIn(answer: object): boolean | undefined {
    return (answer as { tracked?: boolean }).tracked;
}

/** `call`'s rejection, as a `ToolError` of `code` whose message matches `message`. */
async function refused(call: Promise<unknown>, code: string, message: RegExp): Promise<void> {
    await assert.rejects(call, (error: unknown) => {
        assert.ok(error instanceof ToolError, String(error));
        assert.equal(error.code, code);
        assert.match(error.message, message);
        return true;
    });
}

test("with `track`, an edit is a suggestion under the agent's name, dated this minute, and says so", async () => {
    const { session, commands } = documentOf();
    const answer = await callTool(
        session,
        "replace_text",
        {
            at: body,
            start: { offset: 0 },
            end: { offset: 11 },
            quote: "Hello world",
            paragraphs: [{ text: "Hello there" }],
            track: true,
        },
        { agentName: "Claude" },
    );
    assert.deepEqual(editOnly(answer), { start: { offset: 0 }, end: { offset: 11 }, tracked: true, version: VERSION });
    // Only the word that differs.
    const { replaceText } = inBody(commands[0]) as { replaceText: { range: unknown } };
    assert.deepEqual(replaceText.range, { start: { offset: 6 }, end: { offset: 11 } });
    const revision = revisionOf(commands[0])!;
    assert.equal(revision.author, "Claude");
    assert.match(revision.date, MINUTE);

    // A host that names no agent signs it `AI`, as a comment.
    await callTool(session, "patch_character_properties", {
        at: body,
        start: { offset: 0 },
        end: { offset: 5 },
        bold: true,
        track: true,
    });
    assert.equal(revisionOf(commands[1])!.author, "AI");

    // Without `track`, and Track Changes off, an edit is made outright.
    const made = await callTool(session, "insert_text", {
        at: body,
        start: { offset: 17 },
        end: { offset: 17 },
        paragraphs: [{ text: "!" }],
    });
    assert.equal(revisionOf(commands[2]), undefined);
    assert.equal("tracked" in made, false);
});

test("while the editor tracks revisions, every edit is a revision, `track` or not", async () => {
    const { session, commands } = documentOf({ trackRevisions: true });
    const context = { agentName: "Claude" };
    const inserted = await callTool(
        session,
        "insert_text",
        { at: body, start: { offset: 17 }, end: { offset: 17 }, paragraphs: [{ text: "!" }] },
        context,
    );
    assert.equal(trackedIn(inserted), true);
    const rows = await callTool(session, "insert_table_rows", { at: body, table: "table" }, context);
    assert.equal(trackedIn(rows), true);
    assert.ok("insertRows" in (inBody(commands[1])["editTable"] as { command: object }).command);
    // How a table looks, but its merged cells, Word records as it does its text.
    const formats = [
        ["set_table_column_width", { columns: [{ column: 1, width: 90 }] }],
        ["patch_table_cell_properties", { fill: "#FFFF00" }],
        ["patch_table_cell_borders", { edges: "all" }],
        ["patch_table_row_properties", { header: true }],
        ["patch_table_properties", { look: { firstRow: false } }],
        ["set_table_cell_properties", { anchor: "bottom" }],
        ["set_table_row_properties", { cantSplit: true }],
        ["set_table_properties", { alignment: "center" }],
        ["clear_table_cell_text", { rows: [1] }],
        [
            "replace_table_cells",
            {
                to: { row: 1, column: 1 },
                source: { at: body, table: "table", from: { row: 1, column: 2 }, to: { row: 1, column: 2 } },
            },
        ],
    ] as const;
    for (const [tool, input] of formats) {
        assert.equal(trackedIn(await callTool(session, tool, { at: body, table: "table", ...input }, context)), true);
    }
    const deleted = await callTool(
        session,
        "delete_shapes",
        { at: [{ section: "section1" }], shapes: ["box"] },
        context,
    );
    assert.deepEqual(editOnly(deleted), { deleted: 1, tracked: true, version: VERSION });
    assert.deepEqual(
        commands.map((command) => revisionOf(command)?.author),
        Array.from({ length: 13 }, () => "Claude"),
    );
});

test("while the editor tracks revisions, a tool no revision can record refuses, and changes nothing", async () => {
    const { session, commands } = documentOf({ trackRevisions: true });
    const untrackable = (kind: string) =>
        new RegExp(
            `^Your edits here are revisions, tracked changes, and none can record this one \\(\`${kind}\`\\), so nothing changed`,
            "u",
        );
    const box = { at: [{ section: "section1" }] as SectionTextPath, drawings: ["box"] };
    const boxShape = { at: box.at, shapes: ["box"] };
    await refused(
        callTool(session, "insert_table_columns", { at: body, table: "table" }),
        "untrackable",
        untrackable("insertColumns"),
    );
    await refused(
        callTool(session, "delete_table_columns", { at: body, table: "table", columns: [1] }),
        "untrackable",
        untrackable("deleteColumns"),
    );
    const block = { at: body, table: "table", from: { row: 1, column: 1 }, to: { row: 1, column: 2 } };
    await refused(callTool(session, "merge_table_cells", block), "untrackable", untrackable("mergeCells"));
    await refused(callTool(session, "unmerge_table_cells", block), "untrackable", untrackable("unmergeCells"));
    await refused(
        callTool(session, "update_table_row", { at: body, table: "table", row: 1, source: 2 }),
        "untrackable",
        untrackable("updateRow"),
    );
    await refused(
        callTool(session, "rotate_shapes", { ...boxShape, angle: 90 }),
        "untrackable",
        untrackable("rotateShapes"),
    );
    await refused(
        callTool(session, "flip_shapes", { ...boxShape, axis: "horizontal" }),
        "untrackable",
        untrackable("flipShapes"),
    );
    await refused(
        callTool(session, "set_drawing_placement", { ...box, placement: "inline" }),
        "untrackable",
        untrackable("setDrawingPlacement"),
    );
    await refused(
        callTool(session, "set_drawing_extents", { ...box, width: 10 }),
        "untrackable",
        untrackable("setDrawingExtents"),
    );
    await refused(
        callTool(session, "move_drawing", { at: box.at, drawing: "box", to: 0 }),
        "untrackable",
        untrackable("moveDrawing"),
    );
    await refused(
        callTool(session, "set_drawing_wrap_distance", { ...box, top: 1 }),
        "untrackable",
        untrackable("setDrawingWrapDistance"),
    );
    await refused(
        callTool(session, "set_drawing_locks", { ...box, locks: { noMove: true } }),
        "untrackable",
        untrackable("setDrawingLocks"),
    );
    await refused(
        callTool(session, "set_shape_fill", { ...boxShape, fill: "#FF0000" }),
        "untrackable",
        untrackable("setShapeFill"),
    );
    await refused(
        callTool(session, "set_shape_hidden", { ...boxShape, hidden: true }),
        "untrackable",
        untrackable("setShapeHidden"),
    );
    await refused(
        callTool(session, "set_shape_line", { ...boxShape, width: 2 }),
        "untrackable",
        untrackable("setShapeLine"),
    );
    await refused(
        callTool(session, "set_shape_geometry", { ...boxShape, geometry: "ellipse" }),
        "untrackable",
        untrackable("setShapeGeometry"),
    );
    await refused(
        callTool(session, "patch_shape_text_body_properties", { ...boxShape, anchor: "middle" }),
        "untrackable",
        untrackable("patchShapeTextBodyProperties"),
    );
    assert.deepEqual(commands, []);

    // With Track Changes off, each edits as ever.
    const off = documentOf();
    await callTool(off.session, "insert_table_columns", { at: body, table: "table" });
    assert.equal(off.commands.length, 1);
    assert.equal(revisionOf(off.commands[0]), undefined);
});

test("a presentation has no revisions: its tools take no `track`", async () => {
    const session = slidesSession([{ id: "s1", shapes: [shape("box", "Box", { text: ["Hi"] })] }]);
    await assert.rejects(
        callTool(session, "replace_text", {
            at: [{ slide: "s1" }, { shape: "box" }],
            paragraphs: [{ text: "Yo" }],
            track: true,
        } as never),
        (error: unknown) =>
            error instanceof UDocError && error.code === "invalidRequest" && /track/u.test(error.message),
    );
});

/** A record of a tracked change: its id, by `author`. */
function record(id: string, author: string) {
    return { id, author, date: "2026-12-10T09:30:00Z" };
}

/**
 * A stand-in Word document with tracked changes, and the engine's list of
 * them. Section `section0` holds `Hello big world`, `big ` Claude's
 * insertion `i1`, from 0 to 15; `Old text`, `Old ` Dana's deletion `d1`, from
 * 16 to 24; a table at 25 whose second row is Claude's insertion `r1`, its
 * cells' text in it too; and `End.`, from 26 to 30.
 */
function documentWithChanges() {
    const rows = table([
        ["A", "B"],
        ["C", "D"],
    ]);
    const row = rows.rows[1] as { regular: { revisions?: unknown[] } };
    row.regular.revisions = [{ insertion: record("r1", "Claude") }];
    const revision = (kind: string, id: string, author: string, text: string) => ({
        revision: { revision: { [kind]: record(id, author) }, spans: [{ regular: { text } }] },
    });
    const revisions: RevisionGroup[] = [
        { kind: "insertion", author: "Claude", date: "2026-12-10T09:30:00Z", text: "big ", ids: ["i1"], paragraph: 0 },
        { kind: "deletion", author: "Dana", date: "2026-12-10T09:30:00Z", text: "Old ", ids: ["d1"], paragraph: 1 },
        // The body's paragraphs: the two, then the table's cells', row by row.
        {
            kind: "rowInsertion",
            author: "Claude",
            date: "2026-12-10T09:30:00Z",
            text: "",
            ids: ["r1", "r1"],
            paragraph: 4,
        },
    ];
    return executing(
        documentSession(
            [
                [
                    paragraph([
                        { regular: { text: "Hello " } },
                        revision("insertion", "i1", "Claude", "big "),
                        { regular: { text: "world" } },
                    ] as unknown as TextSpan[]),
                    paragraph([
                        revision("deletion", "d1", "Dana", "Old "),
                        { regular: { text: "text" } },
                    ] as unknown as TextSpan[]),
                    { table: { table: rows } } as unknown as TextBlock,
                    paragraph("End."),
                ],
            ],
            [],
            [],
            { revisions },
        ),
    );
}

const dated = { date: "2026-12-10T09:30:00Z" };

const insertion = {
    id: "i1",
    kind: "insertion",
    author: "Claude",
    ...dated,
    text: "big ",
    at: body,
    start: { offset: 6 },
    end: { offset: 10 },
};
const deletion = {
    id: "d1",
    kind: "deletion",
    author: "Dana",
    ...dated,
    text: "Old ",
    at: body,
    start: { offset: 16 },
    end: { offset: 20 },
};
const rowInserted = {
    id: "r1",
    kind: "rowInsertion",
    author: "Claude",
    ...dated,
    text: "",
    at: body,
    start: { offset: 25 },
    end: { offset: 26 },
    row: 2,
};

test("the revisions are listed where they are, a row's in its table's text, an author's alone or a range's", async () => {
    const { session } = documentWithChanges();
    const { revisions } = await callTool(session, "list_revisions", {});
    assert.deepEqual(revisions, [insertion, deletion, rowInserted]);
    assert.deepEqual((await callTool(session, "list_revisions", { author: "Dana" })).revisions, [deletion]);
    // Those starting in the blocks a range takes in, as read_text reads it.
    const second = await callTool(session, "list_revisions", {
        at: body,
        start: { offset: 18 },
        end: { offset: 22 },
    });
    assert.deepEqual(second.revisions, [deletion]);
    const table = await callTool(session, "list_revisions", {
        at: body,
        start: { offset: 25 },
        end: { offset: 26 },
    });
    assert.deepEqual(table.revisions, [rowInserted]);
});

test("an id settles the whole revision it's in, the all tools every one, as one step; an id no revision holds changes nothing", async () => {
    const { session, commands } = documentWithChanges();
    const accepted = await callTool(session, "accept_revisions", { ids: ["r1"] });
    assert.equal(accepted.settled, 1);
    assert.deepEqual(commands, [{ wordprocessing: { acceptRevisions: { ids: ["r1", "r1"] } } }]);
    assert.deepEqual(
        accepted.texts.map(({ at }) => at),
        [body],
    );
    const rejected = await callTool(session, "reject_all_revisions", {});
    assert.equal(rejected.settled, 3);
    assert.deepEqual(commands[1], { wordprocessing: { rejectAllRevisions: { shownOnly: false } } });
    await refused(
        callTool(session, "reject_revisions", { ids: ["i1", "gone"] }),
        "no_revision",
        /^No revision has the id gone now: someone settled it, or it was never one\./u,
    );
    await assert.rejects(
        callTool(session, "accept_revisions", {} as never),
        (error: unknown) => error instanceof UDocError && error.code === "invalidRequest",
    );
    assert.equal(commands.length, 2);
});

test(
    "live: words replaced as a suggestion, listed, rejected; then rows tracked, columns refused and all accepted",
    live,
    async () => {
        await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
            const context = { agentName: "Claude" };
            const was = await firstSection(session);
            const at = [{ section: was.section }] as SectionTextPath;
            const paragraph = was.blocks.find(({ text }) => text?.startsWith("The Artemis program represents"))!;
            const rewritten = paragraph.text!.replace("return humans", "bring astronauts back");
            const answer = await callTool(
                session,
                "replace_text",
                {
                    at,
                    start: paragraph.start,
                    end: paragraph.end,
                    quote: paragraph.text!,
                    paragraphs: [{ text: rewritten }],
                    track: true,
                },
                context,
            );
            assert.equal(trackedIn(answer), true);
            // What differs alone is struck and inserted, under the agent's name.
            assert.ok(typeof answer.text !== "string");
            const marked = answer.text.blocks[0]!;
            assert.ok("text" in marked);
            assert.match(
                marked.text!,
                /efforts to <del by="Claude" date="[^"]+">return humans<\/del><ins by="Claude" date="[^"]+">bring astronauts back<\/ins> to the Moon/u,
            );
            // Its quote reads as the change made.
            const { revisions } = await callTool(session, "list_revisions", { author: "Claude" }, context);
            assert.deepEqual(
                revisions.map(({ kind, text, at: there }) => [kind, text, there]),
                [
                    ["deletion", "return humans", at],
                    ["insertion", "bring astronauts back", at],
                ],
            );
            const inserted = revisions[1]!;
            assert.equal(inserted.end!.offset - inserted.start!.offset, "bring astronauts back".length);
            const rejected = await callTool(
                session,
                "reject_revisions",
                { ids: revisions.map(({ id }) => id) },
                context,
            );
            assert.equal(rejected.settled, 2);
            assert.deepEqual(await firstSection(session), was);

            // With Track Changes on, each edit is tracked, and one it can't record refused.
            session.wordprocessing.setTrackRevisions(true);
            assert.equal(
                ((await callTool(session, "get_editor_state", {}, context)) as { trackRevisions?: true })
                    .trackRevisions,
                true,
            );
            const tabled = was.blocks.find(({ kind }) => kind === "table")!;
            const rows = await callTool(session, "insert_table_rows", { at, table: tabled.table! }, context);
            assert.equal(trackedIn(rows), true);
            await refused(
                callTool(session, "insert_table_columns", { at, table: tabled.table! }, context),
                "untrackable",
                /`insertColumns`/u,
            );
            const listed = await callTool(session, "list_revisions", {}, context);
            assert.deepEqual(
                listed.revisions.map(({ kind, author, at: there, row }) => [kind, author, there, row]),
                [["rowInsertion", "Claude", at, rows.table.cells!.length]],
            );
            const accepted = await callTool(session, "accept_all_revisions", {}, context);
            assert.equal(accepted.settled, 1);
            assert.deepEqual((await callTool(session, "list_revisions", {}, context)).revisions, []);
        });
    },
);
