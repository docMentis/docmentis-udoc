/**
 * The comment tools in a workbook: `list_comments` lists threads sheet by
 * sheet and row by row, each with its replies and its cell, resolved ones
 * left out unless asked for; `insert_comment` opens a thread on a cell of a
 * sheet named, by its address, signed with the agent's name;
 * `insert_comment_reply` and `set_comment_status` act on a reply's thread;
 * a sheet, a cell or a comment there isn't is refused before anything is
 * edited; and, live, threads added to the demo's sample workbook, answered,
 * resolved and deleted, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Comment, CommentAt, GridCellRef, UDocCommand, UDocOutcome, WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../../src/call.ts";
import type { ToolOutput } from "../../../src/catalog.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, executing, story } from "../../model.ts";

/** The threads a workbook's `list_comments` lists, by sheet, as other documents' aren't. */
type Threads = Extract<ToolOutput<"list_comments">["threads"][number], { sheet: string }>[];

/** Comment `id`, saying `text`, at the cell whose address is `cell`, with what else it has. */
function comment(
    id: string,
    text: string,
    cell: string,
    extra: Partial<Omit<Comment, "id" | "body">> = {},
): CommentAt<GridCellRef> {
    return {
        anchor: { row: `row-${cell}`, column: `column-${cell}` },
        comment: { id, author: { name: "Ada" }, ...extra, body: story(text) } as unknown as Comment,
    };
}

/** The comments on each sheet of the stand-in workbook, by its id. */
const COMMENTS: Record<string, CommentAt<GridCellRef>[]> = {
    budget: [
        comment("first", "Is B3 right?", "B3", { created: "2026-12-07T10:00:00Z" }),
        comment("reply", "Yes", "B3", { created: "2026-12-07T11:00:00Z", replyTo: "first", author: { name: "Bo" } }),
        comment("earlier", "A row lower, but older", "A4", { created: "2026-12-07T09:00:00Z" }),
        comment("done", "Fixed", "C1", { status: "resolved" }),
        comment("gone", "Its row deleted", ""),
    ],
    sales: [comment("sales", "Q1?", "AA10")],
};

/**
 * A stand-in workbook, sheets `Budget` and `Q1 Sales`, holding `COMMENTS`,
 * a cell's address its row's id past `row-`, as `cellRef` gives it: none
 * for one gone, and refused past Excel's last column.
 */
function workbook() {
    let minted = 0;
    const sheets = [
        { id: "budget", name: "Budget", state: "visible" },
        { id: "sales", name: "Q1 Sales", state: "visible" },
    ];
    const session = {
        docType: () => "spreadsheet",
        frontier: () => VERSION,
        mintId: () => `id${++minted}`,
        spreadsheet: {
            model: {
                root: { sheetList: () => ({ sheets }) },
                sheet: (id: string) => ({
                    comments: {
                        dump: () => (COMMENTS[id] ? { id: `${id}-comments`, comments: COMMENTS[id] } : undefined),
                    },
                    cellAddress: ({ row }: GridCellRef) => row.slice("row-".length) || undefined,
                    cellRef: (address: string) => {
                        if (address.startsWith("XFE")) throw new UDocError("invalidRequest", "bad cell address");
                        return { row: `row-${address}`, column: `column-${address}` };
                    },
                }),
            },
        },
    } as unknown as WasmSession;
    return executing(session, (command: UDocCommand): UDocOutcome | undefined => {
        if (!("spreadsheet" in command)) return undefined;
        const edit = command.spreadsheet;
        if ("insertComment" in edit) {
            const { sheet, comment: inserted } = edit.insertComment;
            return { spreadsheet: { commentsInserted: { sheet, ids: [inserted.id] } } };
        }
        if ("insertCommentReply" in edit) {
            const { sheet, comment: inserted } = edit.insertCommentReply;
            return { spreadsheet: { commentsInserted: { sheet, ids: [inserted.id] } } };
        }
        if ("deleteComments" in edit) {
            const { sheet, ids } = edit.deleteComments;
            return { spreadsheet: { commentsDeleted: { sheet, ids: [...ids, "a reply"] } } };
        }
        return undefined;
    });
}

