// The animations PowerPoint's gallery offers, grouped as it groups them, and
// what each one's options are called. Apart from the controls that show them:
// the presets themselves, and what each plays on, are the engine's.
import type { AnimationPreset } from "@docmentis/udoc-wasm";
import type { MessageKey } from "./i18n/index.js";

/** A kind of animation the gallery has presets of. */
export type GalleryClass = "entrance" | "emphasis" | "exit" | "path";

/** One animation of the gallery. */
export interface GalleryPreset {
    readonly class: GalleryClass;
    /** Its name in its class, the engine's. */
    readonly key: string;
    readonly label: MessageKey;
}

/** The gallery's animations of one class. */
export interface GallerySection {
    readonly class: GalleryClass;
    readonly label: MessageKey;
    /** Those PowerPoint's own gallery shows before More Effects. */
    readonly first: readonly GalleryPreset[];
    /** Every one of the class, under the headings More Effects has. */
    readonly groups: readonly { readonly label: MessageKey; readonly presets: readonly GalleryPreset[] }[];
}

type PresetName = Extract<MessageKey, `animation.${string}`> extends `animation.${infer Name}` ? Name : never;
type GroupName =
    Extract<MessageKey, `animationSection.${string}`> extends `animationSection.${infer Name}` ? Name : never;

/** The entrances, by the engine's name, and by what each is called where that
 *  is another. */
const ENTRANCE_NAMES = {
    fly: "flyIn",
    crawl: "crawlIn",
    dissolve: "dissolveIn",
    peek: "peekIn",
    spiral: "spiralIn",
    floating: "float",
    float: "floatIn",
    thinLine: "thread",
} satisfies Record<string, PresetName>;

/** What an exit is called where it isn't its entrance's name. */
const EXIT_NAMES = {
    ...ENTRANCE_NAMES,
    appear: "disappear",
    fly: "flyOut",
    crawl: "crawlOut",
    dissolve: "dissolveOut",
    peek: "peekOut",
    spiral: "spiralOut",
    stretch: "collapse",
    compress: "stretchy",
    easeIn: "easeOut",
    growAndTurn: "shrinkAndTurn",
    riseUp: "sinkDown",
    curveUp: "curveDown",
    expand: "contract",
    float: "floatOut",
} satisfies Record<string, PresetName>;

const EMPHASIS_NAMES = {
    font: "changeFont",
    fontSize: "changeFontSize",
    fontStyle: "changeFontStyle",
    verticalGrow: "verticalHighlight",
} satisfies Record<string, PresetName>;

const PATH_NAMES = {
    line: "lines",
    arc: "arcs",
    turn: "turns",
    circle: "circlePath",
    diamond: "diamondPath",
    plus: "plusPath",
    wave: "wavePath",
} satisfies Record<string, PresetName>;

const NAMES: Record<GalleryClass, Readonly<Record<string, PresetName>>> = {
    entrance: ENTRANCE_NAMES,
    emphasis: EMPHASIS_NAMES,
    exit: EXIT_NAMES,
    path: PATH_NAMES,
};

const words = (list: string): string[] => list.trim().split(/\s+/);

/** An entrance's groups, an exit's too. */
const IN_AND_OUT: readonly (readonly [GroupName, string])[] = [
    [
        "basic",
        `appear blinds box checkerboard circle crawl diamond dissolve flashOnce fly peek plus randomBars split strips
        wedge wheel wipe`,
    ],
    ["subtle", "expand fade swivel zoom"],
    [
        "moderate",
        "basicZoom centerRevolve colorTypewriter compress easeIn float growAndTurn riseUp spinner stretch unfold",
    ],
    [
        "exciting",
        `basicSwivel boomerang bounce credits curveUp drop flip floating fold glide lightSpeed magnify pinwheel sling
        spiral thinLine whip`,
    ],
];

const FIRST_IN_AND_OUT = "appear fade fly float split wipe circle wheel randomBars growAndTurn zoom swivel bounce";

