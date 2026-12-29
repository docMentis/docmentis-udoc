/**
 * The tools on what a slide show plays: `patch_slide_transition`,
 * `patch_slide_show`, and those that read, make, change, order and delete a
 * slide's animations. Each runs the engine's command, in the engine's words, for
 * what it's asked in PowerPoint's; what can't be is refused before anything runs,
 * saying what can; and an edit answers with the animations as they now play.
 * `npm run e2e -- mcp` runs them on the engine.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type {
    Affine,
    Animation,
    AnimationAfterEffect,
    AnimationCommand,
    AnimationParameter,
    AnimationTextUnit,
    PaintColor,
    Path,
    Rect,
    SlideShowPatch,
    UDocCommand,
} from "@docmentis/udoc-wasm";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import {
    ANIMATION_PRESETS,
    VERSION,
    animation,
    executing,
    shape,
    slidesSession,
    type StandInPresentation,
    type StandInSlide,
} from "../../model.ts";

/** The command on a slide's animations in `command`. */
function edit(command: UDocCommand): { slide: string; command: AnimationCommand } {
    return (command as { presentation: { editAnimation: { slide: string; command: AnimationCommand } } }).presentation
        .editAnimation;
}

/**
 * A stand-in presentation of `slides`, whose engine says each animation edit
 * did what `did` gives, `did` changing the slides as it would.
 */
function show(slides: StandInSlide[], did: (command: AnimationCommand) => object = () => ({})) {
    return executing(slidesSession(slides), (command) => {
        if (!("editAnimation" in (command as { presentation: object }).presentation)) return undefined;
        return { presentation: { animationEdited: { slide: "s1", outcome: did(edit(command).command) } } } as never;
    });
}

/** The slide the tests animate: a text, a picture's stand-in and what it plays. */
const slideOf = (animations: Animation[] = []): StandInSlide => ({
    id: "s1",
    shapes: [shape("t", "Points", { text: ["One", "Two"] }), shape("p", "Oval")],
    animations,
});

async function refused(call: Promise<unknown>, code: string, says: RegExp): Promise<void> {
    await assert.rejects(call, (error: unknown) => {
        assert.ok(error instanceof ToolError, String(error));
        assert.equal(error.code, code);
        assert.match(error.message, says);
        return true;
    });
}

test("a transition is set by PowerPoint's names, with the time its gallery gives it", async () => {
    const slides: StandInSlide[] = [{ id: "s1" }, { id: "s2", transition: { effect: "circle", duration: 800 } }];
    const { session, commands } = executing(slidesSession(slides), () => {
        slides[0]!.transition = { effect: { prism: { direction: "down" } } as never, duration: 2000 };
        return undefined;
    });
    const patched = () =>
        commands.map(
            (command) =>
                (command as { presentation: { editSlide: { command: { patchSlideTransition: unknown } } } })
                    .presentation.editSlide.command.patchSlideTransition,
        );
    assert.deepEqual(
        await callTool(session, "patch_slide_transition", {
            slides: ["s1", "s2", "s1"],
            effect: "cube",
            option: "From Top",
        }),
        {
            slides: [
                {
                    n: 1,
                    id: "s1",
                    transition: { effect: "cube", option: "fromTop", duration: 2, advanceOnClick: true },
                },
                {
                    n: 2,
                    id: "s2",
                    transition: { effect: "shape", option: "circle", duration: 0.8, advanceOnClick: true },
                },
            ],
            version: VERSION,
        },
    );
    await callTool(session, "patch_slide_transition", { slides: ["s1"], effect: "fade", duration: 1.5 });
    await callTool(session, "patch_slide_transition", { slides: ["s1"], advanceOnClick: false, advanceAfter: 0 });
    await callTool(session, "patch_slide_transition", { slides: ["s1"], effect: "none", advanceAfter: "never" });
    assert.deepEqual(patched(), [
        { ids: ["s1", "s2"], patch: { effect: { set: { prism: { direction: "down" } } }, duration: 1200 } },
        { ids: ["s1"], patch: { effect: { set: { fade: {} } }, duration: 1500 } },
        { ids: ["s1"], patch: { advanceOnClick: false, advanceAfterTime: { after: 0 } } },
        { ids: ["s1"], patch: { effect: "none", advanceAfterTime: "never" } },
    ]);
});

test("the slide show is made to loop and to end, and at a kiosk always loops", async () => {
    const more: StandInPresentation = {};
    const { session, commands } = executing(slidesSession([{ id: "s1" }], more), (command) => {
        const { loop } = (command as { presentation: { patchSlideShow: { patch: SlideShowPatch } } }).presentation
            .patchSlideShow.patch;
        more.show = { showNarration: true, ...(loop ? { loop } : {}) };
        return undefined;
    });
    const patch = (loop: boolean) => callTool(session, "patch_slide_show", { loop });
    // Ending already, it runs nothing, which would be a step to undo.
    assert.deepEqual(await patch(false), { loop: false, version: VERSION });
    assert.deepEqual(await patch(true), { loop: true, version: VERSION });
    assert.deepEqual(await patch(true), { loop: true, version: VERSION });
    assert.deepEqual(await patch(false), { loop: false, version: VERSION });
    assert.deepEqual(commands, [
        { presentation: { patchSlideShow: { patch: { loop: true } } } },
        { presentation: { patchSlideShow: { patch: { loop: false } } } },
    ]);
    more.show = { showType: { kiosk: { restart: null } } };
    assert.deepEqual(await patch(true), { loop: true, version: VERSION });
    await refused(patch(false), "kiosk", /Set Up Slide Show/u);
    assert.equal(commands.length, 2);
});

