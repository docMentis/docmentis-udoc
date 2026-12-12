/**
 * The comment tools in a Word document: `list_comments` lists threads in the
 * order of the text they're on, through the sections and the tables' cells,
 * each with its replies, the text it's on quoted with its address, resolved
 * ones left out unless asked for; `insert_comment` opens a thread on text in a
 * section, a cell or a text box, signed with the agent's name;
 * `insert_comment_reply` and `set_comment_status` act on a reply's thread;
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
import { VERSION, documentSession, executing, firstSection, paragraph, story } from "../../model.ts";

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
    cell.rows[0]!.regular.cells.push({ regular: { body: { content: { story: story(marked("onCell", "Cell")) } } } });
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
        await callTool(session, "insert_comment", { at: [{ section: "section0" }], quote: "Launch", text: "Hi" }),
        await callTool(
            session,
            "insert_comment",
            { at: [{ section: "section0" }], start: { offset: 0 }, end: { offset: 6 }, text: "a <b>\nc" },
            { agentName: "Claude" },
        ),
        await callTool(session, "insert_comment", {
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
    assert.deepEqual(await callTool(session, "insert_comment_reply", { comment: "reply", text: "Thanks" }), {
        id: "id1",
        version: VERSION,
    });
    assert.deepEqual(await callTool(session, "set_comment_body", { comment: "reply", text: "a < b\nc" }), {
        version: VERSION,
    });
    assert.deepEqual(editOf(commands.at(-1)!), {
        editComment: {
            id: "reply",
            command: {
                setCommentBody: { body: '<body xmlns="http://www.w3.org/1999/xhtml"><p>a &lt; b</p><p>c</p></body>' },
            },
        },
    });
    commands.pop();
    assert.deepEqual(await callTool(session, "set_comment_status", { comment: "reply" }), { version: VERSION });
    await callTool(session, "set_comment_status", { comment: "onCell", resolved: false });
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
        callTool(session, "insert_comment", { at: [{ section: "section0" }], text: "?" }),
        "bad_range",
        /^Give the `start` and `end` of the text it's on, or its `quote`/u,
    );
    await refused(
        callTool(session, "insert_comment", { at: [{ section: "section0" }], quote: "2022", text: "?" }),
        "no_match",
        /^Section section0's text doesn't say `2022`/u,
    );
    await refused(
        callTool(session, "insert_comment", { at: [{ section: "x" }], quote: "a", text: "?" }),
        "no_section",
        /id x/u,
    );
    await refused(
        callTool(session, "insert_comment_reply", { comment: "x", text: "?" }),
        "no_comment",
        /^The document has no comment with the id x: list_comments gives them\.$/u,
    );
    await refused(callTool(session, "set_comment_status", { comment: "x" }), "no_comment", /id x/u);
    await refused(
        callTool(session, "delete_comments", { comments: ["onYear", "x", "y"] }),
        "no_comment",
        /^The document has no comment with the id x, y: list_comments gives them\.$/u,
    );
    assert.deepEqual(commands, []);
});

test("live: threads on words and on a cell added, answered, resolved and deleted, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const { section, blocks } = await firstSection(session);
        const paragraph = blocks.find(({ text }) => text?.startsWith("The Artemis program represents"))!;
        const grid = blocks.find(({ kind }) => kind === "table")!;
        const claude = { agentName: "Claude" };
        const onWords = await callTool(
            session,
            "insert_comment",
            { at: [{ section }], start: paragraph.start, end: paragraph.end, quote: "return humans", text: "Crew?" },
            claude,
        );
        const onCell = await callTool(session, "insert_comment", {
            at: [{ section }, { table: grid.table!, row: 3, column: 1 }],
            text: "Date?",
        });
        const reply = await callTool(session, "insert_comment_reply", { comment: onWords.id, text: "Yes" });
        await callTool(session, "set_comment_body", { comment: reply.id, text: "Maybe" });
        const rewritten = (await callTool(session, "list_comments", {})).threads as Threads;
        assert.deepEqual(
            rewritten.find(({ id }) => id === onWords.id)?.replies.map(({ text }) => text),
            ["Maybe"],
        );
        await callTool(session, "set_comment_body", { comment: reply.id, text: "Yes" });
        await callTool(session, "set_comment_status", { comment: reply.id });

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
        const read = (await firstSection(session)).blocks;
        assert.equal(read.find(({ start }) => start.offset === paragraph.start.offset)?.text, paragraph.text);

        assert.deepEqual(await callTool(session, "delete_comments", { comments: [onWords.id, onCell.id] }), {
            deleted: 3,
            version: session.frontier(),
        });
        assert.deepEqual((await callTool(session, "list_comments", { resolved: true })).threads, []);
        for (let i = 0; i < 7; i++) await callTool(session, "undo", {});
        assert.deepEqual((await callTool(session, "list_comments", { resolved: true })).threads, []);
    });
});

test("live: a comment between two places in the body, in document order, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const { section, blocks } = await firstSection(session);
        const paragraph = blocks.find(({ text }) => text?.startsWith("The Artemis program represents"))!;
        const start = { section, offset: paragraph.start.offset };
        const end = { section, offset: paragraph.start.offset + 11 };
        const between = (input: object) => callTool(session, "insert_comment_between", input as never);
        await assert.rejects(
            between({ start: end, end: start, text: "x" }),
            (error: unknown) => error instanceof ToolError && error.code === "bad_range",
        );
        await assert.rejects(
            between({ start, end: { section: "nowhere", offset: 0 }, text: "x" }),
            (error: unknown) => error instanceof ToolError && error.code === "no_section",
        );
        const { id } = await between({ start, end, text: "Which program?" });
        const [thread] = (await callTool(session, "list_comments", {})).threads as Threads;
        assert.deepEqual([thread?.id, thread?.text, thread?.quote], [id, "Which program?", "The Artemis"]);
        await callTool(session, "undo", {});
        assert.deepEqual((await callTool(session, "list_comments", {})).threads, []);
    });
});

test("live: a comment taken off its text, put on other text, and by its two ends, then undone", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const { section, blocks } = await firstSection(session);
        const paragraph = blocks.find(({ text }) => text?.startsWith("The Artemis program represents"))!;
        const at: [{ section: string }] = [{ section }];
        const { id } = await callTool(session, "insert_comment", {
            at,
            start: paragraph.start,
            end: paragraph.end,
            quote: "return humans",
            text: "Crew?",
        });
        const quoted = async () => ((await callTool(session, "list_comments", {})).threads as Threads)[0]?.quote;
        assert.equal(await quoted(), "return humans");
        const refusedWith = async (call: Promise<unknown>, code: string) =>
            await assert.rejects(call, (error: unknown) => error instanceof ToolError && error.code === code);
        await refusedWith(
            callTool(session, "insert_comment_range", { at, quote: "The Artemis", comment: id }),
            "has_range",
        );

        await callTool(session, "delete_comment_range", { comment: id });
        assert.equal(await quoted(), undefined);
        await refusedWith(callTool(session, "delete_comment_range", { comment: id }), "no_range");
        await refusedWith(callTool(session, "delete_comment_range", { comment: "x" }), "no_comment");

        const put = await callTool(session, "insert_comment_range", {
            at,
            start: paragraph.start,
            end: paragraph.end,
            quote: "The Artemis",
            comment: id,
        });
        assert.deepEqual(put, { quote: "The Artemis", version: session.frontier() });
        assert.equal(await quoted(), "The Artemis");

        await callTool(session, "delete_comment_range", { comment: id });
        const from = paragraph.start.offset;
        await callTool(session, "insert_comment_range_start", { at, offset: from, comment: id });
        await refusedWith(
            callTool(session, "insert_comment_range_start", { at, offset: from, comment: id }),
            "has_range",
        );
        // The start mark is a unit of the text, which the end's offset counts.
        await callTool(session, "insert_comment_range_end", { at, offset: from + 1 + 3, comment: id });
        assert.equal(await quoted(), "The");

        for (let i = 0; i < 6; i++) await callTool(session, "undo", {});
        assert.deepEqual((await callTool(session, "list_comments", {})).threads, []);
    });
});
