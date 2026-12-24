// The transitions PowerPoint's gallery offers, grouped as it groups them: each
// with the options it is offered with, every one a whole effect, and how long it
// takes when it is picked. Apart from the controls that show them, and what a
// slide's own transition is matched against.
import type { SlideTransitionEffect } from "./edit-client.js";
import type { MessageKey } from "./i18n/index.js";

type Side = "left" | "up" | "right" | "down";
type Corner = "leftUp" | "rightUp" | "leftDown" | "rightDown";

/** One of a transition's options: its name, and the effect a slide takes. */
export interface TransitionOption {
    readonly label: MessageKey;
    readonly effect: SlideTransitionEffect;
}

/** One transition of the gallery. */
export interface TransitionPreset {
    readonly label: MessageKey;
    /** How long it takes when it is picked, in milliseconds. */
    readonly duration: number;
    /** Its options in PowerPoint's order, the first alone where it has none to
     *  choose between. */
    readonly options: readonly [TransitionOption, ...TransitionOption[]];
    /** The option it is picked with: PowerPoint's, by its place in
     *  {@link options}. */
    readonly initial: number;
}

/** A group of the gallery. */
export interface TransitionSection {
    readonly label: MessageKey;
    readonly presets: readonly TransitionPreset[];
}

/** The gallery's option names, by the key's last word. */
type OptionName =
    Extract<MessageKey, `transitionOption.${string}`> extends `transitionOption.${infer Name}` ? Name : never;
type PresetName = Extract<MessageKey, `transition.${string}`> extends `transition.${infer Name}` ? Name : never;

const option = (name: OptionName, effect: SlideTransitionEffect): TransitionOption => ({
    label: `transitionOption.${name}`,
    effect,
});

/** A transition taking `seconds`, picked with its option at `initial`. */
const preset = (
    name: PresetName,
    seconds: number,
    options: readonly [TransitionOption, ...TransitionOption[]],
    initial = 0,
): TransitionPreset => ({ label: `transition.${name}`, duration: seconds * 1000, options, initial });

/** A transition with no option to choose. */
const plain = (name: PresetName, seconds: number, effect: SlideTransitionEffect): TransitionPreset =>
    preset(name, seconds, [{ label: `transition.${name}`, effect }]);

// A direction is the way the slides move, so an effect moving left comes in
// from the right.
const fromSides = (effect: (direction: Side) => SlideTransitionEffect) =>
    [
        option("fromBottom", effect("up")),
        option("fromLeft", effect("right")),
        option("fromRight", effect("left")),
        option("fromTop", effect("down")),
    ] as const;
const fromCorners = (effect: (direction: Corner) => SlideTransitionEffect) =>
    [
        option("fromTopRight", effect("leftDown")),
        option("fromBottomRight", effect("leftUp")),
        option("fromTopLeft", effect("rightDown")),
        option("fromBottomLeft", effect("rightUp")),
    ] as const;
const fromLeftOrRight = (effect: (direction: "left" | "right") => SlideTransitionEffect) =>
    [option("fromRight", effect("left")), option("fromLeft", effect("right"))] as const;
const leftOrRight = (effect: (direction: "left" | "right") => SlideTransitionEffect) =>
    [option("right", effect("right")), option("left", effect("left"))] as const;
const upright = (effect: (direction: "vertical" | "horizontal") => SlideTransitionEffect) =>
    [option("vertical", effect("vertical")), option("horizontal", effect("horizontal"))] as const;
/** One of Office's presets, mirrored or not. */
const office = (name: string, mirrored = false): SlideTransitionEffect =>
    mirrored ? { preset: { preset: name, invertX: true } } : { preset: { preset: name } };
/** A glitter, whose direction is the side it starts from. */
const glitter = (pattern: "diamond" | "hexagon", direction: Side): SlideTransitionEffect => ({
    glitter: { direction, pattern },
});