test("a transition's option there is none of is refused with those there are", async () => {
    const { session, commands } = executing(slidesSession([{ id: "s1" }]));
    const patch = (input: object) => callTool(session, "patch_slide_transition", { slides: ["s1"], ...input });
    await refused(patch({ effect: "flip", option: "fromTop" }), "no_option", /Its options: `right`, `left`\./u);
    await refused(patch({ effect: "curtains", option: "left" }), "no_option", /comes one way/u);
    await refused(patch({ option: "left" }), "no_option", /give the effect with it/u);
    await refused(callTool(session, "patch_slide_transition", { slides: ["s9"], effect: "none" }), "no_slide", /`s9`/u);
    await assert.rejects(patch({}), /Give at least one property to set/u);
    await assert.rejects(patch({ effect: "sparkles" }));
    assert.equal(commands.length, 0);
});

test("read_slides gives a slide's transition and how many animations it plays", async () => {
    const slides: StandInSlide[] = [
        { id: "a" },
        { id: "b", transition: { effect: null, advanceOnClick: true } },
        { id: "c", transition: { effect: null, advanceAfterTime: 2500 }, animations: [animation("x", "t")] },
        { id: "d", transition: { effect: { preset: { preset: "somethingNew" } } as never } },
        { id: "e", transition: { effect: { wheel: { spokes: 3 } }, duration: 1000, advanceOnClick: false } },
    ];
    const read = await callTool(slidesSession(slides), "read_slides", {});
    assert.deepEqual(
        read.slides.map(({ transition, animations }) => ({ transition, animations })),
        [
            { transition: undefined, animations: undefined },
            { transition: undefined, animations: undefined },
            { transition: { effect: "none", advanceOnClick: true, advanceAfter: 2.5 }, animations: 1 },
            { transition: { effect: "other", advanceOnClick: true }, animations: undefined },
            { transition: { effect: "clock", duration: 1, advanceOnClick: false }, animations: undefined },
        ],
    );
});

test("read_animations says where a path takes its shape, and whether off the slide", async () => {
    const unturned = { scaleX: 1, skewY: 0, skewX: 0, scaleY: 1, translateX: 0, translateY: 0 };
    const at = (x0: number, y0: number, x1: number, y1: number) => [{ x0, y0, x1, y1 }, unturned] as [Rect, Affine];
    const along = (id: string, shape: string, [x, y]: [number, number], [x0, y0, x1, y1]: number[]) =>
        animation(id, shape, {
            class: "path",
            preset: { class: "path", key: "line", variant: "down" },
            motion: { end: { x, y }, extent: { x0: x0!, y0: y0!, x1: x1!, y1: y1! } },
        });
    const curve = [0, -0.062, 0.25, 0.062];
    const slides: StandInSlide[] = [
        {
            id: "s1",
            placements: {
                middle: at(300, 200, 500, 300),
                right: at(520, 170, 880, 372),
                top: at(300, 10, 500, 110),
                bleeds: at(-40, -20, 1000, 560),
            },
            animations: [
                along("a", "middle", [0.25, 0], curve),
                along("b", "right", [0.25, 0], curve),
                along("c", "top", [0, 0], [-0.1, -0.1, 0.1, 0]),
                // One that hangs off the slide as it stands isn't taken off it by staying there.
                along("d", "bleeds", [0, 0], [0, 0, 0, 0]),
                along("e", "gone", [-0.25, 0.1], [-0.25, 0, 0, 0.1]),
            ],
        },
    ];
    const { slides: read } = await callTool(slidesSession(slides), "read_animations", {});
    assert.deepEqual(
        read[0]!.animations.map(({ moves }) => moves),
        [
            { x: 240, y: 0 },
            { x: 240, y: 0, offSlide: "end" },
            { x: 0, y: 0, offSlide: "onTheWay" },
            { x: 0, y: 0 },
            { x: -240, y: 54 },
        ],
    );
});

test("read_animations gives the slides that play any, as their pane lists them", async () => {
    const built = { byParagraph: { level: 2, backwards: true, advanceAfter: 250 } };
    const played = [
        animation("a", "t", {
            start: "afterPrevious",
            target: { shape: "t", name: "Points", paragraphs: { first: 0, last: 0 } },
            textBuild: built,
            withShape: false,
            preset: { class: "entrance", key: "fly", variant: "left" },
            delay: 250,
            begin: 1250,
        }),
        animation("b", "p", { duration: 1, repeats: "untilNextClick", preset: { class: "entrance", key: "appear" } }),
        {
            ...animation("c", "p", { trigger: "t", class: "exit", repeats: { times: 3 } }),
            preset: undefined,
            autoReverse: true,
            rewind: true,
        },
    ] as Animation[];
    const slides: StandInSlide[] = [
        { id: "s1" },
        { id: "s2", animations: played },
        { id: "s3", animations: [animation("d", "p", { repeats: { for: 7500 } })], fixed: true },
    ];
    const read = await callTool(slidesSession(slides), "read_animations", {});
    assert.deepEqual(read, {
        slides: [
            {
                n: 2,
                id: "s2",
                animations: [
                    {
                        id: "a",
                        n: 1,
                        click: 0,
                        shape: "t",
                        name: "Points",
                        paragraphs: { from: 1, to: 1 },
                        preset: { class: "entrance", name: "flyIn", option: "fromLeft" },
                        start: "afterPrevious",
                        delay: 0.25,
                        at: 1.25,
                        duration: 0.5,
                        textBuild: "byParagraph",
                        textLevel: 2,
                        textBackwards: true,
                        textAdvanceAfter: 0.25,
                        textWithShape: false,
                    },
                    {
                        id: "b",
                        n: 2,
                        click: 1,
                        shape: "p",
                        name: "Shape p",
                        preset: { class: "entrance", name: "appear" },
                        start: "onClick",
                        repeats: "untilNextClick",
                    },
                    {
                        id: "c",
                        n: 1,
                        click: 1,
                        trigger: "t",
                        shape: "p",
                        name: "Shape p",
                        class: "exit",
                        start: "onClick",
                        duration: 0.5,
                        autoReverse: true,
                        repeats: 3,
                        rewind: true,
                    },
                ],
            },
            {
                n: 3,
                id: "s3",
                fixed: true,
                animations: [
                    {
                        id: "d",
                        n: 1,
                        click: 1,
                        shape: "p",
                        name: "Shape p",
                        preset: { class: "entrance", name: "fade" },
                        start: "onClick",
                        duration: 0.5,
                        repeats: { seconds: 7.5 },
                    },
                ],
            },
        ],
        version: VERSION,
    });
    assert.deepEqual((await callTool(slidesSession(slides), "read_animations", { from: 3 })).slides.length, 1);
});

