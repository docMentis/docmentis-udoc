/**
 * A Word document's headers and footers: their text takes the text tools at
 * `[{ header }]` and `[{ footer }]`, as get_structure names them, each edit
 * the engine's `editHeaderText` or `editFooterText`, a revision with `track`;
 * a header no section names refused; paste_at refusing them, pasting
 * nothing; and, live, a test case's footer cell edited as a suggestion,
 * listed after the body's, found and replaced in, settled and undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import type { EditTextPath } from "../../../src/tools/wordprocessing/address.ts";
import { liveCase, withCase } from "../../live.ts";
import { documentSession, executing, paragraph } from "../../model.ts";

/** A stand-in document with body `Body text`, header `h` reading `Confidential` and footer `f` reading `Page`. */
function documentOf() {
    return executing(
        documentSession([[paragraph("Body text")]], [], [], {
            headers: { h: [paragraph("Confidential")] },
            footers: { f: [paragraph("Page")] },
            sectionProperties: {
                headers: [{ kind: "default", id: "h" }],
                footers: [{ kind: "default", id: "f" }],
            },
        } as never),
    );
}

/** The Word command `command` is. */
function wordOf(command: UDocCommand | undefined): Record<string, { command: Record<string, unknown> }> {
    return (command as { wordprocessing: Record<string, { command: Record<string, unknown> }> }).wordprocessing;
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

test("a header's and a footer's text take the text tools, each edit its own command, a revision with `track`", async () => {
    const { session, commands } = documentOf();
    await callTool(session, "replace_text", {
        at: [{ header: "h" }],
        quote: "Confidential",
        paragraphs: [{ text: "Internal" }],
        track: true,
    });
    const header = wordOf(commands[0])["editHeaderText"] as unknown as {
        header: string;
        command: { replaceText: { revision?: { author: string } } };
    };
    assert.equal(header.header, "h");
    assert.equal(header.command.replaceText.revision?.author, "AI");

    await callTool(session, "replace_text", {
        at: [{ footer: "f" }],
        start: { offset: 4 },
        end: { offset: 4 },
        paragraphs: [{ text: " 1" }],
    });
    const footer = wordOf(commands[1])["editFooterText"] as unknown as {
        footer: string;
        command: { replaceText: { revision?: unknown } };
    };
    assert.equal(footer.footer, "f");
    assert.equal(footer.command.replaceText.revision, undefined);

    // One no section names isn't there to edit.
    await refused(
        callTool(session, "insert_text", { at: [{ header: "nope" }], paragraphs: [{ text: "x" }] }),
        "no_header",
        /no header with the id nope/u,
    );
    assert.equal(commands.length, 2);
});

test("paste_at refuses a header or a footer, pasting nothing", async () => {
    const { session, commands } = documentOf();
    for (const at of [[{ header: "h" }], [{ footer: "f" }]] as EditTextPath[]) {
        await refused(
            callTool(session, "paste_at", { text: { at } }),
            "not_pasted",
            /doesn't paste in a header or a footer yet: insert_text and replace_text write in its text/u,
        );
    }
    assert.equal(commands.length, 0);
});

const CASE = "docx/awery_charter_brief/document.docx";

test(
    "live: a footer's text is edited as a suggestion, listed after the body's, settled and undone",
    liveCase(CASE),
    async () => {
        await withCase(CASE, async (session) => {
            const { sections } = (await callTool(session, "get_structure", {})) as {
                sections: { section: string; footers: { default: string } }[];
            };
            const [{ section, footers }] = sections as [(typeof sections)[0]];
            const footer = footers.default;
            const { texts } = (await callTool(session, "read_text", { at: [{ footer }] })) as {
                texts: {
                    blocks: { table?: string; cells?: { at: EditTextPath; blocks: { text?: string }[] }[][] }[];
                }[];
            };
            // The cell reading `Page  of , OLYAART`, its page numbers fields.
            const cell = texts[0]!.blocks
                .flatMap(({ cells }) => cells ?? [])
                .flat()
                .find(({ blocks }) => blocks.some(({ text }) => text?.includes("OLYAART")))!.at;
            const before = await callTool(session, "read_text", { at: cell });

            await callTool(session, "replace_text", {
                at: [{ section }],
                start: { offset: 0 },
                end: { offset: 0 },
                paragraphs: [{ text: "Note: " }],
                track: true,
            });
            const edited = (await callTool(session, "replace_text", {
                at: cell,
                quote: "OLYAART",
                paragraphs: [{ text: "ACME" }],
                track: true,
            })) as { tracked?: true; text: { blocks: { text: string }[] } };
            assert.equal(edited.tracked, true);
            assert.match(edited.text.blocks[0]!.text, /<del [^>]*>OLYAART<\/del><ins [^>]*>ACME<\/ins>/u);

            // The body's first, then the footer's; and the footer's alone by its `at`.
            type Listed = { revisions: { id: string; kind: string; text: string; at: unknown }[] };
            const all = (await callTool(session, "list_revisions", {})) as Listed;
            assert.deepEqual(
                all.revisions.map(({ kind, text, at }) => [kind, text, at]),
                [
                    ["insertion", "Note: ", [{ section }]],
                    ["deletion", "OLYAART", cell],
                    ["insertion", "ACME", cell],
                ],
            );
            const inFooter = (await callTool(session, "list_revisions", { at: [{ footer }] })) as Listed;
            assert.deepEqual(
                inFooter.revisions.map(({ text }) => text),
                ["OLYAART", "ACME"],
            );

            // Find and replace reaches it too.
            const found = (await callTool(session, "find_and_replace_text", { query: "Page", replacement: "Pg" })) as {
                replaced: number;
                skipped?: number;
                texts: { at: unknown }[];
            };
            assert.ok(found.replaced >= 1);
            assert.equal(found.skipped, undefined);
            assert.ok(found.texts.some(({ at }) => JSON.stringify(at) === JSON.stringify(cell)));

            const accepted = (await callTool(session, "accept_all_revisions", {})) as { settled: number };
            assert.equal(accepted.settled, 3);
            assert.deepEqual(((await callTool(session, "list_revisions", {})) as Listed).revisions, []);

            // Settling, the replace and both edits undo, a step each.
            for (let step = 0; step < 4; step++) await callTool(session, "undo", {});
            const after = (await callTool(session, "read_text", { at: cell })) as { texts: unknown };
            assert.deepEqual(after.texts, (before as { texts: unknown }).texts);
        });
    },
);
