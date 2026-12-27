// The value of its own an animation's effect is set to, as Effect Options has it:
// Font's typeface, how far Spin turns. The steps PowerPoint names, and what each
// makes of the value there is.
import type { Animation, AnimationCommand, AnimationFontStyle, AnimationParameter } from "@docmentis/udoc-wasm";
import type { MessageKey } from "./i18n/index.js";

/** Another value in place of `given`, which keeps what it doesn't change. */
export type ParameterChange = (given: AnimationParameter) => AnimationParameter;

/** One thing to choose of a value, by name. */
export interface ParameterOption {
    readonly label: MessageKey;
    /** Whether `given` is it. */
    is(given: AnimationParameter): boolean;
    readonly change: ParameterChange;
}

/** A value that is a number: how much, in the steps PowerPoint names or one typed,
 *  and for some which way. */
export interface ParameterAmount {
    /** The ways it goes, of which one is picked. */
    readonly ways: readonly ParameterOption[];
    readonly steps: readonly ParameterOption[];
    readonly unit: "%" | "°";
    readonly min: number;
    readonly max: number;
    /** The number `given` is, null where it is no one number. */
    read(given: AnimationParameter): number | null;
    write(given: AnimationParameter, amount: number): AnimationParameter;
}

/** What Font Style's three rows turn on and off. */
export const FONT_STYLES = ["bold", "italic", "underline"] as const satisfies readonly (keyof AnimationFontStyle)[];

/** `part` of one in percent, without what arithmetic adds to it. */
const percent = (part: number): number => Math.round(part * 1e4) / 100;

type Steps = readonly (readonly [amount: number, label: MessageKey])[];

/** The sizes PowerPoint names, in percent. */
const SIZES: Steps = [
    [25, "animationOption.tiny"],
    [50, "animationOption.smaller"],
    [150, "animationOption.larger"],
    [400, "animationOption.huge"],
];

/** The least and most a size is, in percent. */
const SIZE_RANGE = { min: 1, max: 1000 } as const;

/** An amount from what it reads and writes, and the steps it has. */
function amountOf(
    steps: Steps,
    amount: Omit<ParameterAmount, "ways" | "steps"> & Partial<Pick<ParameterAmount, "ways">>,
): ParameterAmount {
    return {
        ways: [],
        ...amount,
        steps: steps.map(([step, label]) => ({
            label,
            is: (given) => amount.read(given) === step,
            change: (given) => amount.write(given, step),
        })),
    };
}

const FONT_SIZE = amountOf(SIZES, {
    unit: "%",
    ...SIZE_RANGE,
    read: (given) => ("fontSize" in given ? percent(given.fontSize) : null),
    write: (_, amount) => ({ fontSize: amount / 100 }),
});

/** How large `given` is, its two sizes where they differ, and which of them it
 *  changes: both, where neither is left at the target's own. */
function scaleOf(given: AnimationParameter): { sizes: readonly number[]; width: boolean; height: boolean } {
    const { width, height } = "scale" in given ? given.scale : { width: 1, height: 1 };
    const both = (width === 1) === (height === 1);
    const sizes = both ? [width, height] : [width === 1 ? height : width];
    return { sizes, width: both || width !== 1, height: both || height !== 1 };
}

/** A size of `amount`, of the width, the height or both. */
const scaled = (amount: number, width: boolean, height: boolean): AnimationParameter => ({
    scale: { width: width ? amount : 1, height: height ? amount : 1 },
});

/** The way of Grow/Shrink called `label`, which changes the width, the height or
 *  both. */
const scaleWay = (label: MessageKey, width: boolean, height: boolean): ParameterOption => ({
    label,
    is: (given) => {
        const now = scaleOf(given);
        return now.width === width && now.height === height;
    },
    change: (given) => scaled(scaleOf(given).sizes[0]!, width, height),
});

const SCALE = amountOf(SIZES, {
    unit: "%",
    ...SIZE_RANGE,
    ways: [
        scaleWay("transitionOption.horizontal", true, false),
        scaleWay("transitionOption.vertical", false, true),
        scaleWay("animationOption.both", true, true),
    ],
    read: (given) => {
        const [size, other = size] = scaleOf(given).sizes;
        return size === other ? percent(size!) : null;
    },
    write: (given, amount) => {
        const { width, height } = scaleOf(given);
        return scaled(amount / 100, width, height);
    },
});

const degrees = (given: AnimationParameter): number => ("rotation" in given ? given.rotation : 0);

/** The way of Spin called `label`, clockwise or not. */
const spinWay = (label: MessageKey, clockwise: boolean): ParameterOption => ({
    label,
    is: (given) => degrees(given) >= 0 === clockwise,
    change: (given) => ({ rotation: Math.abs(degrees(given)) * (clockwise ? 1 : -1) }),
});

const ROTATION = amountOf(
    [
        [90, "animationOption.quarterSpin"],
        [180, "animationOption.halfSpin"],
        [360, "animationOption.fullSpin"],
        [720, "animationOption.twoSpins"],
    ],
    {
        unit: "°",
        min: 1,
        max: 3600,
        ways: [spinWay("transitionOption.clockwise", true), spinWay("transitionOption.counterclockwise", false)],
        read: (given) => Math.abs(degrees(given)),
        write: (given, amount) => ({ rotation: degrees(given) < 0 ? -amount : amount }),
    },
);

const TRANSPARENCY = amountOf(
    [
        [25, "animationOption.percent25"],
        [50, "animationOption.percent50"],
        [75, "animationOption.percent75"],
        [100, "animationOption.percent100"],
    ],
    {
        unit: "%",
        min: 0,
        max: 100,
        read: (given) => ("transparency" in given ? percent(given.transparency) : null),
        write: (_, amount) => ({ transparency: amount / 100 }),
    },
);

/** The number `given` is, for one that is no font and no style. */
export function amountIn(given: AnimationParameter): ParameterAmount | null {
    if ("fontSize" in given) return FONT_SIZE;
    if ("scale" in given) return SCALE;
    if ("rotation" in given) return ROTATION;
    return "transparency" in given ? TRANSPARENCY : null;
}

/** The value each of `animations` is set to, where all have one of one kind: else
 *  none, for there is nothing to choose for them all. */
export function parametersOf(animations: readonly Animation[]): readonly AnimationParameter[] {
    const values = animations.flatMap(({ parameter }) => parameter ?? []);
    const kinds = new Set(values.map((value) => Object.keys(value)[0]));
    return values.length === animations.length && kinds.size === 1 ? values : [];
}

/** The edits that `change` the value each of `animations` is set to: one, but where
 *  they differ in what it keeps. */
export function parameterCommands(animations: readonly Animation[], change: ParameterChange): AnimationCommand[] {
    const sets = new Map<string, { ids: string[]; patch: { parameter: AnimationParameter } }>();
    for (const { id, parameter: given } of animations) {
        if (!given) continue;
        const parameter = change(given);
        const key = JSON.stringify(parameter);
        const set = sets.get(key) ?? { ids: [], patch: { parameter } };
        set.ids.push(id);
        sets.set(key, set);
    }
    return [...sets.values()].map((set) => ({ patchAnimations: set }));
}