/** The gallery, but for None, which stands ahead of it. */
export const TRANSITION_SECTIONS: readonly TransitionSection[] = [
    {
        label: "transitionSection.subtle",
        presets: [
            preset("morph", 2, [
                option("objects", { morph: { option: "byObject" } }),
                option("words", { morph: { option: "byWord" } }),
                option("characters", { morph: { option: "byCharacter" } }),
            ]),
            preset("fade", 0.7, [
                option("smoothly", { fade: {} }),
                option("throughBlack", { fade: { throughBlack: true } }),
            ]),
            preset(
                "push",
                1,
                fromSides((direction) => ({ push: { direction } })),
            ),
            preset(
                "wipe",
                1,
                [
                    ...fromSides((direction) => ({ wipe: { direction } })),
                    ...fromCorners((direction) => ({ strips: { direction } })),
                ],
                2,
            ),
            preset(
                "split",
                1.5,
                [
                    option("verticalIn", { split: { orientation: "vertical", direction: "in" } }),
                    option("verticalOut", { split: { orientation: "vertical", direction: "out" } }),
                    option("horizontalIn", { split: { orientation: "horizontal", direction: "in" } }),
                    option("horizontalOut", { split: { orientation: "horizontal", direction: "out" } }),
                ],
                1,
            ),
            preset("reveal", 3.4, [
                option("smoothlyFromRight", { reveal: { direction: "left" } }),
                option("smoothlyFromLeft", { reveal: { direction: "right" } }),
                option("throughBlackFromRight", { reveal: { direction: "left", throughBlack: true } }),
                option("throughBlackFromLeft", { reveal: { direction: "right", throughBlack: true } }),
            ]),
            preset("cut", 0.1, [
                { label: "transition.cut", effect: { cut: {} } },
                option("throughBlack", { cut: { throughBlack: true } }),
            ]),
            preset(
                "randomBars",
                1.5,
                upright((direction) => ({ randomBar: { direction } })),
            ),
            preset("shape", 2, [
                option("circle", "circle"),
                option("diamond", "diamond"),
                option("plus", "plus"),
                option("in", { zoom: { direction: "in" } }),
                option("out", { zoom: { direction: "out" } }),
            ]),
            preset(
                "uncover",
                1,
                [
                    ...fromSides((direction) => ({ pull: { direction } })),
                    ...fromCorners((direction) => ({ pull: { direction } })),
                ],
                2,
            ),
            preset(
                "cover",
                1,
                [
                    ...fromSides((direction) => ({ cover: { direction } })),
                    ...fromCorners((direction) => ({ cover: { direction } })),
                ],
                2,
            ),
            plain("flash", 1, "flash"),
        ],
    },
    {
        label: "transitionSection.exciting",
        presets: [
            preset("fallOver", 1.25, [option("left", office("fallOver")), option("right", office("fallOver", true))]),
            preset("drape", 1.25, [option("left", office("drape")), option("right", office("drape", true))]),
            plain("curtains", 6, office("curtains")),
            preset("wind", 2, [option("right", office("wind")), option("left", office("wind", true))]),
            plain("prestige", 2, office("prestige")),
            plain("fracture", 2, office("fracture")),
            plain("crush", 2, office("crush")),
            preset("peelOff", 1.25, [option("left", office("peelOff")), option("right", office("peelOff", true))]),
            preset("pageCurl", 1.25, [
                option("doubleLeft", office("pageCurlDouble")),
                option("doubleRight", office("pageCurlDouble", true)),
                option("singleLeft", office("pageCurlSingle")),
                option("singleRight", office("pageCurlSingle", true)),
            ]),
            preset("airplane", 1.25, [option("right", office("airplane")), option("left", office("airplane", true))]),
            preset("origami", 3.25, [option("right", office("origami")), option("left", office("origami", true))]),
            plain("dissolve", 1.2, "dissolve"),
            preset("checkerboard", 2.5, [
                option("fromLeft", { checker: { direction: "horizontal" } }),
                option("fromTop", { checker: { direction: "vertical" } }),
            ]),
            preset(
                "blinds",
                1.6,
                upright((direction) => ({ blinds: { direction } })),
            ),
            preset("clock", 1, [
                option("clockwise", { wheel: { spokes: 1 } }),
                option("counterclockwise", { wheelReverse: { spokes: 1 } }),
                option("wedge", "wedge"),
            ]),
            preset("ripple", 1.4, [
                option("center", { ripple: { direction: "center" } }),
                ...fromCorners((direction) => ({ ripple: { direction } })),
            ]),
            plain("honeycomb", 4.4, "honeycomb"),
            preset(
                "glitter",
                3.9,
                [
                    option("diamondsFromLeft", glitter("diamond", "left")),
                    option("diamondsFromTop", glitter("diamond", "up")),
                    option("diamondsFromRight", glitter("diamond", "right")),
                    option("diamondsFromBottom", glitter("diamond", "down")),
                    option("hexagonsFromLeft", glitter("hexagon", "left")),
                    option("hexagonsFromTop", glitter("hexagon", "up")),
                    option("hexagonsFromRight", glitter("hexagon", "right")),
                    option("hexagonsFromBottom", glitter("hexagon", "down")),
                ],
                4,
            ),
            preset(
                "vortex",
                4,
                fromSides((direction) => ({ vortex: { direction } })),
                1,
            ),
            preset("shred", 2, [
                option("stripsIn", { shred: { pattern: "strip", direction: "in" } }),
                option("stripsOut", { shred: { pattern: "strip", direction: "out" } }),
                option("particlesIn", { shred: { pattern: "rectangle", direction: "in" } }),
                option("particlesOut", { shred: { pattern: "rectangle", direction: "out" } }),
            ]),
            preset(
                "switch",
                1.2,
                leftOrRight((direction) => ({ switch: { direction } })),
            ),
            preset(
                "flip",
                1.2,
                leftOrRight((direction) => ({ flip: { direction } })),
            ),
            preset(
                "gallery",
                1.6,
                fromLeftOrRight((direction) => ({ gallery: { direction } })),
            ),
            preset(
                "cube",
                1.2,
                fromSides((direction) => ({ prism: { direction } })),
                2,
            ),
            preset(
                "doors",
                1.4,
                upright((direction) => ({ doors: { direction } })),
            ),
            preset(
                "box",
                1.6,
                fromSides((direction) => ({ prism: { direction, isInverted: true } })),
                2,
            ),
            preset("comb", 1, [
                option("horizontal", { comb: { direction: "horizontal" } }),
                option("vertical", { comb: { direction: "vertical" } }),
            ]),
            preset("zoom", 1, [
                option("in", { warp: { direction: "in" } }),
                option("out", { warp: { direction: "out" } }),
                option("zoomAndRotate", "newsflash"),
            ]),
            plain("random", 1.5, "random"),
        ],
    },
    {
        label: "transitionSection.dynamicContent",
        presets: [
            preset(
                "pan",
                1,
                fromSides((direction) => ({ pan: { direction } })),
            ),
            preset(
                "ferrisWheel",
                1.5,
                fromLeftOrRight((direction) => ({ ferris: { direction } })),
            ),
            preset(
                "conveyor",
                1.6,
                fromLeftOrRight((direction) => ({ conveyor: { direction } })),
            ),
            preset(
                "rotate",
                2,
                fromSides((direction) => ({ prism: { direction, isContent: true } })),
                2,
            ),
            preset(
                "window",
                1,
                upright((direction) => ({ window: { direction } })),
            ),
            preset(
                "orbit",
                1.6,
                fromSides((direction) => ({ prism: { direction, isContent: true, isInverted: true } })),
                2,
            ),
            preset("flyThrough", 0.8, [
                option("in", { flythrough: { direction: "in" } }),
                option("out", { flythrough: { direction: "out" } }),
                option("inWithBounce", { flythrough: { direction: "in", hasBounce: true } }),
                option("outWithBounce", { flythrough: { direction: "out", hasBounce: true } }),
            ]),
        ],
    },
];

