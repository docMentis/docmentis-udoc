/**
 * `delete_slides`, `reorder_slides`, `duplicate_slides`, `set_slide_hidden` and
 * `set_slide_background`: each the one slide edit it asks for, by the slides'
 * ids, each once; an id no slide has refused before anything is edited; and,
 * live, the demo's sample presentation reordered, copied, hidden from and cut,
 * then undone, and a slide's background painted and given back.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocCommand } from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { live, withSample } from "../../live.ts";
import { VERSION, executing, presentationStructure, slidesSession, type StandInSlide } from "../../model.ts";

/** A stand-in presentation of slides `s1` to `s4` that copies a slide as `c1`, `c2`… where it's asked to. */
function presentationOf() {
    const slides: StandInSlide[] = [{ id: "s1" }, { id: "s2" }, { id: "s3" }, { id: "s4" }];
    return executing(slidesSession(slides), (command: UDocCommand) => {
        const edit = (command as { presentation: { editSlide: { command: Record<string, unknown> } } }).presentation
            .editSlide.command;
        if (!("duplicateSlides" in edit)) return undefined;
        const { ids, to } = edit["duplicateSlides"] as { ids: string[]; to: number };
        const copies = ids.map((_, index) => `c${index + 1}`);
        slides.splice(to, 0, ...copies.map((id) => ({ id })));
        return { presentation: { slideEdited: { outcome: { slidesInserted: { ids: copies } } } } };
    });
}

/** The slide edits `commands` asked for. */
function edits(commands: UDocCommand[]): unknown[] {
    return commands.map(
        (command) => (command as { presentation: { editSlide: { command: unknown } } }).presentation.editSlide.command,
    );
}

test("each tool asks for its one edit, of each slide once", async () => {
    const { session, commands } = presentationOf();
    assert.deepEqual(await callTool(session, "delete_slides", { slides: ["s2", "s4", "s2"] }), {
        deleted: 2,
        version: VERSION,
    });
    assert.deepEqual(await callTool(session, "reorder_slides", { slides: ["s3", "s1"], to: 1 }), {
        slides: [
            { n: 3, id: "s3" },
            { n: 1, id: "s1" },
        ],
        version: VERSION,
    });
    assert.deepEqual(await callTool(session, "set_slide_hidden", { slides: ["s1"], hidden: true }), {
        version: VERSION,
    });
    await callTool(session, "set_slide_hidden", { slides: ["s1"], hidden: false });
    assert.deepEqual(edits(commands), [
        { deleteSlides: { ids: ["s2", "s4"] } },
        { reorderSlides: { ids: ["s3", "s1"], to: 0 } },
        { setSlideHidden: { ids: ["s1"], hidden: true } },
        { setSlideHidden: { ids: ["s1"], hidden: false } },
    ]);
});

test("a background is a color, a gradient, a pattern, a picture, or the layout's again", async () => {
    const { session, commands } = presentationOf();
    const pictures: unknown[] = [];
    Object.assign(session, {
        stageImage: (bytes: Uint8Array, type: string) => {
            pictures.push({ bytes: [...bytes], type });
            return { id: "i1", size: { width: 100, height: 50 } };
        },
    });
    const black = { base: { sRgb: { r: 0, g: 0, b: 0 } }, transforms: [] };
    const white = { base: { sRgb: { r: 255, g: 255, b: 255 } }, transforms: [] };
    const stops = [
        { color: "#000000", position: 0 },
        { color: "#FFFFFF", position: 100 },
    ];
    await callTool(session, "set_slide_background", { slides: ["s1", "s2"], background: "accent1" });
    await callTool(session, "set_slide_background", {
        slides: ["s3"],
        background: { gradient: { type: "linear", stops } },
    });
    await callTool(session, "set_slide_background", {
        slides: ["s3"],
        background: { gradient: { type: "radial", angle: 45, stops } },
    });
    await callTool(session, "set_slide_background", {
        slides: ["s2"],
        background: { pattern: { pattern: "diagonalBrick", color: "#000000", background: "#FFFFFF" } },
    });
    await callTool(session, "set_slide_background", { slides: ["s1"], background: "layout" });
    await callTool(session, "set_slide_background", {
        slides: ["s4"],
        background: { picture: { data: btoa("PNG"), mimeType: "image/png" } },
    });
    const gradient = (shade: unknown) => ({
        gradient: {
            stops: [
                { position: 0, color: black },
                { position: 1, color: white },
            ],
            shade,
            tileRect: null,
            flip: "none",
            rotateWithShape: true,
        },
    });
    assert.deepEqual(edits(commands), [
        { setSlideBackground: { ids: ["s1", "s2"], fill: { solid: { base: { scheme: "accent1" }, transforms: [] } } } },
        { setSlideBackground: { ids: ["s3"], fill: gradient({ linear: { angle: 90, scaled: false } }) } },
        {
            setSlideBackground: {
                ids: ["s3"],
                fill: gradient({ path: { kind: "circle", fillTo: { left: 0.5, top: 0.5, right: 0.5, bottom: 0.5 } } }),
            },
        },
        {
            setSlideBackground: {
                ids: ["s2"],
                fill: { pattern: { preset: "diagonalBrick", foreground: black, background: white } },
            },
        },
        { setSlideBackground: { ids: ["s1"] } },
        {
            setSlideBackground: {
                ids: ["s4"],
                fill: {
                    blip: {
                        blip: { source: { embed: "i1" }, effects: [] },
                        sourceRect: null,
                        mode: { stretch: { fillRect: { left: 0, top: 0, right: 0, bottom: 0 } } },
                        dpi: null,
                        rotateWithShape: true,
                    },
                },
            },
        },
    ]);
    assert.deepEqual(pictures, [{ bytes: [0x50, 0x4e, 0x47], type: "image/png" }]);
});

