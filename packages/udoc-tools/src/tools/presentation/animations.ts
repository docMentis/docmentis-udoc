import type {
    Animation,
    AnimationAfterEffect,
    AnimationCommand,
    AnimationEasing,
    AnimationId,
    AnimationMotion,
    AnimationPatch,
    AnimationPreset,
    AnimationPresetInfo,
    AnimationRepeats,
    AnimationTextBuild,
    AnimationTextUnit,
    PaintColor,
    Rect,
    SlideAnimations,
    UDocOutcome,
    WasmSession,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { animationName, animationOptionName, clickNumbers } from "../../animations.ts";
import { lifted, round } from "../../box.ts";
import { ToolError } from "../../error.ts";
import { COLORS, color, colorName, paint } from "../../paint.ts";
import { type PathGiven, isCustom, pathInput, pathRead } from "./paths.ts";
import { laidOut } from "./place.ts";
import { type SettingGiven, parameterOf, percent, settingInput, settingOutput, settingRead } from "./settings.ts";
import { shapeOn, slideSizeOf } from "./shapes.ts";
import { numbered, slideNamed } from "./slides.ts";
import { DURATION, folded, milliseconds, seconds } from "./timing.ts";

/** The classes of the presets a tool animates shapes with. */
export const CLASSES = ["entrance", "emphasis", "exit", "path"] as const;

/** A preset as the tools take one. */
export const presetInput = z
    .strictObject({
        class: z
            .enum(CLASSES)
            .describe("`entrance` brings the shape in, `exit` takes it out, `emphasis` stresses it, `path` moves it."),
        name: z
            .string()
            .describe(
                "Its name in its class, PowerPoint's: `appear`, `fade`, `flyIn`, `floatIn`, `wipe`, `zoom`; " +
                    "`disappear`, `flyOut`; `pulse`, `spin`, `growShrink`; `lines`. list_animation_presets gives " +
                    "them all.",
            ),
        option: z
            .string()
            .optional()
            .describe("Which of its options, such as `fromLeft`. Absent for the first list_animation_presets gives."),
    })
    .describe("What they play.");

/** What starts an animation. */
export const START = z.enum(["onClick", "withPrevious", "afterPrevious"]);

/** What `start` says, in a tool that takes it. */
export const STARTS =
    "What starts it: `onClick`, the show's next click, anywhere; `withPrevious`, together with the animation " +
    "before it; `afterPrevious`, once that one and all that play together with it have ended.";

/** What a `delay` is counted from. */
const DELAYS =
    "Animations that play together count theirs from the same moment: one `withPrevious` doesn't also wait what the " +
    "one before it waits.";

/** How often an animation plays. */
const repeats = z.union([
    z.number().min(1).max(1000),
    z.strictObject({ seconds: z.number().min(0.01).max(3600) }),
    z.enum(["untilNextClick", "untilSlideEnds"]),
]);

/** How an animation speeds up, and slows down or bounces, each in percent of its duration. */
const easing = z.strictObject({
    start: z.number().min(0).max(100).optional().describe("How much of it speeds up, from its start. Absent for 0."),
    end: z.number().min(0).max(100).optional().describe("How much of it slows down, to its end. Absent for 0."),
    bounce: z
        .number()
        .min(0)
        .max(100)
        .optional()
        .describe("How much of it bounces, at its end: past where it stops, and back until it stands. Absent for 0."),
});

/** What an animation plays its text by. */
const UNITS = ["together", "word", "letter"] as const;

/** What an animation plays its text by, as the tools give it: a file's delays can be longer than they take. */
const textUnitOf = (part: z.ZodNumber, time: z.ZodNumber) =>
    z.strictObject({
        by: z.enum(UNITS).describe("`together`, all of it at once, or a `word` or a `letter` after another."),
        percent: part
            .optional()
            .describe(
                "How long after one the next starts, in percent of the time each takes: 100 for one at a time. As it " +
                    "was unless given, or else 10.",
            ),
        seconds: time.optional().describe("The same in seconds, for one that's there at once, such as `appear`."),
        backwards: z
            .boolean()
            .optional()
            .describe("Whether the text's last word or letter comes first. As it was unless given."),
    });

/** What can become of a shape once its animation has played, beside its turning a color. */
const AFTER_EFFECTS = ["stay", "hide", "hideOnNextClick"] as const;

/** What becomes of a shape once its animation has played, `dim` the color it can turn. */
const afterEffectOf = (dim: z.ZodString) => z.union([z.enum(AFTER_EFFECTS), z.strictObject({ dim })]);

/** What a tool sets of how animations play, each left as it is where it's absent. */
export const properties = {
    delay: z.number().min(0).max(59).optional().describe(`How long it then waits, in seconds. ${DELAYS}`),
    duration: DURATION.optional().describe(
        "How long it takes to play once, one way, in seconds. One that's there at once, such as `appear`, stays so.",
    ),
    easing: easing
        .refine(({ start = 0, end = 0, bounce = 0 }) => start + end + bounce <= 100, {
            message: "`start`, `end` and `bounce` are parts of one duration: 100 together at most.",
        })
        .refine(({ end = 0, bounce = 0 }) => end === 0 || bounce === 0, {
            message: "One that bounces doesn't slow down first: give `end` or `bounce`, not both.",
        })
        .optional()
        .describe(
            "How it speeds up, and slows down or bounces, in percent of its duration, 100 together at most: `{}` for " +
                "one even pace. `bounce` is for one that moves, turns or sizes its shape. A `path` has 50 and 50 " +
                "unless told.",
        ),
    autoReverse: z
        .boolean()
        .optional()
        .describe("Whether it plays back again each time, over as long again, such as one that grows and shrinks."),
    repeats: repeats
        .optional()
        .describe(
            "How many times it plays, the `seconds` it plays again and again for, or `untilNextClick` or " +
                "`untilSlideEnds`.",
        ),
    rewind: z
        .boolean()
        .optional()
        .describe(
            "Whether its shape goes back, once it ends, to how it was before it: one it brings in is gone again.",
        ),
    textUnit: textUnitOf(z.number().min(0).max(100), z.number().min(0).max(59))
        .refine(({ percent: part, seconds: time }) => part === undefined || time === undefined, {
            message: "Give `percent` or `seconds`, not both.",
        })
        .optional()
        .describe(
            "Whether its shape's text plays it word by word or letter by letter, as typing does. A long text takes " +
                "long: its answer's `lasts` says.",
        ),
    afterEffect: afterEffectOf(color)
        .optional()
        .describe(
            "What becomes of its shape after it: `{ dim }` turns it that color, as `color` takes one, on the next " +
                "click, so that what comes in then stands out. That is for text: a filled shape, a picture or a table " +
                "turns a plain block of it, and a group doesn't change. `hide` hides it as the animation ends, " +
                "`hideOnNextClick` on the next click; `stay` leaves it. With no click after it on the slide, " +
                "`dim` and `hideOnNextClick` do nothing.",
        ),
    color: color
        .optional()
        .describe(
            `The color it turns its shape, for one that brings a color, such as the emphasis \`fillColor\`: ${COLORS}`,
        ),
    setting: settingInput
        .optional()
        .describe("How much its effect does, for an emphasis that lets it be set: the one of these that is its own."),
};

/** How a shape's text plays an animation. */
export const TEXT_BUILDS = ["whole", "allAtOnce", "byParagraph"] as const;

/** What `textBuild` says, in a tool that takes it. */
export const BUILDS =
    "How a shape's text plays it: `whole`, with its shape as one; `allAtOnce`, each paragraph an animation of its " +
    "own, all together; `byParagraph`, a paragraph a click, as bullets come in one by one.";

/** What `textLevel` says, in a tool that takes it. */
export const LEVELS =
    "With `byParagraph`, how many list levels of paragraphs each wait for a click, 1 unless given: a deeper one " +
    "comes with the paragraph before it.";

/** What `textBackwards` says, in a tool that takes it. */
export const BACKWARDS =
    "With `byParagraph`, whether the last paragraph comes first, as for a countdown: a click brings each and those " +
    "under it, from the last of them. Not unless given.";

/** What `textWithShape` says, in a tool that takes it. */
export const WITH_SHAPE =
    "With `allAtOnce` or `byParagraph`, whether the shape's own fill and outline play too, ahead of its paragraphs. " +
    "False leaves the shape out of it, on the slide already as its points come in. Unless given, they play where it " +
    "has any, or as they did.";

/** What `textAdvanceAfter` takes, in a tool that takes it. */
export const textAdvanceAfter = z
    .number()
    .min(0)
    .max(59)
    .optional()
    .describe(
        "With `byParagraph`, how many seconds after one paragraph and those under it the next comes in by itself, for " +
            "a text that takes no click but its first. On a click each unless given.",
    );

/** The slide whose animations a tool edits. */
export const slideId = z.string().describe("The slide's id, as get_structure gives it.");

/** The animations a tool edits. */
export const animationIds = z
    .array(z.string())
    .min(1)
    .describe("The ids of the animations, as read_animations gives them.");

/** What an animation plays its text by, as read. */
const textUnitRead = textUnitOf(z.number(), z.number());

/** What becomes of a shape once its animation has played, as read. */
const afterEffectRead = afterEffectOf(z.string());

/** An animation as read. */
export interface AnimationRead {
    id: string;
    n: number;
    click: number;
    trigger?: string;
    shape?: string;
    name?: string;
    paragraphs?: { from: number; to: number };
    preset?: { class: string; name: string; option?: string };
    class?: string;
    start: z.output<typeof START>;
    delay?: number;
    at?: number;
    duration?: number;
    easing?: z.output<typeof easing>;
    autoReverse?: boolean;
    repeats?: z.output<typeof repeats>;
    rewind?: boolean;
    textUnit?: z.output<typeof textUnitRead>;
    lasts?: number;
    afterEffect?: z.output<typeof afterEffectRead>;
    color?: string;
    setting?: SettingGiven;
    moves?: { x: number; y: number; offSlide?: "end" | "onTheWay" };
    path?: PathGiven;
    textBuild?: (typeof TEXT_BUILDS)[number];
    textLevel?: number;
    textBackwards?: boolean;
    textAdvanceAfter?: number;
    textWithShape?: boolean;
}

/** An animation, as read. */
export const animationRead = z.object({
    id: z.string().describe("Its id, for the tools that edit it."),
    n: z
        .int()
        .min(1)
        .describe("Its place among those the show plays, or among those a click on one `trigger` plays, from 1."),
    click: z
        .int()
        .min(0)
        .describe(
            "The click it plays at, counting those that play the slide's animations: 0 for one that plays as the " +
                "slide arrives. With a `trigger`, the click on that shape.",
        ),
    trigger: z
        .string()
        .optional()
        .describe("The id of the shape a click on which plays it. Absent for one the show plays as it moves on."),
    shape: z.string().optional().describe("The id of the shape it plays on. Absent where that's no shape."),
    name: z.string().optional().describe("That shape's name."),
    paragraphs: z
        .object({ from: z.int().min(1), to: z.int().min(1) })
        .optional()
        .describe("The paragraphs of the shape's text it plays on, counting from 1. Absent for the whole shape."),
    preset: z
        .object({ class: z.string(), name: z.string(), option: z.string().optional() })
        .optional()
        .describe(
            "What it plays, as the editing tools take it. Absent for a custom one, which PowerPoint has no name for.",
        ),
    class: z
        .string()
        .optional()
        .describe("For one without a `preset`: whether it brings its shape in, takes it out, stresses it or moves it."),
    start: START.describe(STARTS),
    delay: z.number().optional().describe("How long it then waits, in seconds. Absent for no wait."),
    at: z
        .number()
        .optional()
        .describe(
            "When it starts, in seconds from its click, or from the slide's arrival at click 0: all it waits for is " +
                "in it, its `delay` too. Absent on a slide whose animations are `fixed`.",
        ),
    duration: z
        .number()
        .optional()
        .describe(
            "How long it takes to play once, one way, in seconds. Absent for one that's there at once, or never ends.",
        ),
    easing: easing
        .optional()
        .describe("How it speeds up, and slows down or bounces, in percent of its duration. Absent for one even pace."),
    autoReverse: z.boolean().optional().describe("Whether it plays back again each time. Absent for one way."),
    repeats: repeats.optional().describe("How often it plays. Absent for once."),
    rewind: z
        .boolean()
        .optional()
        .describe("Whether its shape goes back, once it ends, to how it was before it. Absent where it stays."),
    textUnit: textUnitRead
        .optional()
        .describe("What its shape's text plays it by. Absent for all at once, and for a shape without text."),
    lasts: z
        .number()
        .optional()
        .describe(
            "How long it plays in all, in seconds, where that isn't its `duration`: back again, each repeat, each word " +
                "or letter. Absent too for one that plays until something else ends it.",
        ),
    afterEffect: afterEffectRead
        .optional()
        .describe("What becomes of its shape after it, as patch_animations takes it. Absent where it stays."),
    color: z
        .string()
        .optional()
        .describe("The color it brings, as patch_animations takes one. Absent for one that brings none, or several."),
    setting: settingOutput
        .optional()
        .describe("What its effect is set to, as patch_animations takes it. Absent for one with nothing to set."),
    moves: z
        .object({
            x: z.number().describe("How far to the right, in points; less than 0 for the left."),
            y: z.number().describe("How far down, in points; less than 0 for up."),
            offSlide: z
                .enum(["end", "onTheWay"])
                .optional()
                .describe(
                    "Where the path takes some of the shape off the slide: `end`, it ends there; `onTheWay`, it " +
                        "comes back.",
                ),
        })
        .optional()
        .describe(
            "For one that moves its shape along a path, where that ends, from where the shape stands on the slide: " +
                "0 and 0 for one that comes back to it.",
        ),
    path: pathInput
        .optional()
        .describe("The path of a `custom` one, as the editing tools take it. Absent for one in pieces."),
    textBuild: z
        .enum(TEXT_BUILDS)
        .optional()
        .describe(`${BUILDS} Absent for a shape without text, and for a paragraph that plays on its own.`),
    textLevel: z.int().min(1).optional().describe("With `byParagraph`, how many list levels each wait for a click."),
    textBackwards: z.boolean().optional().describe("Whether its last paragraph comes first."),
    textAdvanceAfter: z
        .number()
        .optional()
        .describe("How many seconds after one paragraph the next comes in by itself. Absent where each takes a click."),
    textWithShape: z
        .boolean()
        .optional()
        .describe(
            "Whether the shape's own fill and outline play ahead of its paragraphs. Absent for one that has neither, " +
                "and for a text played `whole`.",
        ),
});

/** What an edit answers with: the animations it made or changed. */
export const animationsNow = z.object({
    animations: z.array(animationRead).describe("Those it made or changed, as read_animations gives them now."),
});

/** The least an animation takes that isn't there at once, in milliseconds. */
const INSTANT = 10;

/** Each of `list`, slide `slide`'s animations, as read. */
export function animationsRead(session: WasmSession, slide: string, list: readonly Animation[]): AnimationRead[] {
    const clicks = clickNumbers(list);
    const counts = new Map<string | undefined, number>();
    const nameOf = (given: PaintColor) =>
        colorName(given, (color) => session.presentation.model.slide(slide).resolveColor(color));
    return list.map((animation) => {
        const {
            id,
            trigger,
            target,
            preset,
            start,
            delay,
            begin,
            duration,
            easing: eased,
            bounce,
            autoReverse,
            repeats: plays,
            rewind,
            totalDuration,
            afterEffect,
            color: brings,
            parameter,
            motion,
            textBuild,
            textUnit,
            withShape,
        } = animation;
        const named = brings && nameOf(brings);
        const n = (counts.get(trigger) ?? 0) + 1;
        counts.set(trigger, n);
        const { paragraphs } = target ?? {};
        return {
            id,
            n,
            click: clicks.get(id)!,
            ...(trigger !== undefined ? { trigger } : {}),
            ...(target ? { shape: target.shape, name: target.name } : {}),
            ...(paragraphs ? { paragraphs: { from: paragraphs.first + 1, to: paragraphs.last + 1 } } : {}),
            ...(preset
                ? { preset: presetRead(preset) }
                : animation.class !== undefined
                  ? { class: animation.class }
                  : {}),
            start,
            ...(delay > 0 ? { delay: seconds(delay) } : {}),
            ...(begin !== undefined ? { at: seconds(begin) } : {}),
            ...(duration !== undefined && duration >= INSTANT ? { duration: seconds(duration) } : {}),
            ...(eased || bounce ? { easing: easingRead(eased, bounce) } : {}),
            ...(autoReverse ? { autoReverse } : {}),
            ...repeatsRead(plays),
            ...(rewind ? { rewind } : {}),
            ...(textUnit !== undefined ? unitRead(textUnit) : {}),
            ...(totalDuration !== undefined && totalDuration >= INSTANT && totalDuration !== duration
                ? { lasts: seconds(totalDuration) }
                : {}),
            ...afterEffectSaid(afterEffect, nameOf),
            ...(named !== undefined ? { color: named } : {}),
            ...(parameter ? { setting: settingRead(parameter) } : {}),
            ...(motion && target ? { moves: movesRead(session, slide, target.shape, motion) } : {}),
            ...(motion?.path && (!preset || isCustom(preset)) ? pathRead(session, motion.path) : {}),
            ...(textBuild !== undefined ? buildRead(textBuild) : {}),
            ...(withShape !== undefined ? { textWithShape: withShape } : {}),
        };
    });
}

/** How much further off the slide, in points, a path can take a shape and not be said to: a rounding's worth. */
const SLIGHT = 1;

/** Where `motion` takes shape `shape` of slide `slide`, and whether further off the slide than it stands. */
function movesRead(
    session: WasmSession,
    slide: string,
    shape: string,
    { end, extent }: AnimationMotion,
): NonNullable<AnimationRead["moves"]> {
    const { width, height } = slideSizeOf(session);
    const [x, y] = [end.x * width, end.y * height];
    const n = session.presentation.model.root.slideIds().indexOf(slide) + 1;
    const placement = laidOut(session, n)?.nodePlacement(shape);
    const stands = placement && lifted(placement[0], placement[1]);
    /** Whether the shape is further off the slide where it reaches as far each way as `by`. */
    const leaves = (by: Rect) =>
        stands !== undefined &&
        (Math.min(stands.x0, 0) - (stands.x0 + by.x0) > SLIGHT ||
            Math.min(stands.y0, 0) - (stands.y0 + by.y0) > SLIGHT ||
            stands.x1 + by.x1 - Math.max(stands.x1, width) > SLIGHT ||
            stands.y1 + by.y1 - Math.max(stands.y1, height) > SLIGHT);
    const way = { x0: extent.x0 * width, y0: extent.y0 * height, x1: extent.x1 * width, y1: extent.y1 * height };
    const offSlide = leaves({ x0: x, y0: y, x1: x, y1: y }) ? "end" : leaves(way) ? "onTheWay" : undefined;
    return { x: round(x), y: round(y), ...(offSlide ? { offSlide } : {}) };
}

function presetRead(preset: AnimationPreset): { class: string; name: string; option?: string } {
    const { class: of, variant } = preset;
    return {
        class: of,
        name: animationName(preset),
        ...(variant !== undefined ? { option: animationOptionName(preset, variant) } : {}),
    };
}

function easingRead({ start, end }: AnimationEasing = { start: 0, end: 0 }, bounce = 0): z.output<typeof easing> {
    return {
        ...(start > 0 ? { start: percent(start) } : {}),
        ...(end > 0 ? { end: percent(end) } : {}),
        ...(bounce > 0 ? { bounce: percent(bounce) } : {}),
    };
}

function repeatsRead(plays: AnimationRepeats): Pick<AnimationRead, "repeats"> {
    if (typeof plays === "string") return { repeats: plays };
    if ("for" in plays) return { repeats: { seconds: seconds(plays.for) } };
    return plays.times === 1 ? {} : { repeats: plays.times };
}

function repeatsOf(plays: z.output<typeof repeats>): AnimationRepeats {
    if (typeof plays === "string") return plays;
    return typeof plays === "number" ? { times: plays } : { for: milliseconds(plays.seconds) };
}

function unitRead(unit: AnimationTextUnit): Pick<AnimationRead, "textUnit"> {
    if (unit === "together") return {};
    const [by, { delay, backwards }] =
        "word" in unit ? (["word", unit.word] as const) : (["letter", unit.letter] as const);
    return {
        textUnit: {
            by,
            ...(delay ? ("part" in delay ? { percent: percent(delay.part) } : { seconds: seconds(delay.time) }) : {}),
            ...(backwards ? { backwards } : {}),
        },
    };
}

function unitOf({ by, percent: part, seconds: time, backwards }: z.output<typeof textUnitRead>): AnimationTextUnit {
    if (by === "together") return by;
    const delay =
        part !== undefined ? { part: part / 100 } : time !== undefined ? { time: milliseconds(time) } : undefined;
    const pace = { ...(delay ? { delay } : {}), ...(backwards !== undefined ? { backwards } : {}) };
    return by === "word" ? { word: pace } : { letter: pace };
}

/** What `after` says becomes of a shape, the color it turns called what `nameOf` gives it. */
function afterEffectSaid(
    after: AnimationAfterEffect | undefined,
    nameOf: (color: PaintColor) => string | undefined,
): Pick<AnimationRead, "afterEffect"> {
    if (after === undefined || after === "stay") return {};
    if (typeof after === "string") return { afterEffect: after };
    const dim = nameOf(after.dim);
    return dim !== undefined ? { afterEffect: { dim } } : {};
}

function buildRead(build: AnimationTextBuild): Pick<AnimationRead, keyof TextBuildGiven> {
    if (typeof build === "string") return { textBuild: build };
    const { level, backwards, advanceAfter: after } = build.byParagraph;
    return {
        textBuild: "byParagraph",
        textLevel: level,
        ...(backwards ? { textBackwards: true } : {}),
        ...(after !== undefined ? { textAdvanceAfter: seconds(after) } : {}),
    };
}

/** How a shape's text plays an animation, as a tool takes it. */
interface TextBuildGiven {
    textBuild: (typeof TEXT_BUILDS)[number];
    textLevel?: number | undefined;
    textBackwards?: boolean | undefined;
    textAdvanceAfter?: number | undefined;
}

/** The build a tool is given, as the engine takes it. */
export function buildOf({
    textBuild,
    textLevel: level = 1,
    textBackwards: backwards = false,
    textAdvanceAfter: after,
}: TextBuildGiven): AnimationTextBuild {
    if (textBuild !== "byParagraph") return textBuild;
    const advances = after !== undefined ? { advanceAfter: milliseconds(after) } : {};
    return { byParagraph: { level, backwards, ...advances } };
}

/** The easing a tool is given, as the engine takes it: what it says none of, none. */
function easingOf({ start = 0, end = 0, bounce = 0 }: z.output<typeof easing>): AnimationPatch {
    return { easing: { start: start / 100, end: end / 100 }, bounce: bounce / 100 };
}

/** What `given` sets of how animations play, as the engine takes it. */
export function patchOf(given: {
    start?: AnimationPatch["start"] | undefined;
    delay?: number | undefined;
    duration?: number | undefined;
    easing?: z.output<typeof easing> | undefined;
    autoReverse?: boolean | undefined;
    repeats?: z.output<typeof repeats> | undefined;
    rewind?: boolean | undefined;
    textUnit?: z.output<typeof textUnitRead> | undefined;
    afterEffect?: z.output<typeof afterEffectRead> | undefined;
    color?: string | undefined;
    setting?: SettingGiven | undefined;
}): AnimationPatch {
    const {
        start,
        delay,
        duration,
        easing: eased,
        autoReverse,
        repeats: plays,
        rewind,
        textUnit,
        afterEffect: after,
        color: brings,
        setting,
    } = given;
    return {
        ...(start !== undefined ? { start } : {}),
        ...(delay !== undefined ? { delay: milliseconds(delay) } : {}),
        ...(duration !== undefined ? { duration: milliseconds(duration) } : {}),
        ...(eased !== undefined ? easingOf(eased) : {}),
        ...(autoReverse !== undefined ? { autoReverse } : {}),
        ...(plays !== undefined ? { repeats: repeatsOf(plays) } : {}),
        ...(rewind !== undefined ? { rewind } : {}),
        ...(textUnit !== undefined ? { textUnit: unitOf(textUnit) } : {}),
        ...(after !== undefined ? { afterEffect: typeof after === "string" ? after : { dim: paint(after.dim) } } : {}),
        ...(brings !== undefined ? { color: paint(brings) } : {}),
        ...(setting !== undefined ? { parameter: parameterOf(setting) } : {}),
    };
}

/** The `ToolError` a color meets in what brings none of its own to change, `what` saying it. */
export function noColor(what: string): ToolError {
    return new ToolError(
        "no_color",
        `${what} no one color to change. list_animation_presets gives each preset that brings one its \`color\`: the ` +
            "emphasis `fillColor` turns a shape's fill, `fontColor` its text and `lineColor` its outline.",
    );
}

/** The `ToolError` a `bounce` meets in what doesn't take one, `what` saying it. */
export function noBounce(what: string): ToolError {
    return new ToolError(
        "no_bounce",
        `${what} bounce. An \`easing\` has a \`bounce\` for what moves, turns or sizes its shape all along, as every ` +
            "`path`, the emphases `spin` and `growShrink`, and entrances and exits such as `flyIn`, `flyOut` and " +
            "`zoom` do.",
    );
}

/** The `ToolError` a `textUnit` meets in what plays on no text, `what` saying it. */
export function noText(what: string): ToolError {
    return new ToolError(
        "no_text",
        `${what} on no text, so there are no words or letters to play one after another. A \`textUnit\` is for a ` +
            "shape with text in it, or for paragraphs of one, and for a preset that isn't one of a fill or an outline.",
    );
}

/** The codes of the `ToolError`s the tools that edit a slide's animations reject with. */
export const ANIMATION_ERRORS = ["no_slide", "no_animation", "not_editable"] as const;

/** Slide `slide`'s animations. Rejects with a `no_slide` `ToolError` for a slide there isn't. */
export function animationsOf(session: WasmSession, slide: string): SlideAnimations {
    slideNamed(session, slide);
    return session.presentation.model.slide(slide).animations();
}

/**
 * Slide `slide`'s animations, which an edit is to change one by one. Rejects
 * with a `no_slide` `ToolError` for a slide there isn't, and a `not_editable`
 * one for a slide whose animations only go all together.
 */
export function editableAnimations(session: WasmSession, slide: string): readonly Animation[] {
    const { list, editable } = animationsOf(session, slide);
    if (editable) return list;
    const [{ n }] = numbered(session, [slide]) as [{ n: number; id: string }];
    throw new ToolError(
        "not_editable",
        `Slide ${n}'s animations are laid out in the file in a way no list of them gives, so they can't be added to ` +
            "or changed. delete_animations deletes all of them together, after which the slide takes new ones.",
    );
}

/** Those of `list` that `ids` name, in the order given, each once. Rejects with a `no_animation` `ToolError` for an id none has. */
export function animationsNamed(list: readonly Animation[], ids: readonly string[]): Animation[] {
    const byId = new Map(list.map((animation) => [animation.id, animation]));
    const unknown = ids.filter((id) => !byId.has(id));
    if (unknown.length > 0) {
        throw new ToolError(
            "no_animation",
            `The slide has no animation with the id ${unknown.map((id) => `\`${id}\``).join(", ")}: it may have been ` +
                "deleted, or its text built another way. read_animations gives each one's.",
        );
    }
    return [...new Set(ids)].map((id) => byId.get(id)!);
}

/**
 * The preset `given` names, as the engine takes it, and what the engine says of
 * it. Rejects with a `no_preset` `ToolError` naming those there are, for a name
 * or an option there is none of.
 */
export function presetNamed(
    session: WasmSession,
    given: z.output<typeof presetInput>,
): { preset: AnimationPreset; info: AnimationPresetInfo } {
    const presets = session.presentation.animationPresets().filter((info) => info.class === given.class);
    const info = presets.find((candidate) => folded(animationName(candidate)) === folded(given.name));
    if (!info) {
        const names = presets.map((candidate) => `\`${animationName(candidate)}\``).join(", ");
        throw new ToolError("no_preset", `There is no ${given.class} preset \`${given.name}\`. There are ${names}.`);
    }
    const named = { class: info.class, key: info.key };
    if (given.option === undefined) return { preset: named, info };
    const options = info.variants.map((variant) => [animationOptionName(info, variant), variant] as const);
    const option = options.find(([name]) => folded(name) === folded(given.option!));
    if (!option) {
        throw new ToolError(
            "no_preset",
            options.length > 0
                ? `\`${given.name}\` has no option \`${given.option}\`. Its options: ` +
                      `${options.map(([name]) => `\`${name}\``).join(", ")}.`
                : `\`${given.name}\` comes one way, with no options.`,
        );
    }
    return { preset: { ...named, variant: option[1] }, info };
}

