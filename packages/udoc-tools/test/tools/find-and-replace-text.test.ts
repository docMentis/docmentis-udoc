/**
 * `find_and_replace_text`: every match replaced where it is, by the text
 * command `replaceText` on what differs in the text it's in, the last first,
 * as one step to undo, in the format where it lands, no one's selection
 * touched; a match no address reaches left and counted; and, live, what it
 * does to the demo's samples.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SearchMatch, ShapeNode, TextBlock, UDocCommand, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { callTool } from "../../src/call.ts";
import { live, withSample } from "../live.ts";
import { VERSION, documentSession, editOnly, executing, slidesSession } from "../model.ts";

/** A paragraph of `text`, its characters bold. */
function bold(text: string): TextBlock {
    return {
        paragraph: {
            properties: { props: [] },
            end: { mark: { properties: { props: [] } } },
            spans: text ? [{ regular: { properties: { props: [{ bold: true }] }, text } }] : [],
        },
    } as unknown as TextBlock;
}

/** What a match at `start` to `end` of `box`'s text on slide `s1` selects; none for -1. */
function shapeText(start: number, end: number): UDocSelection | undefined {
    if (start < 0) return undefined;
    const range = { story: "story", anchor: { offset: start }, focus: { offset: end } };
    return {
        presentation: { shapes: { container: { slide: "s1" }, selection: { shapeText: ["box", { range }] } } },
    } as UDocSelection;
}

/**
 * `session`, whose search finds a match at each of `found`, its selection
 * as `select` gives it: a stand-in search, in document order.
 */
function searching(session: WasmSession, found: [number, number][], select = shapeText): WasmSession {
    const match = ([start, end]: [number, number]): SearchMatch =>
        ({ location: { start: [start], end: [end] }, plane: 0, page: 0, quads: [], context: ["", "Q3", ""] }) as never;
    return Object.assign(session, {
        search: () => ({ matches: found.map(match), next: null }),
        searchMatchSelection: ({ start: [start], end: [end] }: SearchMatch["location"]) => select(start!, end!),
    });
}

/**
 * A stand-in presentation whose slide `s1` holds text box `box`, `Q3 and Q3`,
 * bold, with `selection` selected, its search finding `found`; executing as
 * `execute` does.
 */
function presentationOf(found: [number, number][], execute?: (command: UDocCommand) => undefined) {
    const box = {
        shape: {
            id: "box",
            nonVisual: { name: "TextBox 1", placeholder: null, hidden: false },
            textBody: { content: { story: { id: "story", blocks: [bold("Q3 and Q3")] } } },
        },
    } as unknown as ShapeNode;
    const selection: UDocSelection = { presentation: { slides: { ids: ["s1"] } } };
    const stand = executing(slidesSession([{ id: "s1", shapes: [box] }]), execute, selection);
    return { ...stand, session: searching(stand.session, found), selection };
}

/** The text command each of `commands` runs on shape `box`'s text. */
function textCommands(commands: UDocCommand[]): unknown[] {
    return commands.map((command) => {
        const { container, command: edit } = (
            command as {
                presentation: { editShape: { container: unknown; command: { editShapeText: { command: unknown } } } };
            }
        ).presentation.editShape;
        assert.deepEqual(container, { slide: "s1" });
        return edit.editShapeText.command;
    });
}

/** Replacing `start` to `end` with `blocks`. */
function replaced(start: number, end: number, ...blocks: TextBlock[]) {
    return { replaceText: { range: { start: { offset: start }, end: { offset: end } }, fragment: { blocks } } };
}

test("every match is replaced where it is, the last first, in its format, as one step, no selection touched", async () => {
    const { session, commands, steps, selected, selection } = presentationOf([
        [0, 2],
        [7, 9],
    ]);
    assert.deepEqual(editOnly(await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "Q4" })), {
        replaced: 2,
        version: VERSION,
    });
    assert.deepEqual(textCommands(commands), [replaced(7, 9, bold("Q4")), replaced(0, 2, bold("Q4"))]);
    assert.equal(steps.length, 1);
    assert.deepEqual(selected, []);
    assert.deepEqual(session.selection(), selection);
});

test("an empty replacement deletes each match, and a line's end in one makes a paragraph, what it keeps kept", async () => {
    const { session, commands } = presentationOf([[0, 2]]);
    await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "" });
    await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "Q3\nQ4" });
    await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "Q3\n" });
    assert.deepEqual(textCommands(commands), [
        replaced(0, 2),
        replaced(2, 2, bold(""), bold("Q4")),
        replaced(2, 2, bold(""), bold("")),
    ]);
});

test("a match no address reaches is left, and counted", async () => {
    const { session, commands } = presentationOf([
        [-1, -1],
        [7, 9],
    ]);
    assert.deepEqual(editOnly(await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "Q4" })), {
        replaced: 1,
        skipped: 1,
        version: VERSION,
    });
    assert.equal(commands.length, 1);
});

