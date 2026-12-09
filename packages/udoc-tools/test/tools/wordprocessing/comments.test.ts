/**
 * The comment tools in a Word document: `list_comments` lists threads in the
 * order of the text they're on, through the sections and the tables' cells,
 * each with its replies, the text it's on quoted with its address, resolved
 * ones left out unless asked for; `add_comment` opens a thread on text in a
 * section, a cell or a text box, signed with the agent's name;
 * `add_comment_reply` and `set_comment_resolved` act on a reply's thread;
 * `delete_comments` refuses ids the document hasn't; and, live, threads added
 * to the demo's sample document, on a paragraph's words and a cell's,
 * answered, resolved and deleted, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Comment, TextBlock, TextSpan, UDocCommand, UDocOutcome } from "@docmentis/udoc-wasm";
import { callTool } from "../../../src/call.ts";
import type { ToolOutput } from "../../../src/catalog.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, documentSession, executing, paragraph, story } from "../../model.ts";

/** The threads Word's `list_comments` lists, by their text, as presentations' aren't by slide nor workbooks' by sheet. */
type Threads = Exclude<ToolOutput<"list_comments">["threads"][number], { n: number } | { sheet: string }>[];

/** `text`, comment `id`'s marks around it. */
function marked(id: string, text: string): TextSpan[] {
    return [
        { commentRangeStart: { comment: id } },
        { regular: { text } },
        { commentRangeEnd: { comment: id } },
    ] as unknown as TextSpan[];
}

/** Comment `id`, saying `text`, by Ada unless `extra` says otherwise. */
function comment(id: string, text: string, extra: Partial<Omit<Comment, "id" | "body">> = {}): Comment {
    return { id, author: { name: "Ada" }, ...extra, body: story(text) } as unknown as Comment;
}

const COMMENTS = [
    comment("onYear", "Was it 2021?", { created: "2026-12-07T10:00:00Z" }),
    comment("reply", "Yes", { replyTo: "onYear", created: "2026-12-07T11:00:00Z", author: { name: "Bo" } }),
    comment("onCell", "Cell?", { status: "resolved" }),
    comment("onSecond", "Earlier, but later in the text", { created: "2026-12-07T09:00:00Z" }),
    comment("nowhere", "On a header", { created: "2026-12-07T08:00:00Z" }),
];

/**
 * A stand-in Word document with `COMMENTS`. Section `section0` holds `Launch
 * in 2021`, `2021` commented on, from 11 to 15 between the marks; a table at
 * 17 whose one cell's `Cell` is commented on; and `End`. Section `section1`
 * holds `Second`, commented on.
 */
function document() {
    const cell = { id: "table", columns: [{ id: "c0" }], rows: [{ regular: { id: "r0", cells: [] as unknown[] } }] };
    cell.rows[0]!.regular.cells.push({ regular: { body: { story: story(marked("onCell", "Cell")) } } });
    const session = documentSession(
        [
            [
                paragraph([{ regular: { text: "Launch in " } }, ...marked("onYear", "2021")] as TextSpan[]),
                { table: { table: cell } } as unknown as TextBlock,
                paragraph("End"),
            ],
            [paragraph(marked("onSecond", "Second"))],
        ],
        [],
        COMMENTS,
    );
    return executing(session, (command: UDocCommand): UDocOutcome | undefined => {
        if (!("wordprocessing" in command)) return undefined;
        const edit = command.wordprocessing;
        if ("insertComment" in edit)
            return { wordprocessing: { commentsInserted: { ids: [edit.insertComment.comment.id] } } };
        if ("insertCommentReply" in edit) {
            return { wordprocessing: { commentsInserted: { ids: [edit.insertCommentReply.comment.id] } } };
        }
        if ("deleteComments" in edit) {
            return { wordprocessing: { commentsDeleted: { ids: [...edit.deleteComments.ids, "a reply"] } } };
        }
        return undefined;
    });
}

/** The Word edit `command` asks for. */
function editOf(command: UDocCommand | undefined): unknown {
    return (command as { wordprocessing: unknown }).wordprocessing;
}