test("copies go right after the last of the slides copied, or where they're asked to", async () => {
    const { session, commands } = presentationOf();
    assert.deepEqual(await callTool(session, "duplicate_slides", { slides: ["s3", "s1"] }), {
        slides: [
            { n: 4, id: "c1" },
            { n: 5, id: "c2" },
        ],
        version: VERSION,
    });
    await callTool(session, "duplicate_slides", { slides: ["s2"], to: 1 });
    assert.deepEqual(edits(commands), [
        { duplicateSlides: { ids: ["s3", "s1"], to: 3 } },
        { duplicateSlides: { ids: ["s2"], to: 0 } },
    ]);
});

test("an id no slide has is refused, naming it, and nothing is edited", async () => {
    const { session, commands } = presentationOf();
    const calls = [
        callTool(session, "delete_slides", { slides: ["s1", "gone"] }),
        callTool(session, "reorder_slides", { slides: ["gone"], to: 1 }),
        callTool(session, "duplicate_slides", { slides: ["gone", "s1"] }),
        callTool(session, "set_slide_hidden", { slides: ["gone"], hidden: true }),
        callTool(session, "set_slide_background", { slides: ["gone"], background: "accent1" }),
    ];
    for (const call of calls) {
        await assert.rejects(call, (error: unknown) => {
            assert.ok(error instanceof ToolError);
            assert.equal(error.code, "no_slide");
            assert.match(error.message, /`gone`/u);
            return true;
        });
    }
    assert.deepEqual(commands, []);
});

test("live: slides moved, copied, hidden and deleted, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const list = async () =>
            (await presentationStructure(session)).slides.map(({ id, hidden }) => (hidden ? `(${id})` : id));
        const before = await list();
        const [a, b, c] = before;

        const moved = await callTool(session, "reorder_slides", { slides: [c!, a!], to: 1 });
        assert.deepEqual(moved.slides, [
            { n: 1, id: c },
            { n: 2, id: a },
        ]);
        assert.deepEqual((await list()).slice(0, 3), [c, a, b]);

        const { slides: copies } = await callTool(session, "duplicate_slides", { slides: [b!] });
        assert.deepEqual(
            copies.map(({ n }) => n),
            [4],
        );
        assert.equal((await list()).length, before.length + 1);

        await callTool(session, "set_slide_hidden", { slides: [a!], hidden: true });
        assert.equal((await list())[1], `(${a})`);

        assert.deepEqual(await callTool(session, "delete_slides", { slides: [copies[0]!.id, b!] }), {
            deleted: 2,
            version: session.frontier(),
        });
        assert.deepEqual((await list()).slice(0, 3), [c, `(${a})`, before[3]]);

        for (let i = 0; i < 4; i++) await callTool(session, "undo", {});
        assert.deepEqual(await list(), before);
    });
});

test("live: a slide's background painted, then its layout's again, then undone", live, async () => {
    await withSample("pptx/james-webb-space-telescope.pptx", async (session) => {
        const [slide] = session.presentation.model.root.slideIds();
        const background = () => session.presentation.model.slide(slide!).background();
        const before = background();

        await callTool(session, "set_slide_background", { slides: [slide!], background: "#336699" });
        assert.deepEqual(background(), { solid: { base: { sRgb: { r: 0x33, g: 0x66, b: 0x99 } }, transforms: [] } });

        await callTool(session, "set_slide_background", { slides: [slide!], background: "layout" });
        await callTool(session, "undo", {});
        await callTool(session, "undo", {});
        assert.deepEqual(background(), before);
    });
});