/** Each class's first animations and its groups, by the engine's names. */
const LISTED: Record<GalleryClass, { first: string; groups: readonly (readonly [GroupName, string])[] }> = {
    entrance: { first: FIRST_IN_AND_OUT, groups: IN_AND_OUT },
    emphasis: {
        first: `pulse colorPulse teeter spin growShrink desaturate darken lighten transparency objectColor
        complementaryColor lineColor fillColor`,
        groups: [
            ["basic", "font fontSize fontStyle fillColor fontColor growShrink lineColor spin transparency"],
            [
                "subtle",
                `boldFlash brushColor colorWave complementaryColor complementaryColor2 contrastingColor darken desaturate
                lighten objectColor pulse underline verticalGrow`,
            ],
            ["moderate", "colorPulse growWithColor shimmer teeter"],
            ["exciting", "blast boldReveal styleEmphasis wave"],
        ],
    },
    exit: { first: FIRST_IN_AND_OUT, groups: IN_AND_OUT },
    path: {
        first: "line arc turn circle horizontalFigure8",
        groups: [
            [
                "basic",
                `star4 star5 star6 star8 circle crescentMoon diamond equalTriangle football heart hexagon octagon
                parallelogram pentagon rightTriangle square teardrop trapezoid`,
            ],
            [
                "linesAndCurves",
                `line arc turn bounceLeft bounceRight curvyLeft curvyRight decayingWave diagonalDownRight diagonalUpRight
                funnel heartbeat sCurve1 sCurve2 sineWave spiralLeft spiralRight spring stairsDown wave zigzag`,
            ],
            [
                "special",
                `bean buzzSaw curvedSquare curvedX curvyStar figure8Four horizontalFigure8 invertedSquare
                invertedTriangle loopDeLoop neutron peanut plus pointyStar swoosh verticalFigure8`,
            ],
        ],
    },
};

/** The gallery, in PowerPoint's order. */
export const ANIMATION_GALLERY: readonly GallerySection[] = (["entrance", "emphasis", "exit", "path"] as const).map(
    (of) => {
        const presets = new Map(
            LISTED[of].groups
                .flatMap(([, keys]) => words(keys))
                .map((key) => [
                    key,
                    { class: of, key, label: `animation.${NAMES[of][key] ?? (key as PresetName)}` } as const,
                ]),
        );
        const listed = (keys: string) => words(keys).map((key) => presets.get(key)!);
        return {
            class: of,
            label: `animationClass.${of}`,
            first: listed(LISTED[of].first),
            groups: LISTED[of].groups.map(([name, keys]) => ({
                label: `animationSection.${name}`,
                presets: listed(keys),
            })),
        };
    },
);

const BY_PRESET = new Map(
    ANIMATION_GALLERY.flatMap((section) => section.groups)
        .flatMap((group) => group.presets)
        .map((preset) => [`${preset.class}.${preset.key}`, preset]),
);

/** The gallery's animation `preset` is, or null for one it doesn't have. */
export function galleryPresetOf(preset: { class: string; key: string }): GalleryPreset | null {
    return BY_PRESET.get(`${preset.class}.${preset.key}`) ?? null;
}

/** One way an animation comes. */
export interface AnimationOption {
    readonly label: MessageKey;
    /** The preset's variant that is it, for an animation that is now `variant`:
     *  of a preset with two things to choose, the other left as it is. */
    pick(variant: string | undefined): string;
    /** Whether `variant` is it. */
    is(variant: string | undefined): boolean;
}

/** A name of an option: one of the animations' own, or one it shares with the
 *  transitions', where they are called the same. */
type OptionLabel = Extract<MessageKey, `animationOption.${string}` | `transitionOption.${string}`>;

type Variants = readonly (readonly [variant: string, label: OptionLabel])[];