test("a match the engine won't edit is passed over; with none replaced, its refusal fails the call", async () => {
    const refusing = (at: number) => (command: UDocCommand) => {
        const [edit] = textCommands([command]) as [{ replaceText: { range: { start: { offset: number } } } }];
        if (edit.replaceText.range.start.offset === at) throw new UDocError("notEntitled", "Editing needs a license.");
        return undefined;
    };
    const some = presentationOf(
        [
            [0, 2],
            [7, 9],
        ],
        refusing(7),
    );
    assert.deepEqual(
        editOnly(await callTool(some.session, "find_and_replace_text", { query: "Q3", replacement: "Q4" })),
        {
            replaced: 1,
            version: VERSION,
        },
    );
    const none = presentationOf([[7, 9]], refusing(7));
    await assert.rejects(callTool(none.session, "find_and_replace_text", { query: "Q3", replacement: "Q4" }), {
        name: "UDocError",
        code: "notEntitled",
        message: "Editing needs a license.",
    });
    // The undo group ended, with what was tried in it, as the stand-in logs it.
    assert.deepEqual(none.steps, [none.commands]);
});

test("no match replaces nothing", async () => {
    const { session, commands } = presentationOf([]);
    assert.deepEqual(editOnly(await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "Q4" })), {
        replaced: 0,
        version: VERSION,
    });
    assert.deepEqual(commands, []);
});

test("a Word document's matches are replaced in the section's text they're in", async () => {
    const stand = executing(documentSession([[bold("Q3 then Q3")]]));
    const select = (start: number, end: number): UDocSelection =>
        ({
            wordprocessing: {
                sectionText: {
                    section: "section0",
                    selection: {
                        range: { story: "section0-story", anchor: { offset: start }, focus: { offset: end } },
                    },
                },
            },
        }) as UDocSelection;
    const session = searching(stand.session, [[8, 10]], select);
    assert.deepEqual(editOnly(await callTool(session, "find_and_replace_text", { query: "Q3", replacement: "Q4" })), {
        replaced: 1,
        version: VERSION,
    });
    assert.deepEqual(stand.commands, [
        { wordprocessing: { editSectionText: { story: "section0-story", command: replaced(8, 10, bold("Q4")) } } },
    ]);
});

test("live: a Word document's every match is replaced, and one undo puts them back", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const count = async (query: string) => (await callTool(session, "find_text", { query })).matches.length;
        assert.equal(await count("Artemis"), 32);
        const answer = await callTool(session, "find_and_replace_text", { query: "Artemis", replacement: "Zephyr" });
        assert.deepEqual(editOnly(answer), { replaced: 32, version: session.frontier() });
        // Each paragraph it changed, as read_text reads it now, laid out: on its page, saying what it wrote.
        const blocks = answer.texts.flatMap(({ blocks }) => blocks as { text: string; page?: number }[]);
        assert.ok(blocks.length > 0);
        assert.ok(
            blocks.every(({ text }) => !text.includes("Artemis")),
            "nothing it left",
        );
        assert.equal(
            blocks.map(({ text }) => text.split("Zephyr").length - 1).reduce((a, b) => a + b, 0),
            32,
        );
        assert.ok(answer.texts[0]!.at.length > 1 || blocks.some(({ page }) => page !== undefined), "laid out");
        assert.equal(await count("Artemis"), 0);
        assert.equal(await count("Zephyr"), 32);
        session.undo();
        assert.equal(await count("Artemis"), 32);
        assert.equal(await count("Zephyr"), 0);
    });
});

test("live: what the person has selected stays selected", live, async () => {
    await withSample("docx/nasa-artemis-status-report.docx", async (session) => {
        const options = { caseSensitive: false, fuzzy: false, regex: false };
        const [first] = session.search(0, "status", options).matches;
        const selected = session.searchMatchSelection(first!.location)!;
        session.setSelection(0, selected);
        assert.deepEqual(
            editOnly(await callTool(session, "find_and_replace_text", { query: "Artemis", replacement: "Zephyr" })),
            { replaced: 32, version: session.frontier() },
        );
        assert.deepEqual(session.selection(), selected);
    });
});

test("live: a presentation's matches are replaced as asked, an empty replacement deleting", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const find = async (query: string) =>
            (await callTool(session, "find_text", { query, caseSensitive: true })).matches;
        const capitalized = (await find("Telescope")).length;
        const replace = { query: "Telescope", caseSensitive: true, replacement: "Observatory" };
        const answer = await callTool(session, "find_and_replace_text", replace);
        assert.deepEqual(editOnly(answer), { replaced: capitalized, version: session.frontier() });
        // Each text it changed, as read_slides reads it now: a shape's with how it fits its box.
        const written = answer.texts
            .flatMap(({ blocks }) => blocks.map((block) => (block as { text: string }).text))
            .join("\n");
        assert.equal(written.split("Observatory").length - 1, capitalized);
        assert.ok(answer.texts.some(({ fit }) => fit !== undefined));
        assert.equal((await find("Telescope")).length, 0);
        assert.ok((await find("telescope")).length > 0, "the lowercase ones are left");
        const acronyms = (await find(" (JWST)")).length;
        assert.ok(acronyms > 0);
        assert.deepEqual(
            editOnly(await callTool(session, "find_and_replace_text", { query: " (JWST)", replacement: "" })),
            {
                replaced: acronyms,
                version: session.frontier(),
            },
        );
        assert.equal((await find("(JWST)")).length, 0);
        assert.equal((await find("Webb Space Observatory is")).length, 1);
    });
});
