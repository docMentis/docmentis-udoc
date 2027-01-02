/**
 * `create_slide`: a slide made where it's asked for, after the last by default, on
 * the slide layout named, in any case, the slide master of the slide before it
 * deciding between two of one name; its placeholders given back; a name no
 * layout has refused, saying which there are; and, live, a slide added to the
 * demo's sample presentation, filled, and undone, and one in a presentation
 * that numbers its slides.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, liveCase, withCase, withSample } from "../../live.ts";
import {
    VERSION,
    executing,
    presentationStructure,
    said,
    shape,
    slidesSession,
    type StandInSlide,
} from "../../model.ts";

/** A stand-in presentation of `slides` that adds slide `new`, a title and a body placeholder on it, where it's asked to. */
function presentationOf(slides: StandInSlide[]) {
    return executing(slidesSession(slides), (command: UDocCommand) => {
        const { createSlide } = (
            command as { presentation: { editSlide: { command: { createSlide: { index: number } } } } }
        ).presentation.editSlide.command;
        const shapes = [
            shape("t", "Title 1", { placeholder: "title" }),
            shape("b", "Content Placeholder 2", { placeholder: "body" }),
        ];
        slides.splice(createSlide.index, 0, { id: "new", shapes });
        return { presentation: { slideEdited: { outcome: { slidesInserted: { ids: ["new"] } } } } };
    });
}

/** What `commands` asked to create. */
function created(commands: UDocCommand[]): unknown[] {
    return commands.map(
        (command) =>
            (command as { presentation: { editSlide: { command: { createSlide: unknown } } } }).presentation.editSlide
                .command.createSlide,
    );
}

test("a slide after the last by default, or where it's asked for, with its placeholders", async () => {
    const { session, commands } = presentationOf([{ id: "s1" }, { id: "s2" }]);
    assert.deepEqual(await callTool(session, "create_slide", {}), {
        n: 3,
        id: "new",
        shapes: [
            { id: "t", name: "Title 1", placeholder: "title" },
            { id: "b", name: "Content Placeholder 2", placeholder: "body" },
        ],
        version: VERSION,
    });
    assert.equal((await callTool(session, "create_slide", { at: 1, layout: "title AND content" })).n, 1);
    await callTool(session, "create_slide", { at: 99 });
    assert.deepEqual(created(commands), [{ index: 2 }, { index: 0, layout: "content" }, { index: 4 }]);
});

test("of two layouts of one name, the one in the slide master of the slide before it", async () => {
    const { session, commands } = presentationOf([{ id: "s1" }, { id: "s2", layout: "other" }]);
    Object.assign(session.presentation.model, {
        slideMasters: {
            summary: () => [
                { id: "m1", slideLayouts: [{ id: "content", name: "Title and Content" }] },
                {
                    id: "m2",
                    slideLayouts: [
                        { id: "content2", name: "Title and Content" },
                        { id: "other", name: "Blank" },
                    ],
                },
            ],
        },
    });
    await callTool(session, "create_slide", { at: 3, layout: "Title and Content" });
    await callTool(session, "create_slide", { at: 1, layout: "Title and Content" });
    assert.deepEqual(created(commands), [
        { index: 2, layout: "content2" },
        { index: 0, layout: "content" },
    ]);
});

test("a layout no slide layout is named, and none to take, are refused, naming those there are", async () => {
    const refused = async (slides: StandInSlide[], input: { layout?: string }, message: RegExp) => {
        const { session, commands } = presentationOf(slides);
        await assert.rejects(callTool(session, "create_slide", input), (error: unknown) => {
            assert.ok(error instanceof ToolError);
            assert.equal(error.code, "no_layout");
            assert.match(error.message, message);
            return true;
        });
        assert.deepEqual(commands, []);
    };
    await refused([{ id: "s1" }], { layout: "Nope" }, /named `Nope`.*: `Title and Content`\.$/u);
    await refused([], {}, /no slide to take a slide layout from.*`Title and Content`\.$/u);
});

test("live: a slide added on a layout, filled, and undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const count = async () => (await presentationStructure(session)).slides.length;
        const before = await count();
        const added = await callTool(session, "create_slide", { at: 3, layout: "Title and Content" });
        assert.equal(added.n, 3);
        assert.equal(await count(), before + 1);
        assert.deepEqual(
            added.shapes.map(({ placeholder }) => placeholder),
            ["title", "object"],
        );
        for (const { id, placeholder } of added.shapes) {
            const text = placeholder === "title" ? "Next steps" : "Plan\nBuild";
            await callTool(session, "replace_text", {
                at: [{ slide: added.id }, { shape: id }],
                paragraphs: [{ text }],
            });
        }
        const [slide] = (await callTool(session, "read_slides", { from: 3, to: 3 })).slides;
        assert.equal(slide!.id, added.id);
        assert.equal(slide!.layout, "Title and Content");
        assert.deepEqual(
            slide!.shapes.map(({ text }) => text && said(text)),
            ["Next steps", "Plan\nBuild"],
        );

        for (let i = 0; i < 3; i++) await callTool(session, "undo", {});
        assert.equal(await count(), before);
    });
});

const NUMBERED = "pptx/writer_srds12/document.pptx";
test(
    "live: after a title slide, a content slide with the number its deck gives slides",
    liveCase(NUMBERED),
    async () => {
        await withCase(NUMBERED, async (session) => {
            const added = await callTool(session, "create_slide", { at: 2 });
            const [slide] = (await callTool(session, "read_slides", { from: 2, to: 2 })).slides;
            assert.equal(slide!.layout, "Title and Content");
            assert.deepEqual(
                added.shapes.map(({ placeholder }) => placeholder),
                ["title", "object", "slideNumber"],
            );
        });
    },
);