/** The spreadsheet edit `command` asks for. */
function editOf(command: UDocCommand | undefined): unknown {
    return (command as { spreadsheet: unknown }).spreadsheet;
}

test("threads are listed sheet by sheet and row by row, with their replies and cells, resolved ones on request", async () => {
    const { session } = workbook();
    const said = (id: string, text: string, created?: string, author = "Ada") => ({
        id,
        author,
        ...(created ? { created } : {}),
        text,
    });
    const first = {
        ...said("first", "Is B3 right?", "2026-12-07T10:00:00Z"),
        sheet: "Budget",
        cell: "B3",
        replies: [said("reply", "Yes", "2026-12-07T11:00:00Z", "Bo")],
    };
    const earlier = {
        ...said("earlier", "A row lower, but older", "2026-12-07T09:00:00Z"),
        sheet: "Budget",
        cell: "A4",
    };
    const gone = { ...said("gone", "Its row deleted"), sheet: "Budget" };
    const sales = { ...said("sales", "Q1?"), sheet: "Q1 Sales", cell: "AA10" };
    assert.deepEqual(await callTool(session, "list_comments", {}), {
        threads: [first, { ...earlier, replies: [] }, { ...gone, replies: [] }, { ...sales, replies: [] }],
        version: VERSION,
    });
    const done = { ...said("done", "Fixed"), resolved: true, sheet: "Budget", cell: "C1", replies: [] };
    assert.deepEqual(
        ((await callTool(session, "list_comments", { resolved: true })).threads as Threads).map(({ id }) => id),
        ["done", "first", "earlier", "gone", "sales"],
    );
    assert.deepEqual(((await callTool(session, "list_comments", { resolved: true })).threads as Threads)[0], done);
});

test("a comment goes on a cell of a sheet named, by its address, signed by the agent", async () => {
    const { session, commands } = workbook();
    assert.deepEqual(
        [
            await callTool(session, "insert_comment", { sheet: "Q1 Sales", cell: "b3", text: "Hi" }),
            await callTool(
                session,
                "insert_comment",
                { sheet: "Budget", cell: "$C$7", text: "a\nb" },
                { agentName: "Claude" },
            ),
        ],
        [
            { id: "id1", version: VERSION },
            { id: "id2", version: VERSION },
        ],
    );
    const xhtml = (inner: string) => `<body xmlns="http://www.w3.org/1999/xhtml">${inner}</body>`;
    assert.deepEqual(
        commands.map((command) => {
            const { insertComment } = editOf(command) as {
                insertComment: { sheet: string; cell: unknown; comment: { author: unknown; body: string } };
            };
            return [insertComment.sheet, insertComment.cell, insertComment.comment.author, insertComment.comment.body];
        }),
        [
            ["sales", { row: "row-b3", column: "column-b3" }, { name: "AI" }, xhtml("<p>Hi</p>")],
            ["budget", { row: "row-$C$7", column: "column-$C$7" }, { name: "Claude" }, xhtml("<p>a</p><p>b</p>")],
        ],
    );
});

test("a reply, and a thread resolved, go to the thread a reply is in; comments are deleted each once", async () => {
    const { session, commands } = workbook();
    const at = { sheet: "Budget" };
    assert.deepEqual(await callTool(session, "insert_comment_reply", { ...at, comment: "reply", text: "Thanks" }), {
        id: "id1",
        version: VERSION,
    });
    assert.deepEqual(await callTool(session, "set_comment_status", { ...at, comment: "reply" }), {
        version: VERSION,
    });
    await callTool(session, "set_comment_status", { ...at, comment: "done", resolved: false });
    assert.deepEqual(await callTool(session, "delete_comments", { ...at, comments: ["first", "first", "done"] }), {
        deleted: 3,
        version: VERSION,
    });
    const [reply, ...rest] = commands.map(editOf);
    assert.deepEqual(
        [
            (reply as { insertCommentReply: { sheet: string; thread: string } }).insertCommentReply.sheet,
            (reply as { insertCommentReply: { sheet: string; thread: string } }).insertCommentReply.thread,
        ],
        ["budget", "first"],
    );
    assert.deepEqual(rest, [
        { editComment: { sheet: "budget", id: "first", command: { setCommentStatus: { status: "resolved" } } } },
        { editComment: { sheet: "budget", id: "done", command: { setCommentStatus: { status: "active" } } } },
        { deleteComments: { sheet: "budget", ids: ["first", "done"] } },
    ]);
});