const FROM_SIDES: Variants = [
    ["bottom", "transitionOption.fromBottom"],
    ["left", "transitionOption.fromLeft"],
    ["right", "transitionOption.fromRight"],
    ["top", "transitionOption.fromTop"],
];
const TO_SIDES: Variants = [
    ["bottom", "animationOption.toBottom"],
    ["left", "animationOption.toLeft"],
    ["right", "animationOption.toRight"],
    ["top", "animationOption.toTop"],
];
/** Round from the bottom, as PowerPoint lists the eight. */
const FROM_ANYWHERE: Variants = [
    ["bottom", "transitionOption.fromBottom"],
    ["bottomLeft", "transitionOption.fromBottomLeft"],
    ["left", "transitionOption.fromLeft"],
    ["topLeft", "transitionOption.fromTopLeft"],
    ["top", "transitionOption.fromTop"],
    ["topRight", "transitionOption.fromTopRight"],
    ["right", "transitionOption.fromRight"],
    ["bottomRight", "transitionOption.fromBottomRight"],
];
const TO_ANYWHERE: Variants = [
    ["bottom", "animationOption.toBottom"],
    ["bottomLeft", "animationOption.toBottomLeft"],
    ["left", "animationOption.toLeft"],
    ["topLeft", "animationOption.toTopLeft"],
    ["top", "animationOption.toTop"],
    ["topRight", "animationOption.toTopRight"],
    ["right", "animationOption.toRight"],
    ["bottomRight", "animationOption.toBottomRight"],
];
const LAID: Variants = [
    ["horizontal", "transitionOption.horizontal"],
    ["vertical", "transitionOption.vertical"],
];
const IN_OR_OUT: Variants = [
    ["in", "animationOption.inward"],
    ["out", "animationOption.outward"],
];
const WAYS: Variants = [
    ["down", "animationOption.down"],
    ["left", "transitionOption.left"],
    ["right", "transitionOption.right"],
    ["up", "animationOption.up"],
];
/** An entrance's and its exit's alike. */
const EITHER: Readonly<Record<string, Variants>> = {
    blinds: LAID,
    randomBars: LAID,
    basicSwivel: LAID,
    box: IN_OR_OUT,
    circle: IN_OR_OUT,
    diamond: IN_OR_OUT,
    plus: IN_OR_OUT,
    checkerboard: [
        ["across", "animationOption.across"],
        ["down", "animationOption.down"],
    ],
    split: [
        ["horizontalIn", "transitionOption.horizontalIn"],
        ["horizontalOut", "transitionOption.horizontalOut"],
        ["verticalIn", "transitionOption.verticalIn"],
        ["verticalOut", "transitionOption.verticalOut"],
    ],
    strips: [
        ["leftDown", "animationOption.leftDown"],
        ["leftUp", "animationOption.leftUp"],
        ["rightDown", "animationOption.rightDown"],
        ["rightUp", "animationOption.rightUp"],
    ],
    wheel: [
        ["spokes1", "animationOption.spokes1"],
        ["spokes2", "animationOption.spokes2"],
        ["spokes3", "animationOption.spokes3"],
        ["spokes4", "animationOption.spokes4"],
        ["spokes8", "animationOption.spokes8"],
    ],
    wipe: FROM_SIDES,
    float: [
        ["up", "animationOption.floatUp"],
        ["down", "animationOption.floatDown"],
    ],
    zoom: [
        ["objectCenter", "animationOption.objectCenter"],
        ["slideCenter", "animationOption.slideCenter"],
    ],
};