test("read_animations stops short of a long answer and says where to go on", async () => {
    const many = Array.from({ length: 300 }, (_, index) => animation(`a${index}`, "p"));
    const slides = ["s1", "s2", "s3"].map((id) => ({ id, animations: many }));
    const read = await callTool(slidesSession(slides), "read_animations", {});
    assert.deepEqual([read.slides.length, read.next], [1, 2]);
    assert.equal((await callTool(slidesSession(slides), "read_animations", { from: 3 })).next, undefined);
});

test("list_animation_presets gives PowerPoint's names, by class", async () => {
    const { classes } = await callTool(slidesSession([]), "list_animation_presets", {});
    assert.deepEqual(
        classes.map((of) => of.class),
        ["entrance", "emphasis", "exit", "path"],
    );
    assert.equal(classes.flatMap(({ presets }) => presets).length, ANIMATION_PRESETS.length);
    const exits = await callTool(slidesSession([]), "list_animation_presets", { class: "exit" });
    assert.deepEqual(exits.classes, [
        {
            class: "exit",
            presets: [
                { name: "sinkDown" },
                { name: "flyOut", options: ["toBottom", "toLeft"] },
                { name: "wipe", options: ["fromBottom", "fromLeft"] },
                { name: "collapse", options: ["across", "toLeft"] },
            ],
        },
    ]);
    assert.deepEqual(classes[1]!.presets, [
        { name: "boldFlash", playsOn: "text" },
        { name: "fillColor", playsOn: "fill", color: "accent2" },
        { name: "lineColor", playsOn: "outline", color: "accent2" },
        { name: "changeFont", playsOn: "text", setting: { font: "Times New Roman" } },
        { name: "spin", options: ["fullClockwise", "halfClockwise"], setting: { rotation: 360 } },
    ]);
});

test("an animation is made, timed and built by paragraph in one step", async () => {
    const slide = slideOf([animation("old", "p")]);
    const { session, steps } = show([slide], (command) => {
        if ("createAnimations" in command) {
            slide.animations!.push(animation("new", "t", { textBuild: "whole" }));
            return { animationsInserted: { ids: ["new"] } };
        }
        if ("patchAnimations" in command) return { animationPropertiesUpdated: { ids: ["new"] } };
        const textBuild = { byParagraph: { level: 1 } };
        slide.animations!.splice(1, 1, animation("new", "t", { textBuild }), animation("new2", "t", { textBuild }));
        return { animationPropertiesUpdated: { ids: ["new", "new2"] } };
    });
    const made = await callTool(session, "create_animations", {
        slide: "s1",
        shapes: ["t", "t"],
        preset: { class: "entrance", name: "Fly In", option: "fromLeft" },
        start: "afterPrevious",
        after: "old",
        delay: 0.25,
        duration: 0.75,
        autoReverse: true,
        repeats: 2,
        rewind: false,
        textBuild: "byParagraph",
    });
    assert.deepEqual(
        made.animations.map(({ id, n, click }) => ({ id, n, click })),
        [
            { id: "new", n: 2, click: 2 },
            { id: "new2", n: 3, click: 3 },
        ],
    );
    assert.equal(steps.length, 1);
    assert.deepEqual(steps[0]!.map(edit), [
        {
            slide: "s1",
            command: {
                createAnimations: {
                    shapes: ["t"],
                    preset: { class: "entrance", key: "fly", variant: "left" },
                    start: "afterPrevious",
                    after: "old",
                },
            },
        },
        {
            slide: "s1",
            command: {
                patchAnimations: {
                    ids: ["new"],
                    patch: { delay: 250, duration: 750, autoReverse: true, repeats: { times: 2 }, rewind: false },
                },
            },
        },
        {
            slide: "s1",
            command: {
                setAnimationTextBuild: { ids: ["new"], build: { byParagraph: { level: 1, backwards: false } } },
            },
        },
    ]);
});

test("one made with nothing said of its time is the one command, at a click", async () => {
    const { session, commands } = show([slideOf()], () => ({ animationsInserted: { ids: [] } }));
    await callTool(session, "create_animations", {
        slide: "s1",
        shapes: ["p", "t"],
        preset: { class: "exit", name: "sinkDown" },
    });
    assert.deepEqual(commands.map(edit), [
        {
            slide: "s1",
            command: {
                createAnimations: {
                    shapes: ["p", "t"],
                    preset: { class: "exit", key: "riseUp" },
                    start: "onClick",
                },
            },
        },
    ]);
});

