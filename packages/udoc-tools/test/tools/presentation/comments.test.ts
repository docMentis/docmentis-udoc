/**
 * The comment tools: `list_comments` lists threads oldest first, each with
 * its replies and what it's on, the text it's on quoted with where it is,
 * resolved ones left out unless asked for; `insert_comment` opens a thread on
 * the slide, a shape, or text in one by its range or its quote, a quote
 * alone in the first shape that says it, signed with the agent's name;
 * `insert_comment_reply` and `set_comment_status` act on a reply's thread;
 * `delete_comments` refuses ids the slide hasn't; and, live, a thread of
 * each kind added to the demo's sample presentation, answered, resolved and
 * deleted, then undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type {
    Comment,
    CommentAt,
    ShapeNode,
    SlideCommentAnchor,
    TextSpan,
    UDocCommand,
    UDocOutcome,
} from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import type { ToolOutput } from "../../../src/catalog.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, executing, said, shape, slidesSession, story } from "../../model.ts";

/** The threads presentation's `list_comments` lists, by slide, as Word's aren't. */
type Threads = Extract<ToolOutput<"list_comments">["threads"][number], { n: number }>[];

/** Comment `id`, saying `text`, at `anchor`, with what else it has. */
function comment(
    id: string,
    text: string,
    anchor: SlideCommentAnchor,
    extra: Partial<Omit<Comment, "id" | "body">> = {},
): CommentAt<SlideCommentAnchor> {
    return {
        anchor,
        comment: { id, author: { name: "Ada" }, ...extra, body: story(text) } as unknown as Comment,
    };
}

/** A text box `box` saying `Launch in 2021`, `2021` the text comment `quoted` is on. */
const box = shape("box", "TextBox 1", {
    text: [
        [
            { regular: { text: "Launch in " } },
            { commentRangeStart: { comment: "quoted" } },
            { regular: { text: "2021" } },
            { commentRangeEnd: { comment: "quoted" } },
        ] as unknown as TextSpan[],
    ],
});

/** Slide `s2`'s comments: a thread on the slide with two replies, one on `2021`, a resolved one on the title. */
const COMMENTS = [
    comment("onSlide", "Check the dates", { slide: {} }, { created: "2026-12-07T10:00:00Z" }),
    comment("later", "Fixed it", { slide: {} }, { replyTo: "onSlide", created: "2026-12-07T11:00:00Z" }),
    comment("sooner", "On it", { slide: {} }, { replyTo: "onSlide", created: "2026-12-07T10:30:00Z" }),
    comment("quoted", "Was it 2021?", { text: { shape: "box" } }, { created: "2026-12-07T09:00:00Z" }),
    comment("done", "Shorter title", { shape: { shape: "title" } }, { status: "resolved", author: { name: "Bo" } }),
];

/** A stand-in presentation of an uncommented slide `s1`, and `s2` with `COMMENTS`, which inserts each comment. */
function presentation(...more: ShapeNode[]) {
    const shapes = [shape("title", "Title 1", { text: ["Launch"] }), box, ...more];
    const session = slidesSession([
        { id: "s1", shapes: [shape("other", "TextBox 2", { text: ["Launch in 2021"] })] },
        { id: "s2", shapes, comments: COMMENTS },
    ]);
    return executing(session, (command: UDocCommand): UDocOutcome | undefined => {
        if (!("presentation" in command)) return undefined;
        const edit = command.presentation;
        if ("insertComment" in edit) {
            return {
                presentation: {
                    commentsInserted: { slide: edit.insertComment.slide, ids: [edit.insertComment.comment.id] },
                },
            };
        }
        if ("insertCommentReply" in edit) {
            const { slide, comment: reply } = edit.insertCommentReply;
            return { presentation: { commentsInserted: { slide, ids: [reply.id] } } };
        }
        if ("deleteComments" in edit) {
            const { slide, ids } = edit.deleteComments;
            return { presentation: { commentsDeleted: { slide, ids: [...ids, "a reply"] } } };
        }
        return undefined;
    });
}

/** The presentation edit `command` asks for. */
function editOf(command: UDocCommand | undefined): unknown {
    return (command as { presentation: unknown }).presentation;
}

test("threads are listed oldest first, with their replies and what they're on, resolved ones on request", async () => {
    const { session } = presentation();
    const said = (id: string, text: string, created?: string, author = "Ada") => ({
        id,
        author,
        ...(created ? { created } : {}),
        text,
    });
    const quoted = {
        n: 2,
        ...said("quoted", "Was it 2021?", "2026-12-07T09:00:00Z"),
        at: [{ slide: "s2" }, { shape: "box" }],
        quote: "2021",
        start: { offset: 11 },
        end: { offset: 15 },
        replies: [],
    };
    const onSlide = {
        n: 2,
        ...said("onSlide", "Check the dates", "2026-12-07T10:00:00Z"),
        at: [{ slide: "s2" }],
        replies: [said("sooner", "On it", "2026-12-07T10:30:00Z"), said("later", "Fixed it", "2026-12-07T11:00:00Z")],
    };
    assert.deepEqual(await callTool(session, "list_comments", {}), { threads: [quoted, onSlide], version: VERSION });
    const done = {
        n: 2,
        ...said("done", "Shorter title", undefined, "Bo"),
        resolved: true,
        at: [{ slide: "s2" }, { shape: "title" }],
        replies: [],
    };
    // One without a time before those with.
    assert.deepEqual(await callTool(session, "list_comments", { resolved: true }), {
        threads: [done, quoted, onSlide],
        version: VERSION,
    });
});

