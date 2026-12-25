// What PowerPoint's gallery calls the animations and their options, where the
// engine calls them otherwise, and the clicks a slide's animations play at: what
// the agent's tools and the editor's Animation tab both say of them. Which
// animations there are is the engine's to tell, `presentation.animationPresets`.
import type { Animation, AnimationId, AnimationPreset } from "@docmentis/udoc-wasm";

/** The entrances PowerPoint calls otherwise than the engine. */
const ENTRANCE_NAMES = {
    fly: "flyIn",
    crawl: "crawlIn",
    dissolve: "dissolveIn",
    peek: "peekIn",
    spiral: "spiralIn",
    floating: "float",
    float: "floatIn",
    thinLine: "thread",
};

/** The exits, which the engine calls as their entrances. */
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
};

const EMPHASIS_NAMES = {
    font: "changeFont",
    fontSize: "changeFontSize",
    fontStyle: "changeFontStyle",
    verticalGrow: "verticalHighlight",
};

const PATH_NAMES = { line: "lines", arc: "arcs", turn: "turns" };

const NAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    entrance: ENTRANCE_NAMES,
    emphasis: EMPHASIS_NAMES,
    exit: EXIT_NAMES,
    path: PATH_NAMES,
};

/** What PowerPoint calls `preset`, in camel case, such as `flyIn`: a name of its own in its class. */
export function animationName(preset: Pick<AnimationPreset, "class" | "key">): string {
    return NAMES[preset.class]?.[preset.key] ?? preset.key;
}

/** The entrances and exits whose variants are the sides they come from or go to. */
const SIDED: ReadonlySet<string> = new Set(["fly", "crawl", "peek", "stretch", "wipe"]);
const SIDE = /^(top|bottom|left|right)(Left|Right)?$/u;

/**
 * What PowerPoint calls the option of `preset` that is its variant `variant`,
 * in camel case: an entrance's side `fromBottom` and an exit's `toBottom`, but
 * a wipe's, which wipes from the same side either way.
 */
export function animationOptionName(preset: Pick<AnimationPreset, "class" | "key">, variant: string): string {
    const sided = (preset.class === "entrance" || preset.class === "exit") && SIDED.has(preset.key);
    if (!sided || !SIDE.test(variant)) return variant;
    const way = preset.class === "exit" && preset.key !== "wipe" ? "to" : "from";
    return `${way}${variant[0]!.toUpperCase()}${variant.slice(1)}`;
}

/** The click each animation plays at, counted in its own sequence: the slide's, 0
 *  for one before the first, or that of the shape whose click plays it, whose
 *  first plays at 1 whatever it starts on. */
export function clickNumbers(list: readonly Animation[]): ReadonlyMap<AnimationId, number> {
    const clicks = new Map<string | undefined, number>();
    return new Map(
        list.map(({ id, trigger, start }) => {
            const before = clicks.get(trigger);
            const starts = start === "onClick" || (trigger !== undefined && before === undefined);
            const click = (before ?? 0) + (starts ? 1 : 0);
            clicks.set(trigger, click);
            return [id, click];
        }),
    );
}