test("each edit is its one command, of each animation once", async () => {
    const slide = slideOf([
        animation("a", "t", { textBuild: "whole" }),
        animation("b", "p"),
        animation("c", "p", { trigger: "t" }),
    ]);
    const { session, commands } = show([slide], (command) => {
        const [name, { ids }] = Object.entries(command)[0]! as [string, { ids?: string[] }];
        return { [name]: { ids: ids ?? ["b"] } };
    });
    const now = async (name: Parameters<typeof callTool>[1], input: object) =>
        ((await callTool(session, name, { slide: "s1", ...input })) as { animations: { id: string }[] }).animations.map(
            ({ id }) => id,
        );
    assert.deepEqual(await now("replace_animations", { shapes: ["p"], preset: { class: "entrance", name: "wipe" } }), [
        "b",
    ]);
    assert.deepEqual(
        await now("set_animation_preset", { animations: ["b"], preset: { class: "emphasis", name: "fillColor" } }),
        ["b"],
    );
    // In the order they play, whatever order they're named in.
    assert.deepEqual(
        await now("patch_animations", {
            animations: ["b", "a", "b"],
            start: "withPrevious",
            repeats: "untilSlideEnds",
        }),
        ["a", "b"],
    );
    assert.deepEqual(await now("patch_animations", { animations: ["b"], repeats: { seconds: 7.5 } }), ["b"]);
    assert.deepEqual(await now("set_animation_trigger", { animations: ["a"], trigger: "p" }), ["a"]);
    assert.deepEqual(await now("set_animation_trigger", { animations: ["c"] }), ["c"]);
    assert.deepEqual(await now("set_animation_text_build", { animations: ["a"], textBuild: "allAtOnce" }), ["a"]);
    const byParagraph = { textBuild: "byParagraph", textLevel: 2, textBackwards: true };
    assert.deepEqual(await now("set_animation_text_build", { animations: ["a"], ...byParagraph }), ["a"]);
    const itself = { textBuild: "byParagraph", textAdvanceAfter: 1.5 };
    assert.deepEqual(await now("set_animation_text_build", { animations: ["a"], ...itself }), ["a"]);
    const alone = { textBuild: "allAtOnce", textWithShape: false };
    assert.deepEqual(await now("set_animation_text_build", { animations: ["a"], ...alone }), ["a"]);
    // Every one the show plays, and none a click on the text does.
    assert.deepEqual(await now("reorder_animations", { animations: ["b"], to: 1 }), ["a", "b"]);
    assert.deepEqual(await callTool(session, "delete_animations", { slide: "s1", animations: ["a", "b"] }), {
        deleted: 2,
        version: VERSION,
    });
    assert.deepEqual(
        commands.map((command) => edit(command).command),
        [
            { replaceAnimations: { shapes: ["p"], preset: { class: "entrance", key: "wipe" }, start: "onClick" } },
            { setAnimationPreset: { ids: ["b"], preset: { class: "emphasis", key: "fillColor" } } },
            { patchAnimations: { ids: ["b", "a"], patch: { start: "withPrevious", repeats: "untilSlideEnds" } } },
            { patchAnimations: { ids: ["b"], patch: { repeats: { for: 7500 } } } },
            { setAnimationTrigger: { ids: ["a"], trigger: "p" } },
            { setAnimationTrigger: { ids: ["c"] } },
            { setAnimationTextBuild: { ids: ["a"], build: "allAtOnce" } },
            { setAnimationTextBuild: { ids: ["a"], build: { byParagraph: { level: 2, backwards: true } } } },
            {
                setAnimationTextBuild: {
                    ids: ["a"],
                    build: { byParagraph: { level: 1, backwards: false, advanceAfter: 1500 } },
                },
            },
            { setAnimationTextBuild: { ids: ["a"], build: "allAtOnce", withShape: false } },
            { reorderAnimations: { ids: ["b"], to: 0 } },
            { deleteAnimations: { ids: ["a", "b"] } },
        ],
    );
});