test("a comment goes on the slide, a shape, or text in one, by its range or its quote, signed by the agent", async () => {
    const { session, commands } = presentation();
    const added = [
        await callTool(session, "insert_comment", { at: [{ slide: "s2" }], text: "Whole slide" }),
        await callTool(
            session,
            "insert_comment",
            { at: [{ slide: "s2" }, { shape: "title" }], text: 'a <b> & "c"\r\nline 2' },
            {
                agentName: "Claude",
            },
        ),
        // `2021` runs from offset 11, after the mark of the comment already on it.
        await callTool(session, "insert_comment", { at: [{ slide: "s2" }], text: "Year", quote: "2021" }),
        await callTool(session, "insert_comment", {
            at: [{ slide: "s2" }, { shape: "box" }],
            text: "Word",
            quote: "Launch",
        }),
        await callTool(session, "insert_comment", {
            at: [{ slide: "s2" }, { shape: "box" }],
            text: "Range",
            start: { offset: 7 },
            end: { offset: 9 },
        }),
    ];
    assert.deepEqual(added, [
        { id: "id1", version: VERSION },
        { id: "id2", version: VERSION },
        { id: "id3", version: VERSION },
        { id: "id4", version: VERSION },
        { id: "id5", version: VERSION },
    ]);
    const inserted = commands.map((command) => {
        const { insertComment } = editOf(command) as {
            insertComment: {
                slide: string;
                place: unknown;
                comment: { author: unknown; created: string; body: string };
            };
        };
        assert.match(insertComment.comment.created, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(Z|[+-]\d\d:\d\d)$/u);
        return [insertComment.place, insertComment.comment.author, insertComment.comment.body];
    });
    const xhtml = (inner: string) => `<body xmlns="http://www.w3.org/1999/xhtml">${inner}</body>`;
    assert.deepEqual(inserted, [
        [{ slide: {} }, { name: "AI" }, xhtml("<p>Whole slide</p>")],
        [
            { shape: { shape: "title" } },
            { name: "Claude" },
            xhtml("<p>a &lt;b&gt; &amp; &quot;c&quot;</p><p>line 2</p>"),
        ],
        [
            { text: { shape: "box", range: { start: { offset: 11 }, end: { offset: 15 } } } },
            { name: "AI" },
            xhtml("<p>Year</p>"),
        ],
        [
            { text: { shape: "box", range: { start: { offset: 0 }, end: { offset: 6 } } } },
            { name: "AI" },
            xhtml("<p>Word</p>"),
        ],
        [
            { text: { shape: "box", range: { start: { offset: 7 }, end: { offset: 9 } } } },
            { name: "AI" },
            xhtml("<p>Range</p>"),
        ],
    ]);
});

test("a reply, and a thread resolved, go to the thread a reply is in", async () => {
    const { session, commands } = presentation();
    assert.deepEqual(
        await callTool(session, "insert_comment_reply", { slide: "s2", comment: "later", text: "Thanks" }),
        {
            id: "id1",
            version: VERSION,
        },
    );
    assert.deepEqual(await callTool(session, "set_comment_status", { slide: "s2", comment: "later" }), {
        version: VERSION,
    });
    await callTool(session, "set_comment_status", { slide: "s2", comment: "done", resolved: false });
    const [reply, resolved, reopened] = commands.map(editOf) as [
        { insertCommentReply: { slide: string; thread: string; comment: { body: string } } },
        unknown,
        unknown,
    ];
    assert.equal(reply.insertCommentReply.thread, "onSlide");
    assert.deepEqual(resolved, {
        editComment: { slide: "s2", id: "onSlide", command: { setCommentStatus: { status: "resolved" } } },
    });
    assert.deepEqual(reopened, {
        editComment: { slide: "s2", id: "done", command: { setCommentStatus: { status: "active" } } },
    });
});