/** The options of each preset that has some and one thing to choose. */
const OPTIONS: Readonly<Record<GalleryClass, Readonly<Record<string, Variants>>>> = {
    entrance: {
        ...EITHER,
        fly: FROM_ANYWHERE,
        crawl: FROM_ANYWHERE,
        peek: FROM_SIDES,
        stretch: [["across", "animationOption.across"], ...FROM_SIDES],
        basicZoom: [
            ["in", "animationOption.zoomIn"],
            ["inCenter", "animationOption.zoomInFromCenter"],
            ["inSlightly", "animationOption.zoomInSlightly"],
            ["out", "animationOption.zoomOut"],
            ["outBottom", "animationOption.zoomOutFromBottom"],
            ["outSlightly", "animationOption.zoomOutSlightly"],
        ],
    },
    exit: {
        ...EITHER,
        fly: TO_ANYWHERE,
        crawl: TO_ANYWHERE,
        peek: TO_SIDES,
        stretch: [["across", "animationOption.across"], ...TO_SIDES],
        basicZoom: [
            ["out", "animationOption.zoomOut"],
            ["outCenter", "animationOption.zoomOutToCenter"],
            ["outSlightly", "animationOption.zoomOutSlightly"],
            ["in", "animationOption.zoomIn"],
            ["inBottom", "animationOption.zoomInToBottom"],
            ["inSlightly", "animationOption.zoomInSlightly"],
        ],
    },
    emphasis: {
        transparency: [
            ["percent25", "animationOption.percent25"],
            ["percent50", "animationOption.percent50"],
            ["percent75", "animationOption.percent75"],
            ["percent100", "animationOption.percent100"],
        ],
    },
    path: {
        line: WAYS,
        arc: WAYS,
        turn: [
            ["down", "animationOption.turnDown"],
            ["downRight", "animationOption.turnDownRight"],
            ["up", "animationOption.turnUp"],
            ["upRight", "animationOption.turnUpRight"],
        ],
    },
};

/** The emphases with two things to choose, a variant naming one of each: how
 *  much, then which way. The first of each is what the preset starts with. */
const PAIRED: Readonly<Record<string, { readonly amounts: Variants; readonly ways: Variants }>> = {
    growShrink: {
        amounts: [
            ["tiny", "animationOption.tiny"],
            ["smaller", "animationOption.smaller"],
            ["larger", "animationOption.larger"],
            ["huge", "animationOption.huge"],
        ],
        ways: [
            ["Horizontal", "transitionOption.horizontal"],
            ["Vertical", "transitionOption.vertical"],
            ["", "animationOption.both"],
        ],
    },
    spin: {
        amounts: [
            ["quarter", "animationOption.quarterSpin"],
            ["half", "animationOption.halfSpin"],
            ["full", "animationOption.fullSpin"],
            ["twice", "animationOption.twoSpins"],
        ],
        ways: [
            ["Clockwise", "transitionOption.clockwise"],
            ["Counterclockwise", "transitionOption.counterclockwise"],
        ],
    },
};
const PAIRED_FIRST: Readonly<Record<string, readonly [amount: string, way: string]>> = {
    growShrink: ["larger", ""],
    spin: ["full", "Clockwise"],
};

/** The options of `preset`, in groups of which one each is picked: none for an
 *  animation that comes one way. */
export function optionsOf(preset: Pick<AnimationPreset, "class" | "key">): readonly (readonly AnimationOption[])[] {
    const paired = preset.class === "emphasis" ? PAIRED[preset.key] : undefined;
    if (paired) {
        const first = PAIRED_FIRST[preset.key]!;
        const parts = (variant: string | undefined): readonly [string, string] | null => {
            const amount = paired.amounts.find(([name]) => variant?.startsWith(name))?.[0];
            return variant === undefined || amount === undefined ? null : [amount, variant.slice(amount.length)];
        };
        return [
            paired.ways.map(([way, label]) => ({
                label,
                pick: (variant) => (parts(variant) ?? first)[0] + way,
                is: (variant) => parts(variant)?.[1] === way,
            })),
            paired.amounts.map(([amount, label]) => ({
                label,
                pick: (variant) => amount + (parts(variant) ?? first)[1],
                is: (variant) => parts(variant)?.[0] === amount,
            })),
        ];
    }
    const options = OPTIONS[preset.class as GalleryClass]?.[preset.key];
    if (!options) return [];
    return [options.map(([name, label]) => ({ label, pick: () => name, is: (variant) => variant === name }))];
}