/** What an effect's attributes are where a deck leaves them out — the
 *  schema's defaults, and none for the four it gives none. A boolean left out is
 *  false. */
const DEFAULTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
    blinds: { direction: "horizontal" },
    checker: { direction: "horizontal" },
    comb: { direction: "horizontal" },
    cover: { direction: "left" },
    doors: { direction: "horizontal" },
    flythrough: { direction: "in" },
    glitter: { direction: "left", pattern: "diamond" },
    pan: { direction: "left" },
    prism: { direction: "left" },
    pull: { direction: "left" },
    push: { direction: "left" },
    randomBar: { direction: "horizontal" },
    reveal: { direction: "left" },
    ripple: { direction: "center" },
    shred: { pattern: "strip", direction: "in" },
    split: { orientation: "horizontal", direction: "out" },
    strips: { direction: "leftUp" },
    vortex: { direction: "left" },
    warp: { direction: "out" },
    wheel: { spokes: 4 },
    wheelReverse: { spokes: 4 },
    window: { direction: "horizontal" },
    wipe: { direction: "left" },
    zoom: { direction: "out" },
};

/** `effect` as a key two spellings of one effect share, whether or not either
 *  says its defaults. */
function effectKey(effect: SlideTransitionEffect): string {
    if (typeof effect === "string") return effect;
    const [name, said] = Object.entries(effect)[0]! as [string, Record<string, unknown>];
    const attributes = { ...DEFAULTS[name] };
    for (const [attribute, value] of Object.entries(said)) {
        if (value !== null && value !== undefined) attributes[attribute] = value;
    }
    const stated = Object.entries(attributes)
        .filter(([, value]) => value !== false)
        .sort(([a], [b]) => (a < b ? -1 : 1));
    return JSON.stringify([name, stated]);
}

/** Every option of the gallery by its effect's key, with its transition. */
const BY_EFFECT = new Map(
    TRANSITION_SECTIONS.flatMap((section) => section.presets).flatMap((held) =>
        held.options.map((choice) => [effectKey(choice.effect), { preset: held, option: choice }] as const),
    ),
);

/** The gallery's transitions by an effect's name, where all of that name's
 *  effects are one transition's. */
const BY_NAME = new Map<string, TransitionPreset>([
    ["wheel", BY_EFFECT.get(effectKey({ wheel: { spokes: 1 } }))!.preset],
    ["wheelReverse", BY_EFFECT.get(effectKey({ wheelReverse: { spokes: 1 } }))!.preset],
]);

/**
 * The gallery's transition that plays `effect`, and which of its options that
 * is — null for one the gallery offers no way to pick, a wheel of four spokes.
 * Null for an effect the gallery doesn't have.
 */
export function transitionOf(
    effect: SlideTransitionEffect,
): { preset: TransitionPreset; option: TransitionOption | null } | null {
    const found = BY_EFFECT.get(effectKey(effect));
    if (found) return found;
    const named = typeof effect === "string" ? undefined : BY_NAME.get(Object.keys(effect)[0]!);
    return named ? { preset: named, option: null } : null;
}