/** What of a shape a preset plays on, as PowerPoint calls it. */
export const PARTS = { shape: "shape", text: "text", fill: "fill", line: "outline" } as const;

/**
 * Checks that each of `shapes`, shapes of slide `slide`, has what `info` plays
 * on. Rejects with a `no_shape` `ToolError` for a shape the slide hasn't, and a
 * `no_part` one for a shape that lacks it.
 */
export function shapesPlay(
    session: WasmSession,
    slide: string,
    shapes: readonly string[],
    info: AnimationPresetInfo,
): string[] {
    const ids = [...new Set(shapes)];
    for (const id of ids) shapeOn(session, slide, id);
    const lacking = ids.filter(
        (id) => !session.presentation.model.slide(slide).animationParts([id]).includes(info.part),
    );
    if (lacking.length > 0) {
        const names = lacking.map((id) => `\`${id}\``).join(", ");
        throw new ToolError(
            "no_part",
            `\`${animationName(info)}\` plays on a shape's ${PARTS[info.part]}, and ${names} ` +
                `${lacking.length === 1 ? "has" : "have"} none.`,
        );
    }
    return ids;
}

/** Runs `command` on slide `slide`'s animations, and gives the ids it says it made or changed. */
export function editAnimations(session: WasmSession, slide: string, command: AnimationCommand): AnimationId[] {
    return edited(session.execute({ presentation: { editAnimation: { slide, command } } }));
}

/** The animations an edit's `outcome` says it made, changed or moved. */
function edited(outcome: UDocOutcome | undefined): AnimationId[] {
    if (!outcome || !("presentation" in outcome) || !("animationEdited" in outcome.presentation)) return [];
    const [did] = Object.values(outcome.presentation.animationEdited.outcome) as { ids: AnimationId[] }[];
    return did?.ids ?? [];
}

/** Those of slide `slide`'s animations `ids` name, as read now, in the order they play. */
export function animationsAnswer(
    session: WasmSession,
    slide: string,
    ids: readonly AnimationId[],
): { animations: AnimationRead[] } {
    const { list } = session.presentation.model.slide(slide).animations();
    return { animations: animationsRead(session, slide, list).filter(({ id }) => ids.includes(id)) };
}