test("threads are listed in the order of their text, with replies, quote and address, resolved ones on request", async () => {
    const { session } = document();
    const said = (id: string, text: string, created?: string, author = "Ada") => ({
        id,
        author,
        ...(created ? { created } : {}),
        text,
    });
    const onYear = {
        ...said("onYear", "Was it 2021?", "2026-12-07T10:00:00Z"),
        at: [{ section: "section0" }],
        start: { offset: 11 },
        end: { offset: 15 },
        quote: "2021",
        replies: [said("reply", "Yes", "2026-12-07T11:00:00Z", "Bo")],
    };
    const onSecond = {
        ...said("onSecond", "Earlier, but later in the text", "2026-12-07T09:00:00Z"),
        at: [{ section: "section1" }],
        start: { offset: 1 },
        end: { offset: 7 },
        quote: "Second",
        replies: [],
    };
    const nowhere = { ...said("nowhere", "On a header", "2026-12-07T08:00:00Z"), replies: [] };
    assert.deepEqual(await callTool(session, "list_comments", {}), {
        threads: [onYear, onSecond, nowhere],
        version: VERSION,
    });
    const onCell = {
        ...said("onCell", "Cell?"),
        resolved: true,
        at: [{ section: "section0" }, { table: "table", row: 1, column: 1 }],
        start: { offset: 1 },
        end: { offset: 5 },
        quote: "Cell",
        replies: [],
    };
    assert.deepEqual(await callTool(session, "list_comments", { resolved: true }), {
        threads: [onYear, onCell, onSecond, nowhere],
        version: VERSION,
    });
});

test("a comment goes on text in a section, by its range or its quote, or a cell's, signed by the agent", async () => {
    const { session, commands } = document();
    const added = [
        await callTool(session, "add_comment", { at: [{ section: "section0" }], quote: "Launch", text: "Hi" }),
        await callTool(
            session,
            "add_comment",
            { at: [{ section: "section0" }], start: { offset: 0 }, end: { offset: 6 }, text: "a <b>\nc" },
            { agentName: "Claude" },
        ),
        await callTool(session, "add_comment", {
            at: [{ section: "section0" }, { table: "table", row: 1, column: 1 }],
            text: "All",
        }),
    ];
    assert.deepEqual(added, [
        { id: "id1", version: VERSION },
        { id: "id2", version: VERSION },
        { id: "id3", version: VERSION },
    ]);
    const xhtml = (inner: string) => `<body xmlns="http://www.w3.org/1999/xhtml">${inner}</body>`;
    const launch = { start: { offset: 0 }, end: { offset: 6 } };
    assert.deepEqual(
        commands.map((command) => {
            const { insertComment } = editOf(command) as {
                insertComment: { story: string; range: unknown; comment: { author: unknown; body: string } };
            };
            return [insertComment.story, insertComment.range, insertComment.comment.author, insertComment.comment.body];
        }),
        [
            ["section0-story", launch, { name: "AI" }, xhtml("<p>Hi</p>")],
            ["section0-story", launch, { name: "Claude" }, xhtml("<p>a &lt;b&gt;</p><p>c</p>")],
            // A cell's text all, its comment's marks among it.
            ["story", { start: { offset: 0 }, end: { offset: 6 } }, { name: "AI" }, xhtml("<p>All</p>")],
        ],
    );
});

test("a reply, and a thread resolved, go to the thread a reply is in; comments are deleted each once", async () => {
    const { session, commands } = document();
    assert.deepEqual(await callTool(session, "add_comment_reply", { comment: "reply", text: "Thanks" }), {
        id: "id1",
        version: VERSION,
    });
    assert.deepEqual(await callTool(session, "set_comment_resolved", { comment: "reply" }), { version: VERSION });
    await callTool(session, "set_comment_resolved", { comment: "onCell", resolved: false });
    assert.deepEqual(await callTool(session, "delete_comments", { comments: ["onYear", "onYear", "onCell"] }), {
        deleted: 3,
        version: VERSION,
    });
    const [reply, ...rest] = commands.map(editOf);
    assert.equal((reply as { insertCommentReply: { thread: string } }).insertCommentReply.thread, "onYear");
    assert.deepEqual(rest, [
        { editComment: { id: "onYear", command: { setCommentStatus: { status: "resolved" } } } },
        { editComment: { id: "onCell", command: { setCommentStatus: { status: "active" } } } },
        { deleteComments: { ids: ["onYear", "onCell"] } },
    ]);
});

