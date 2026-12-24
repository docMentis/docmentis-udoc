// The transitions PowerPoint's gallery offers, grouped as it groups them: each
// with the options it is offered with, every one a whole effect and how long it
// takes. Apart from the controls that show them, and what a slide's own
// transition is matched against.
import type { SlideTransitionEffect } from "./edit-client.js";
import type { MessageKey } from "./i18n/index.js";

type Side = "left" | "up" | "right" | "down";

/** One of a transition's options: its name, and the effect and the time a slide
 *  takes from it. */
export interface TransitionOption {
    readonly label: MessageKey;
    readonly effect: SlideTransitionEffect;
    /** How long it takes when it is picked, in milliseconds. */
    readonly duration: number;
}

/** One transition of the gallery. */
export interface TransitionPreset {
    readonly label: MessageKey;
    /** Its options in PowerPoint's order, the first the one it is picked with,
     *  and alone where it has none to choose between. */
    readonly options: readonly [TransitionOption, ...TransitionOption[]];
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

/** An option as it is listed below: its time in seconds, where it isn't its
 *  transition's. */
interface Choice {
    readonly label: MessageKey;
    readonly effect: SlideTransitionEffect;
    readonly seconds?: number | undefined;
}

const option = (name: OptionName, effect: SlideTransitionEffect, seconds?: number): Choice => ({
    label: `transitionOption.${name}`,
    effect,
    seconds,
});

/** A transition taking `seconds`, but for an option with a time of its own. */
const preset = (
    name: PresetName,
    seconds: number,
    [first, ...rest]: readonly [Choice, ...Choice[]],
): TransitionPreset => {
    const timed = ({ label, effect, seconds: own = seconds }: Choice): TransitionOption => ({
        label,
        effect,
        duration: Math.round(own * 1000),
    });
    return { label: `transition.${name}`, options: [timed(first), ...rest.map(timed)] };
};

/** A transition with no option to choose. */
const plain = (name: PresetName, seconds: number, effect: SlideTransitionEffect): TransitionPreset =>
    preset(name, seconds, [{ label: `transition.${name}`, effect }]);

/** The way the slides move for each side an effect comes in from. */
const MOVES = {
    fromLeft: "right",
    fromTop: "down",
    fromRight: "left",
    fromBottom: "up",
    fromTopLeft: "rightDown",
    fromTopRight: "leftDown",
    fromBottomLeft: "rightUp",
    fromBottomRight: "leftUp",
} as const;
/** An option for each of `sides`, which PowerPoint orders one way for one effect
 *  and another for the next. */
const from = <Name extends keyof typeof MOVES>(
    [first, ...rest]: readonly [Name, ...Name[]],
    effect: (direction: (typeof MOVES)[Name]) => SlideTransitionEffect,
    seconds?: number,
): readonly [Choice, ...Choice[]] => {
    const side = (name: Name): Choice => option(name, effect(MOVES[name]), seconds);
    return [side(first), ...rest.map(side)];
};
const CORNERS = ["fromTopRight", "fromBottomRight", "fromTopLeft", "fromBottomLeft"] as const;
const RIGHT_TO_BOTTOM = ["fromRight", "fromTop", "fromLeft", "fromBottom"] as const;
const RIGHT_TO_TOP = ["fromRight", "fromBottom", "fromLeft", "fromTop"] as const;
const BOTTOM_TO_TOP = ["fromBottom", "fromLeft", "fromRight", "fromTop"] as const;
const RIGHT_OR_LEFT = ["fromRight", "fromLeft"] as const;

const rightOrLeft = (effect: (direction: "left" | "right") => SlideTransitionEffect) =>
    [option("right", effect("right")), option("left", effect("left"))] as const;
const upright = (effect: (direction: "vertical" | "horizontal") => SlideTransitionEffect, seconds?: number) =>
    [option("vertical", effect("vertical")), option("horizontal", effect("horizontal"), seconds)] as const;
/** One of Office's presets, mirrored or not. */
const office = (name: string, mirrored = false): SlideTransitionEffect =>
    mirrored ? { preset: { preset: name, invertX: true } } : { preset: { preset: name } };
/** A glitter, whose direction is the side it starts from. */
const glitter = (pattern: "diamond" | "hexagon", direction: Side): SlideTransitionEffect => ({
    glitter: { direction, pattern },
});

/** The gallery, but for None, which stands ahead of it. The times, the options'
 *  too, are those PowerPoint gives a slide as each is picked. */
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
                option("throughBlack", { fade: { throughBlack: true } }, 1),
            ]),
            preset(
                "push",
                1,
                from(BOTTOM_TO_TOP, (direction) => ({ push: { direction } })),
            ),
            preset("wipe", 1, [
                ...from(RIGHT_TO_BOTTOM, (direction) => ({ wipe: { direction } })),
                ...from(CORNERS, (direction) => ({ strips: { direction } })),
            ]),
            preset("split", 1.5, [
                option("verticalOut", { split: { orientation: "vertical", direction: "out" } }),
                option("horizontalIn", { split: { orientation: "horizontal", direction: "in" } }),
                option("horizontalOut", { split: { orientation: "horizontal", direction: "out" } }),
                option("verticalIn", { split: { orientation: "vertical", direction: "in" } }),
            ]),
            preset("reveal", 3.4, [
                option("smoothlyFromRight", { reveal: { direction: "left" } }),
                option("smoothlyFromLeft", { reveal: { direction: "right" } }),
                option("throughBlackFromRight", { reveal: { direction: "left", throughBlack: true } }),
                option("throughBlackFromLeft", { reveal: { direction: "right", throughBlack: true } }),
            ]),
            preset("cut", 0.1, [
                { label: "transition.none", effect: { cut: {} } },
                option("throughBlack", { cut: { throughBlack: true } }, 0.5),
            ]),
            preset(
                "randomBars",
                1,
                upright((direction) => ({ randomBar: { direction } })),
            ),
            preset("shape", 0.8, [
                option("circle", "circle"),
                option("diamond", "diamond"),
                option("plus", "plus", 1),
                option("in", { zoom: { direction: "in" } }, 1.2),
                option("out", { zoom: { direction: "out" } }, 1.2),
            ]),
            preset("uncover", 0.75, [
                ...from(RIGHT_TO_BOTTOM, (direction) => ({ pull: { direction } })),
                ...from(CORNERS, (direction) => ({ pull: { direction } }), 1),
            ]),
            preset("cover", 1, [
                ...from(RIGHT_TO_BOTTOM, (direction) => ({ cover: { direction } })),
                ...from(CORNERS, (direction) => ({ cover: { direction } })),
            ]),
            plain("flash", 1, "flash"),
        ],
    },
    {
        label: "transitionSection.exciting",
        presets: [
            preset("fallOver", 2, [option("left", office("fallOver")), option("right", office("fallOver", true))]),
            preset("drape", 2, [option("left", office("drape")), option("right", office("drape", true))]),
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
                upright((direction) => ({ blinds: { direction } }), 1.4),
            ),
            preset("clock", 1, [
                option("clockwise", { wheel: { spokes: 1 } }),
                option("counterclockwise", { wheelReverse: { spokes: 1 } }),
                option("wedge", "wedge"),
            ]),
            preset("ripple", 1.4, [
                option("center", { ripple: { direction: "center" } }),
                ...from(
                    ["fromBottomLeft", "fromBottomRight", "fromTopRight", "fromTopLeft"],
                    (direction) => ({ ripple: { direction } }),
                    1.5,
                ),
            ]),
            plain("honeycomb", 4.4, "honeycomb"),
            preset("glitter", 3.9, [
                option("hexagonsFromLeft", glitter("hexagon", "left")),
                option("hexagonsFromTop", glitter("hexagon", "up")),
                option("hexagonsFromRight", glitter("hexagon", "right")),
                option("hexagonsFromBottom", glitter("hexagon", "down")),
                option("diamondsFromLeft", glitter("diamond", "left")),
                option("diamondsFromTop", glitter("diamond", "up")),
                option("diamondsFromRight", glitter("diamond", "right")),
                option("diamondsFromBottom", glitter("diamond", "down")),
            ]),
            preset(
                "vortex",
                4,
                from(["fromLeft", "fromTop", "fromRight", "fromBottom"], (direction) => ({ vortex: { direction } })),
            ),
            preset("shred", 3, [
                option("stripsIn", { shred: { pattern: "strip", direction: "in" } }),
                option("stripsOut", { shred: { pattern: "strip", direction: "out" } }),
                option("particlesIn", { shred: { pattern: "rectangle", direction: "in" } }),
                option("particlesOut", { shred: { pattern: "rectangle", direction: "out" } }),
            ]),
            preset(
                "switch",
                1.25,
                rightOrLeft((direction) => ({ switch: { direction } })),
            ),
            preset(
                "flip",
                1.25,
                rightOrLeft((direction) => ({ flip: { direction } })),
            ),
            preset(
                "gallery",
                1.6,
                from(RIGHT_OR_LEFT, (direction) => ({ gallery: { direction } })),
            ),
            preset(
                "cube",
                1.2,
                from(RIGHT_TO_TOP, (direction) => ({ prism: { direction } })),
            ),
            preset(
                "doors",
                1.4,
                upright((direction) => ({ doors: { direction } })),
            ),
            preset(
                "box",
                1.6,
                from(RIGHT_TO_TOP, (direction) => ({ prism: { direction, isInverted: true } })),
            ),
            preset("comb", 1, [
                option("horizontal", { comb: { direction: "horizontal" } }),
                option("vertical", { comb: { direction: "vertical" } }),
            ]),
            preset("zoom", 0.9, [
                option("in", { warp: { direction: "in" } }),
                option("out", { warp: { direction: "out" } }),
                option("zoomAndRotate", "newsflash", 1.5),
            ]),
            plain("random", 1.5, "random"),
        ],
    },
    {
        label: "transitionSection.dynamicContent",
        presets: [
            preset(
                "pan",
                1.3,
                from(BOTTOM_TO_TOP, (direction) => ({ pan: { direction } })),
            ),
            preset(
                "ferrisWheel",
                2,
                from(RIGHT_OR_LEFT, (direction) => ({ ferris: { direction } })),
            ),
            preset(
                "conveyor",
                1.6,
                from(RIGHT_OR_LEFT, (direction) => ({ conveyor: { direction } })),
            ),
            preset("rotate", 2, [
                ...from(["fromRight", "fromBottom"], (direction) => ({ prism: { direction, isContent: true } })),
                ...from(["fromLeft", "fromTop"], (direction) => ({ prism: { direction, isContent: true } }), 1.6),
            ]),
            preset(
                "window",
                1.5,
                upright((direction) => ({ window: { direction } })),
            ),
            preset(
                "orbit",
                1.6,
                from(RIGHT_TO_TOP, (direction) => ({ prism: { direction, isContent: true, isInverted: true } })),
            ),
            preset("flyThrough", 0.8, [
                option("in", { flythrough: { direction: "in" } }),
                option("out", { flythrough: { direction: "out" } }),
                option("inWithBounce", { flythrough: { direction: "in", hasBounce: true } }, 0.9),
                option("outWithBounce", { flythrough: { direction: "out", hasBounce: true } }, 0.9),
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