test("comments are deleted each once, and what isn't there is refused before anything is edited", async () => {
    const { session, commands } = presentation();
    assert.deepEqual(
        await callTool(session, "delete_comments", { slide: "s2", comments: ["done", "quoted", "done"] }),
        {
            deleted: 3,
            version: VERSION,
        },
    );
    assert.deepEqual(editOf(commands[0]), { deleteComments: { slide: "s2", ids: ["done", "quoted"] } });
    commands.length = 0;
    const refused = async (call: Promise<unknown>, code: string, message: string) => {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError);
            assert.equal(error.code, code);
            assert.match(error.message, new RegExp(message, "u"));
            return true;
        });
    };
    await refused(
        callTool(session, "delete_comments", { slide: "s2", comments: ["done", "x", "y"] }),
        "no_comment",
        "id x, y: list_comments gives them\\.$",
    );
    await refused(
        callTool(session, "insert_comment_reply", { slide: "s1", comment: "onSlide", text: "?" }),
        "no_comment",
        "Slide s1",
    );
    await refused(callTool(session, "set_comment_status", { slide: "s9", comment: "onSlide" }), "no_slide", "`s9`");
    await refused(
        callTool(session, "insert_comment", { at: [{ slide: "s2" }, { shape: "x" }], text: "?" }),
        "no_shape",
        "id x",
    );
    await refused(
        callTool(session, "insert_comment", { at: [{ slide: "s2" }], text: "?", quote: "2022" }),
        "no_match",
        "^No shape on slide s2 says `2022`",
    );
    await refused(
        callTool(session, "insert_comment", { at: [{ slide: "s1" }, { shape: "other" }], text: "?", quote: "launch" }),
        "no_match",
        "^Shape other's text doesn't say `launch`, as written",
    );
    await refused(
        callTool(session, "insert_comment", {
            at: [{ slide: "s2" }],
            text: "?",
            start: { offset: 0 },
            end: { offset: 2 },
        }),
        "no_shape",
        "give the shape as `at`'s second step",
    );
    await refused(
        callTool(session, "insert_comment", {
            at: [{ slide: "s2" }, { shape: "box" }],
            text: "?",
            end: { offset: 99 },
        }),
        "bad_range",
        "^Shape box's text runs from 0 to 17: 0 to 99",
    );
    assert.deepEqual(commands, []);
});

test("live: threads added, answered, resolved and deleted, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const slide = (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
        const title = slide.shapes.find((one) => one.text && said(one.text) === "MISSION OVERVIEW")!;
        const claude = { agentName: "Claude" };
        const onSlide = await callTool(
            session,
            "insert_comment",
            { at: [{ slide: slide.id }], text: "Check\nthe dates" },
            claude,
        );
        const onShape = await callTool(session, "insert_comment", {
            at: [{ slide: slide.id }, { shape: title.id }],
            text: "Bigger?",
        });
        const onText = await callTool(
            session,
            "insert_comment",
            { at: [{ slide: slide.id }], text: "Plural?", quote: "OVERVIEW" },
            claude,
        );
        const reply = await callTool(session, "insert_comment_reply", {
            slide: slide.id,
            comment: onSlide.id,
            text: "Yes",
        });
        await callTool(session, "insert_comment_reply", { slide: slide.id, comment: reply.id, text: "Done" }, claude);
        await callTool(session, "set_comment_status", { slide: slide.id, comment: onShape.id });

        const open = (await callTool(session, "list_comments", {})).threads as Threads;
        assert.deepEqual(
            open.map(({ n, id, author, text, at, quote, replies }) => ({
                n,
                id,
                author,
                text,
                shape: at[1]?.shape,
                quote,
                replies: replies.map((one) => [one.author, one.text]),
            })),
            [
                {
                    n: 2,
                    id: onSlide.id,
                    author: "Claude",
                    text: "Check\nthe dates",
                    shape: undefined,
                    quote: undefined,
                    replies: [
                        ["AI", "Yes"],
                        ["Claude", "Done"],
                    ],
                },
                {
                    n: 2,
                    id: onText.id,
                    author: "Claude",
                    text: "Plural?",
                    shape: title.id,
                    quote: "OVERVIEW",
                    replies: [],
                },
            ],
        );
        const all = (await callTool(session, "list_comments", { resolved: true })).threads;
        assert.deepEqual(
            all.map(({ id, resolved }) => [id, resolved]),
            [
                [onSlide.id, undefined],
                [onShape.id, true],
                [onText.id, undefined],
            ],
        );
        // The quote's marks don't change what the shape reads.
        const read = (await callTool(session, "read_slides", { from: 2, to: 2 })).slides[0]!;
        assert.equal(said(read.shapes.find((one) => one.id === title.id)!.text!), "MISSION OVERVIEW");

        assert.deepEqual(
            await callTool(session, "delete_comments", { slide: slide.id, comments: [onSlide.id, onText.id] }),
            {
                deleted: 4,
                version: session.frontier(),
            },
        );
        assert.deepEqual(
            (await callTool(session, "list_comments", { resolved: true })).threads.map(({ id }) => id),
            [onShape.id],
        );
        for (let i = 0; i < 7; i++) await callTool(session, "undo", {});
        assert.deepEqual((await callTool(session, "list_comments", { resolved: true })).threads, []);
    });
});