test("a sheet, a cell or a comment there isn't is refused before anything is edited", async () => {
    const { session, commands } = workbook();
    const refused = async (call: Promise<unknown>, code: string, message: RegExp) => {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError, String(error));
            assert.equal(error.code, code);
            assert.match(error.message, message);
            return true;
        });
    };
    await refused(
        callTool(session, "insert_comment", { sheet: "Actuals", cell: "B3", text: "?" }),
        "no_sheet",
        /^The workbook has no sheet named `Actuals`: get_structure names them\.$/u,
    );
    await refused(
        callTool(session, "insert_comment", { sheet: "Budget", cell: "XFE1", text: "?" }),
        "no_cell",
        /^Sheet `Budget` has no cell XFE1\.$/u,
    );
    await assert.rejects(callTool(session, "insert_comment", { sheet: "Budget", cell: "Budget!B3", text: "?" }), {
        code: "invalidRequest",
    });
    await refused(
        callTool(session, "insert_comment_reply", { sheet: "Q1 Sales", comment: "first", text: "?" }),
        "no_comment",
        /^Sheet `Q1 Sales` has no comment with the id first: list_comments gives them\.$/u,
    );
    await refused(callTool(session, "set_comment_status", { sheet: "Budget", comment: "x" }), "no_comment", /id x/u);
    await refused(
        callTool(session, "delete_comments", { sheet: "Budget", comments: ["first", "x", "y"] }),
        "no_comment",
        /id x, y: /u,
    );
    assert.deepEqual(commands, []);
});

test("live: threads added to cells, answered, resolved and deleted, then undone", live, async () => {
    await withSample("xlsx/nasa_asp_schedule_2026_01.xlsx", async (session) => {
        const structure = await callTool(session, "get_structure", {});
        assert.ok("sheets" in structure);
        const sheet = structure.sheets[0]!.name;
        const list = async (resolved = false) =>
            (await callTool(session, "list_comments", { resolved })).threads as Threads;
        assert.deepEqual(await list(true), []);

        const onB3 = await callTool(
            session,
            "insert_comment",
            { sheet, cell: "B3", text: "Date?" },
            { agentName: "Claude" },
        );
        const onA1 = await callTool(session, "insert_comment", { sheet, cell: "A1", text: "Title?" });
        const reply = await callTool(session, "insert_comment_reply", { sheet, comment: onB3.id, text: "Yes" });
        await callTool(session, "set_comment_status", { sheet, comment: reply.id });

        assert.deepEqual(
            (await list(true)).map(({ id, author, text, resolved, sheet: on, cell, replies }) => ({
                id,
                author,
                text,
                resolved,
                on,
                cell,
                replies: replies.map((one) => one.text),
            })),
            [
                { id: onA1.id, author: "AI", text: "Title?", resolved: undefined, on: sheet, cell: "A1", replies: [] },
                {
                    id: onB3.id,
                    author: "Claude",
                    text: "Date?",
                    resolved: true,
                    on: sheet,
                    cell: "B3",
                    replies: ["Yes"],
                },
            ],
        );
        assert.deepEqual(
            (await list()).map(({ id }) => id),
            [onA1.id],
        );

        assert.deepEqual(await callTool(session, "delete_comments", { sheet, comments: [onA1.id, onB3.id] }), {
            deleted: 3,
            version: session.frontier(),
        });
        assert.deepEqual(await list(true), []);
        assert.deepEqual(await callTool(session, "undo", {}), { undone: true, version: session.frontier() });
        assert.equal((await list(true)).length, 2);
        for (let i = 0; i < 4; i++) await callTool(session, "undo", {});
        assert.deepEqual(await list(true), []);
        assert.deepEqual(await callTool(session, "redo", {}), { redone: true, version: session.frontier() });
        assert.deepEqual(
            (await list()).map(({ id, cell }) => [id, cell]),
            [[onB3.id, "B3"]],
        );
    });
});