test("what isn't there is refused before anything is edited", async () => {
    const { session, commands } = document();
    const refused = async (call: Promise<unknown>, code: string, message: RegExp) => {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError, String(error));
            assert.equal(error.code, code);
            assert.match(error.message, message);
            return true;
        });
    };
    await refused(
        callTool(session, "add_comment", { at: [{ section: "section0" }], text: "?" }),
        "bad_range",
        /^Give the `start` and `end` of the text it's on, or its `quote`/u,
    );
    await refused(
        callTool(session, "add_comment", { at: [{ section: "section0" }], quote: "2022", text: "?" }),
        "no_match",
        /^Section section0's text doesn't say `2022`/u,
    );
    await refused(
        callTool(session, "add_comment", { at: [{ section: "x" }], quote: "a", text: "?" }),
        "no_section",
        /id x/u,
    );
    await refused(
        callTool(session, "add_comment_reply", { comment: "x", text: "?" }),
        "no_comment",
        /^The document has no comment with the id x: list_comments gives them\.$/u,
    );
    await refused(callTool(session, "set_comment_resolved", { comment: "x" }), "no_comment", /id x/u);
    await refused(
        callTool(session, "delete_comments", { comments: ["onYear", "x", "y"] }),
        "no_comment",
        /^The document has no comment with the id x, y: list_comments gives them\.$/u,
    );
    assert.deepEqual(commands, []);
});

test("live: threads on words and on a cell added, answered, resolved and deleted, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const { sections } = await callTool(session, "read_document", {});
        const { section, blocks } = sections[0]!;
        const paragraph = blocks.find(({ text }) => text?.startsWith("The Artemis program represents"))!;
        const grid = blocks.find(({ kind }) => kind === "table")!;
        const claude = { agentName: "Claude" };
        const onWords = await callTool(
            session,
            "add_comment",
            { at: [{ section }], start: paragraph.start, end: paragraph.end, quote: "return humans", text: "Crew?" },
            claude,
        );
        const onCell = await callTool(session, "add_comment", {
            at: [{ section }, { table: grid.table!, row: 3, column: 1 }],
            text: "Date?",
        });
        const reply = await callTool(session, "add_comment_reply", { comment: onWords.id, text: "Yes" });
        await callTool(session, "set_comment_resolved", { comment: reply.id });

        const all = (await callTool(session, "list_comments", { resolved: true })).threads as Threads;
        assert.deepEqual(
            all.map(({ id, author, text, resolved, at, quote, replies }) => ({
                id,
                author,
                text,
                resolved,
                cell: at?.[1],
                quote,
                replies: replies.map((one) => one.text),
            })),
            [
                {
                    id: onWords.id,
                    author: "Claude",
                    text: "Crew?",
                    resolved: true,
                    cell: undefined,
                    quote: "return humans",
                    replies: ["Yes"],
                },
                {
                    id: onCell.id,
                    author: "AI",
                    text: "Date?",
                    resolved: undefined,
                    cell: { table: grid.table, row: 3, column: 1 },
                    quote: "Artemis II",
                    replies: [],
                },
            ],
        );
        assert.deepEqual(
            ((await callTool(session, "list_comments", {})).threads as Threads).map(({ id }) => id),
            [onCell.id],
        );
        // The comment's marks don't change what the text reads.
        const read = (await callTool(session, "read_document", {})).sections[0]!.blocks;
        assert.equal(read.find(({ start }) => start.offset === paragraph.start.offset)?.text, paragraph.text);

        assert.deepEqual(await callTool(session, "delete_comments", { comments: [onWords.id, onCell.id] }), {
            deleted: 3,
            version: session.frontier(),
        });
        assert.deepEqual((await callTool(session, "list_comments", { resolved: true })).threads, []);
        for (let i = 0; i < 5; i++) await callTool(session, "undo", {});
        assert.deepEqual((await callTool(session, "list_comments", { resolved: true })).threads, []);
    });
});