test("what can't be is refused before anything runs, saying what can", async () => {
    const paragraph = (at: number) => ({ shape: "t", name: "Points", paragraphs: { first: at, last: at } });
    const textBuild = { byParagraph: { level: 1 } };
    const slide = slideOf([
        animation("one", "t", { target: paragraph(0), textBuild }),
        animation("two", "t", { target: paragraph(1), textBuild }),
        animation("own", "t", { target: paragraph(1) }),
        animation("b", "p"),
        animation("c", "p", { trigger: "t" }),
    ]);
    const { session, commands } = show([slide]);
    const call = (name: Parameters<typeof callTool>[1], input: object) =>
        callTool(session, name, { slide: "s1", ...input });
    const make = (name: string, more: object = {}) =>
        call("create_animations", { shapes: ["p"], preset: { class: "entrance", name }, ...more });
    await refused(make("flyBy"), "no_preset", /There are `appear`, `flyIn`, `fade`, `wipe`\./u);
    await refused(make("fade", { shapes: ["gone"] }), "no_shape", /gone/u);
    await refused(make("fade", { after: "gone" }), "no_animation", /`gone`/u);
    await refused(make("fade", { slide: "s9" }), "no_slide", /`s9`/u);
    const preset = (of: string, name: string, option?: string) => ({
        preset: { class: of, name, ...(option !== undefined ? { option } : {}) },
    });
    await refused(
        call("replace_animations", { shapes: ["p"], ...preset("exit", "flyOut", "fromLeft") }),
        "no_preset",
        /Its options: `toBottom`, `toLeft`\./u,
    );
    await refused(
        call("replace_animations", { shapes: ["p"], ...preset("entrance", "fade", "in") }),
        "no_preset",
        /comes one way/u,
    );
    await refused(
        call("replace_animations", { shapes: ["t", "p"], ...preset("emphasis", "boldFlash") }),
        "no_part",
        /plays on a shape's text, and `p` has none\./u,
    );
    await refused(
        call("set_animation_text_build", { animations: ["b"], textBuild: "whole" }),
        "no_text",
        /a shape without text/u,
    );
    await refused(
        call("set_animation_text_build", { animations: ["own"], textBuild: "whole" }),
        "no_text",
        /a paragraph of its own/u,
    );
    await refused(call("set_animation_trigger", { animations: ["b"], trigger: "gone" }), "no_shape", /gone/u);
    await refused(call("reorder_animations", { animations: ["b", "c"], to: 1 }), "other_trigger", /`c`/u);
    await refused(call("patch_animations", { animations: ["b", "x"], delay: 1 }), "no_animation", /`x`/u);
    await refused(make("fade", { color: "accent1" }), "no_color", /^`fade` has no one color.*`fillColor`/u);
    await refused(
        call("patch_animations", { animations: ["own", "b"], color: "#FF0000", delay: 1 }),
        "no_color",
        /^Animations `own`, `b` have no one color/u,
    );
    await refused(
        make("fade", { setting: { rotation: 90 } }),
        "no_setting",
        /^`fade` has no `rotation` to set: it has no `setting`\./u,
    );
    await refused(
        call("create_animations", { shapes: ["p"], ...preset("emphasis", "spin"), setting: { fontSize: 90 } }),
        "no_setting",
        /^`spin` has no `fontSize` to set: its `setting` is `rotation`\./u,
    );
    await refused(
        call("patch_animations", { animations: ["b"], setting: { font: "Georgia" } }),
        "no_setting",
        /^Animation `b` has no `font`/u,
    );
    for (const setting of [{}, { rotation: 90, fontSize: 90 }, { transparency: 101 }, { font: " " }, { fontSize: 0 }]) {
        await assert.rejects(call("patch_animations", { animations: ["b"], setting }), JSON.stringify(setting));
    }
    await assert.rejects(call("patch_animations", { animations: ["b"], color: "red" }), /`#RRGGBB` or a theme's/u);
    await assert.rejects(call("patch_animations", { animations: ["b"] }), /Give at least one property to set/u);
    assert.equal(commands.length, 0);
});

test("one that brings a color is made and changed with another, and read as the tools take it", async () => {
    const brings = (id: string, color: PaintColor) =>
        animation(id, "p", { class: "emphasis", preset: { class: "emphasis", key: "fillColor" }, color });
    const [red, accent5]: PaintColor[] = [
        { base: { sRgb: { r: 255, g: 0, b: 16 } }, transforms: [] },
        { base: { scheme: "accent5" }, transforms: [] },
    ];
    const slide = slideOf([brings("a", accent5!), brings("b", { ...accent5!, transforms: [{ tint: 0.4 }] })]);
    const { session, commands } = show([slide], (command) => {
        if ("createAnimations" in command) {
            slide.animations!.push(brings("new", red!));
            return { animationsInserted: { ids: ["new"] } };
        }
        return { animationPropertiesUpdated: { ids: ["a", "b"] } };
    });
    const made = await callTool(session, "create_animations", {
        slide: "s1",
        shapes: ["p"],
        preset: { class: "emphasis", name: "fillColor" },
        color: "#ff0010",
    });
    assert.deepEqual(
        made.animations.map(({ color }) => color),
        ["#FF0010"],
    );
    // A theme's color by its name, but one tinted as it shows.
    const patched = await callTool(session, "patch_animations", {
        slide: "s1",
        animations: ["a", "b"],
        color: "accent5",
    });
    assert.deepEqual(
        patched.animations.map(({ color }) => color),
        ["accent5", "#ABCDEF"],
    );
    assert.deepEqual(
        commands.slice(1).map((command) => edit(command).command),
        [
            { patchAnimations: { ids: ["new"], patch: { color: red } } },
            { patchAnimations: { ids: ["a", "b"], patch: { color: accent5 } } },
        ],
    );
});

test("an effect is made and changed with a setting, and read as the tools take it", async () => {
    const settings: [setting: object, parameter: AnimationParameter][] = [
        [{ font: "Georgia" }, { font: "Georgia" }],
        [{ fontSize: 115 }, { fontSize: 1.15 }],
        [{ fontStyle: ["italic", "underline"] }, { fontStyle: { bold: false, italic: true, underline: true } }],
        [{ fontStyle: [] }, { fontStyle: { bold: false, italic: false, underline: false } }],
        [{ scale: { width: 133, height: 100 } }, { scale: { width: 1.33, height: 1 } }],
        [{ rotation: -45.5 }, { rotation: -45.5 }],
        [{ transparency: 7 }, { transparency: 0.07 }],
    ];
    for (const [setting, parameter] of settings) {
        const slide = slideOf([animation("a", "p", { class: "emphasis", parameter })]);
        const { session, commands } = show([slide], () => ({ animationPropertiesUpdated: { ids: ["a"] } }));
        const { animations } = await callTool(session, "patch_animations", { slide: "s1", animations: ["a"], setting });
        assert.deepEqual(animations[0]!.setting, setting);
        assert.deepEqual(edit(commands[0]!).command, { patchAnimations: { ids: ["a"], patch: { parameter } } });
    }
    const slide = slideOf([]);
    const { session, commands, steps } = show([slide], (command) => {
        if (!("createAnimations" in command)) return { animationPropertiesUpdated: { ids: ["new"] } };
        // One a file holds can be past what the tools take.
        slide.animations!.push(animation("new", "p", { class: "emphasis", parameter: { rotation: 7200 } }));
        return { animationsInserted: { ids: ["new"] } };
    });
    const made = await callTool(session, "create_animations", {
        slide: "s1",
        shapes: ["p"],
        preset: { class: "emphasis", name: "spin" },
        setting: { rotation: 45 },
    });
    assert.deepEqual(made.animations[0]!.setting, { rotation: 7200 });
    assert.deepEqual(edit(commands[1]!).command, {
        patchAnimations: { ids: ["new"], patch: { parameter: { rotation: 45 } } },
    });
    assert.equal(steps.length, 1);
});

test("an animation speeds up and slows down over parts of its duration", async () => {
    const slide = slideOf([animation("a", "p", { easing: { start: 0.5, end: 0.333_33 } }), animation("b", "p")]);
    const { session, commands } = show([slide], () => ({ animationPropertiesUpdated: { ids: ["a", "b"] } }));
    const patch = (easing: object) =>
        callTool(session, "patch_animations", { slide: "s1", animations: ["a", "b"], easing });
    const { animations } = await patch({ start: 25, end: 75 });
    assert.deepEqual(
        animations.map(({ easing }) => easing),
        [{ start: 50, end: 33.33 }, undefined],
    );
    await patch({ end: 100 });
    await patch({});
    assert.deepEqual(
        commands.map((command) => edit(command).command),
        [
            { start: 0.25, end: 0.75 },
            { start: 0, end: 1 },
            { start: 0, end: 0 },
        ].map((easing) => ({ patchAnimations: { ids: ["a", "b"], patch: { easing, bounce: 0 } } })),
    );
    for (const easing of [{ start: 60, end: 50 }, { start: -1 }, { end: 101 }, { middle: 5 }])
        await assert.rejects(patch(easing), JSON.stringify(easing));
    assert.equal(commands.length, 3);
});

test("an animation that moves its shape bounces over a part of its duration", async () => {
    const slide = slideOf([
        animation("a", "p", { bounce: 0.4, easing: { start: 0.25, end: 0 } }),
        animation("b", "p", { bounce: 0.333_33 }),
        animation("c", "p", { bounce: 0 }),
        animation("d", "p"),
    ]);
    const { session, commands } = show([slide], (command) =>
        "patchAnimations" in command
            ? { animationPropertiesUpdated: { ids: ["a"] } }
            : { animationsCreated: { ids: ["a"] } },
    );
    const call = (name: "patch_animations" | "create_animations", given: object) =>
        callTool(session, name, { slide: "s1", ...given } as never);
    const read = await callTool(session, "read_animations", { from: 1, to: 1 });
    assert.deepEqual(
        read.slides[0]!.animations.map(({ easing }) => easing),
        [{ start: 25, bounce: 40 }, { bounce: 33.33 }, undefined, undefined],
    );
    await call("patch_animations", { animations: ["a", "c"], easing: { start: 10, bounce: 50 } });
    assert.deepEqual(edit(commands[0]!).command, {
        patchAnimations: { ids: ["a", "c"], patch: { easing: { start: 0.1, end: 0 }, bounce: 0.5 } },
    });
    // Only what moves its shape, and in place of slowing down.
    const easing = { bounce: 50 };
    const made = (of: string, name: string) =>
        call("create_animations", { shapes: ["p"], preset: { class: of, name }, easing });
    await refused(
        call("patch_animations", { animations: ["a", "d"], easing }),
        "no_bounce",
        /^Animation `d` doesn't bounce/u,
    );
    await refused(made("entrance", "fade"), "no_bounce", /^`fade` doesn't bounce/u);
    for (const wrong of [
        { end: 10, bounce: 10 },
        { start: 60, bounce: 50 },
    ])
        await assert.rejects(call("patch_animations", { animations: ["a"], easing: wrong }), JSON.stringify(wrong));
    assert.equal(commands.length, 1);
    await made("entrance", "flyIn");
    assert.equal(commands.length, 3);
});

/** A `textUnit`, as the tools take one. */
interface TextUnitGiven {
    by: "together" | "word" | "letter";
    percent?: number;
    seconds?: number;
    backwards?: boolean;
}

test("a text is played by word or by letter, and read so with how long that takes", async () => {
    const units: [given: TextUnitGiven, unit: AnimationTextUnit][] = [
        [{ by: "letter" }, { letter: {} }],
        [{ by: "letter", percent: 7 }, { letter: { delay: { part: 0.07 } } }],
        [{ by: "word", seconds: 0.3 }, { word: { delay: { time: 300 } } }],
        [{ by: "letter", percent: 7, backwards: true }, { letter: { delay: { part: 0.07 }, backwards: true } }],
        [{ by: "word", backwards: false }, { word: { backwards: false } }],
        [{ by: "together" }, "together"],
    ];
    for (const [given, textUnit] of units) {
        const slide = slideOf([animation("a", "t", { textUnit, totalDuration: 4000 })]);
        const { session, commands } = show([slide], () => ({ animationPropertiesUpdated: { ids: ["a"] } }));
        const [first] = (
            await callTool(session, "patch_animations", { slide: "s1", animations: ["a"], textUnit: given })
        ).animations;
        assert.deepEqual(edit(commands[0]!).command, { patchAnimations: { ids: ["a"], patch: { textUnit } } });
        // From the first goes unsaid.
        const { backwards, ...rest } = given;
        const said = textUnit === "together" ? undefined : backwards ? given : rest;
        assert.deepEqual([first!.textUnit, first!.lasts], [said, 4]);
    }
    const slide = slideOf([
        animation("a", "t", { textUnit: "together", totalDuration: 500 }),
        animation("b", "p", { totalDuration: 500 }),
        animation("c", "t", { textUnit: "together", duration: 1, totalDuration: 3 }),
    ]);
    const { session, commands } = show([slide]);
    const call = (name: Parameters<typeof callTool>[1], input: object) =>
        callTool(session, name, { slide: "s1", ...input });
    const [read] = (await callTool(session, "read_animations", {})).slides;
    // As long as its duration says, or no time to speak of.
    assert.deepEqual(
        read!.animations.map(({ lasts }) => lasts),
        [undefined, undefined, undefined],
    );
    const textUnit = { by: "letter" };
    await refused(
        call("patch_animations", { animations: ["a", "b"], textUnit }),
        "no_text",
        /^Animation `b` plays on/u,
    );
    const made = (shapes: string[], of: string, name: string) =>
        call("create_animations", { shapes, preset: { class: of, name }, textUnit });
    await refused(made(["t", "p"], "entrance", "fade"), "no_text", /^On `p` it plays on no text/u);
    await refused(made(["p"], "emphasis", "fillColor"), "no_text", /^`fillColor` plays on no text/u);
    for (const wrong of [{}, { by: "line" }, { by: "word", percent: 101 }, { by: "word", percent: 5, seconds: 1 }]) {
        const patch = call("patch_animations", { animations: ["a"], textUnit: wrong });
        await assert.rejects(patch, JSON.stringify(wrong));
    }
    assert.equal(commands.length, 0);
});

test("a shape dims or goes after its animation, and is read so", async () => {
    const accent: PaintColor = { base: { scheme: "accent3" }, transforms: [] };
    const rgb: PaintColor = { base: { sRgb: { r: 128, g: 128, b: 128 } }, transforms: [] };
    const effects: [given: "stay" | "hide" | "hideOnNextClick" | { dim: string }, held: AnimationAfterEffect][] = [
        ["stay", "stay"],
        ["hide", "hide"],
        ["hideOnNextClick", "hideOnNextClick"],
        [{ dim: "accent3" }, { dim: accent }],
        [{ dim: "#808080" }, { dim: rgb }],
    ];
    for (const [given, afterEffect] of effects) {
        const slide = slideOf([animation("a", "p", { afterEffect })]);
        const { session, commands } = show([slide], () => ({ animationPropertiesUpdated: { ids: ["a"] } }));
        const [first] = (
            await callTool(session, "patch_animations", { slide: "s1", animations: ["a"], afterEffect: given })
        ).animations;
        assert.deepEqual(edit(commands[0]!).command, { patchAnimations: { ids: ["a"], patch: { afterEffect } } });
        // One that stays goes unsaid.
        assert.deepEqual(first!.afterEffect, given === "stay" ? undefined : given);
    }
    const { session, commands } = show([slideOf([animation("a", "p")])]);
    for (const wrong of ["dim", {}, { dim: "grey" }, { dim: "accent3", hide: true }]) {
        const input = { slide: "s1", animations: ["a"], afterEffect: wrong } as never;
        await assert.rejects(callTool(session, "patch_animations", input), JSON.stringify(wrong));
    }
    assert.equal(commands.length, 0);
});

test("a preset that recolors a shape is refused some of its text's paragraphs, and takes them all", async () => {
    const textBuild = { byParagraph: { level: 1 } };
    const on = (at: number) => ({ shape: "p", name: "Oval", paragraphs: { first: at, last: at } });
    const slide = slideOf([
        animation("one", "p", { target: on(0), textBuild }),
        animation("two", "p", { target: on(1), textBuild }),
    ]);
    const { session, commands } = show([slide], () => ({ animationPropertiesUpdated: { ids: ["one"] } }));
    const recolor = (animations: string[]) =>
        callTool(session, "set_animation_preset", {
            slide: "s1",
            animations,
            preset: { class: "emphasis", name: "fillColor" },
        });
    await refused(recolor(["one"]), "no_part", /`one`/u);
    assert.equal(commands.length, 0);
    assert.equal((await recolor(["one", "two"])).animations.length, 1);
});

test("a slide whose animations are fixed gives them up all together, and takes no other edit", async () => {
    const slide = { ...slideOf([animation("a", "t"), animation("b", "p")]), fixed: true };
    const { session, commands } = show([slide], () => ({ animationsDeleted: { ids: ["a", "b"] } }));
    const call = (name: Parameters<typeof callTool>[1], input: object) =>
        callTool(session, name, { slide: "s1", ...input });
    const preset = { class: "entrance", name: "fade" };
    await refused(call("create_animations", { shapes: ["p"], preset }), "not_editable", /^Slide 1's animations/u);
    await refused(call("patch_animations", { animations: ["a"], delay: 1 }), "not_editable", /delete_animations/u);
    await refused(call("delete_animations", { animations: ["a"] }), "not_editable", /all of them together/u);
    assert.equal(commands.length, 0);
    assert.deepEqual(await call("delete_animations", { animations: ["a", "b"] }), { deleted: 2, version: VERSION });
});

/** An animation along `points`, of a slide 960 by 540 points, as the engine lists it. */
const alongPath = (id: string, points: [number, number][], said: Partial<Animation> = {}): Animation => {
    const [end] = points.slice(-1) as [[number, number]];
    const offset = ([x, y]: [number, number]) => ({ x: x / 960, y: y / 540 });
    return animation(id, "p", {
        class: "path",
        preset: { class: "path", key: "custom" },
        duration: 2000,
        motion: {
            end: offset(end),
            extent: { x0: 0, y0: 0, x1: 0, y1: 0 },
            path: { segments: [{ moveTo: { x: 0, y: 0 } }, ...points.map((point) => ({ lineTo: offset(point) }))] },
        },
        ...said,
    });
};

test("a path of one's own is made in one step, and read as it was given", async () => {
    const slide = slideOf();
    const { session, steps } = show([slide], (command) => {
        if ("patchAnimations" in command) return { animationPropertiesUpdated: { ids: ["new"] } };
        slide.animations = [
            alongPath("new", [
                [96, 0],
                [96, 54],
            ]),
        ];
        return "createAnimations" in command
            ? { animationsInserted: { ids: ["new"] } }
            : { animationsReplaced: { ids: ["new"] } };
    });
    const path = {
        points: [
            { x: 96, y: 0 },
            { x: 96, y: 54 },
        ],
    };
    const preset = { class: "path" as const, name: "custom" };
    for (const name of ["create_animations", "replace_animations"] as const) {
        const { animations } = await callTool(session, name, { slide: "s1", shapes: ["p"], preset, path });
        assert.deepEqual([animations[0]!.preset, animations[0]!.path], [preset, path]);
    }
    const patch = {
        path: {
            segments: [{ moveTo: { x: 0, y: 0 } }, { lineTo: { x: 0.1, y: 0 } }, { lineTo: { x: 0.1, y: 0.1 } }],
        },
    };
    const custom = { shapes: ["p"], preset: { class: "path", key: "custom" }, start: "onClick" };
    assert.deepEqual(
        steps.map((step) => step.map((command) => edit(command).command)),
        [
            [{ createAnimations: custom }, { patchAnimations: { ids: ["new"], patch } }],
            [{ replaceAnimations: custom }, { patchAnimations: { ids: ["new"], patch } }],
        ],
    );
});

test("those that move their shape are given another path, and keep the time they take", async () => {
    const line: Partial<Animation> = { preset: { class: "path", key: "line", variant: "down" }, duration: 3000 };
    const slide = slideOf([alongPath("a", [[10, 0]], line), alongPath("b", [[10, 0]]), animation("c", "p")]);
    const { session, steps } = show([slide], (command) => {
        const [[name, { ids }]] = Object.entries(command) as [[string, { ids: string[] }]];
        return { [name]: { ids } };
    });
    const patch = (animations: string[], more: object = {}) =>
        callTool(session, "patch_animations", {
            slide: "s1",
            animations,
            path: { points: [{ x: 0, y: 270 }], backwards: true },
            ...more,
        });
    await patch(["a", "b"], { delay: 1 });
    await patch(["b"]);
    await patch(["b"], { path: { points: [{ x: 96, y: 0 }], from: { x: 48, y: 0 } } });
    const path = { segments: [{ moveTo: { x: 0, y: 0.5 } }, { lineTo: { x: 0, y: 0 } }] };
    const on = { segments: [{ moveTo: { x: 0.05, y: 0 } }, { lineTo: { x: 0.1, y: 0 } }] };
    assert.deepEqual(
        steps.map((step) => step.map((command) => edit(command).command)),
        [
            [
                { setAnimationPreset: { ids: ["a"], preset: { class: "path", key: "custom" } } },
                { patchAnimations: { ids: ["a"], patch: { duration: 3000 } } },
                { patchAnimations: { ids: ["a", "b"], patch: { path } } },
                { patchAnimations: { ids: ["a", "b"], patch: { delay: 1000 } } },
            ],
            [{ patchAnimations: { ids: ["b"], patch: { path } } }],
            [{ patchAnimations: { ids: ["b"], patch: { path: on } } }],
        ],
    );
    await refused(patch(["a", "c"]), "no_path", /^Animation `c` moves its shape nowhere.*replace_animations/u);
    assert.equal(steps.length, 3);
});

test("a path goes with the preset that takes one, and somewhere", async () => {
    const { session, commands } = show([slideOf([alongPath("a", [[10, 0]])])]);
    const path = { points: [{ x: 100, y: 0 }] };
    const call = (name: Parameters<typeof callTool>[1], preset: string, more: object) =>
        callTool(session, name, { slide: "s1", preset: { class: "path", name: preset }, ...more });
    for (const name of ["create_animations", "replace_animations"] as const) {
        await refused(call(name, "custom", { shapes: ["p"] }), "no_path", /give it in `path`/u);
        await refused(call(name, "lines", { shapes: ["p"], path }), "no_path", /^`lines` goes no way.*`custom`/u);
        for (const nowhere of [
            { points: [{ x: 0, y: 0.5 }] },
            { points: [{ x: 90, y: 40 }], from: { x: 90, y: 40 } },
        ]) {
            await refused(call(name, "custom", { shapes: ["p"], path: nowhere }), "no_path", /goes nowhere/u);
        }
    }
    await refused(call("set_animation_preset", "custom", { animations: ["a"] }), "no_path", /patch_animations/u);
    assert.equal(commands.length, 0);
});

test("a path is read only of one that has its own, and that could be given", async () => {
    const preset = { class: "path" as const, key: "line" };
    const [far, pieces] = [alongPath("far", [[10, 0]]), alongPath("pieces", [[10, 0]])];
    const on: Path = { segments: [{ moveTo: { x: 0.5, y: 0 } }, { lineTo: { x: 0.6, y: 0 } }] };
    far.motion!.path = on;
    pieces.motion!.path = { segments: [...pieces.motion!.path!.segments, ...on.segments] };
    const list = [alongPath("own", [[10.04, 0]]), alongPath("line", [[10, 0]], { preset }), far, pieces];
    const { slides } = await callTool(slidesSession([slideOf(list)]), "read_animations", {});
    assert.deepEqual(
        slides[0]!.animations.map(({ path }) => path),
        [{ points: [{ x: 10, y: 0 }] }, undefined, { points: [{ x: 576, y: 0 }], from: { x: 480, y: 0 } }, undefined],
    );
});
