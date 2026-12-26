// The Animation tab's animation controls: Animation, the gallery of what is
// played, Effect Options, Start, Duration and Delay, on the animations picked in the
// Animation Pane or by their marks on the slide, or else on all those of the shapes
// selected; and Add Animation, one more on those shapes. Then the pane itself, and
// its toggle.
import type {
    Animation,
    AnimationCommand,
    AnimationId,
    AnimationPatch,
    AnimationPreset,
    AnimationStart,
    AnimationTextBuild,
    Path,
} from "@docmentis/udoc-wasm";
import {
    allowsEdit,
    buildPaintPanel,
    displayToActivePaint,
    ICON_DELETE,
    ICON_PALETTE,
    paintSwatch,
} from "@docmentis/udoc-ui/internal";
import type {
    CommandContext,
    CommandDef,
    ExtensionPanel,
    MenuItem,
    Message,
    RibbonControl,
    RibbonControlEnv,
    UIState,
} from "@docmentis/udoc-ui/internal";
import {
    actedAnimations,
    agreed,
    agreedTextBuild,
    ANIMATION_DELAY_RANGE,
    ANIMATION_DURATION_RANGE,
    ANIMATION_REPEATS,
    ANIMATION_TEXT_BUILDS,
    drawnFor,
    optionCommands,
    pickCommand,
    picksParagraphs,
    reorderCommand,
    reverseCommands,
    shownColor,
    shownPreset,
    takesTime,
} from "./animation-edits.js";
import type { GalleryMenu } from "./animation-edits.js";
import { ANIMATION_GALLERY, CUSTOM_PATH, galleryPresetOf, optionsOf } from "./animation-gallery.js";
import type { GalleryPreset, GallerySection } from "./animation-gallery.js";
import { ANIMATION_CLASS_ICONS, createAnimationPane } from "./components/AnimationPane.js";
import { createSecondsField } from "./components/SecondsField.js";
import type { EditHost } from "./edit-client.js";
import { editedAnimations } from "./edited-animations.js";
import type { MessageKey } from "./i18n/index.js";
import {
    ICON_ADD_ANIMATION,
    ICON_ANIMATION_DELAY,
    ICON_ANIMATION_PANE,
    ICON_ANIMATION_REPEAT,
    ICON_ANIMATION_START,
    ICON_ANIMATION_TRIGGER,
    ICON_DURATION,
    ICON_EFFECT_OPTIONS,
    ICON_TAB_ANIMATION,
} from "./icons.js";
import { editAction } from "./menu-action.js";
import { mapThemeColors, paintToDrawingColor } from "./paint.js";
import type { DrawnKind } from "./path-drawing.js";
import type { SlideAnimations } from "./slide-animations.js";
import { whenSlides } from "./slide-commands.js";
import { editState, editStateOf, updateEditState } from "./state.js";
import type { EditState } from "./state.js";
import type { EditTools } from "./tools.js";

const STARTS: readonly AnimationStart[] = ["onClick", "withPrevious", "afterPrevious"];

const DRAWN: readonly DrawnKind[] = ["line", "curve", "freeform"];

const TEXT_BUILDS = ["asOneObject", "allAtOnce", "byParagraph"] as const;

/** The animations the controls act on in `state`. */
function acted(state: EditState): readonly Animation[] {
    return actedAnimations(state.slideAnimations, state.pickedAnimations);
}

/** Run `commands` on the slide in hand, all one undo step, those they are of going
 *  along `path`, where one is given, and say the animations made or changed. */
async function edit(
    host: EditHost,
    commands: readonly AnimationCommand[],
    path?: Path,
): Promise<readonly AnimationId[]> {
    const shown = editState(host.store.getState()).slideAnimations;
    if (!shown || commands.length === 0) return [];
    let edited: readonly AnimationId[] = [];
    await host.commit(async () => {
        const { outcomes, layout } = await host.edit.editAnimations(shown.slide, commands, path);
        edited = [...new Set(outcomes.flatMap(editedAnimations))];
        return layout;
    });
    return edited;
}

/** Play the animations `ids` of the slide in hand once, where it is the one shown.
 *  Played unasked, so not to a reader who asked for less motion: Preview is there
 *  to press. */
function play(host: EditHost, ids: readonly AnimationId[]): void {
    const state = host.store.getState();
    const still = globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || ids.length === 0 || editState(state).slideAnimations?.index !== state.pageIndex) return;
    host.store.dispatch({ type: "PREVIEW_ANIMATIONS", animations: ids });
}

/** Animate the shapes selected with `preset`, along `path` where one is given,
 *  beside the animations they have: the first of them on a click, the others with
 *  it. They are picked, and played once. */
export async function addAnimation(host: EditHost, preset: AnimationPreset, path?: Path): Promise<void> {
    const shapes = editState(host.store.getState()).slideAnimations?.selected ?? [];
    if (shapes.length === 0) return;
    const made = await edit(host, [{ createAnimations: { shapes: [...shapes], preset, start: "onClick" } }], path);
    if (made.length === 0) return;
    updateEditState(host.store, { pickedAnimations: made });
    play(host, made);
}

/** Have the animations picked play `preset`, along `path` where one is given, or,
 *  with none picked, the shapes selected play it alone, and play them once. Null
 *  takes them away. */
export async function pickAnimation(host: EditHost, preset: AnimationPreset | null, path?: Path): Promise<void> {
    if (!preset) return deleteAnimations(host);
    const { slideAnimations: shown, pickedAnimations: picked } = editState(host.store.getState());
    if (!shown) return;
    const command = pickCommand(shown, picked, preset);
    const set = await edit(host, [command], path);
    // One of text alone and back takes a background off its text's list, and
    // puts another on.
    if ("setAnimationPreset" in command) {
        const stay = command.setAnimationPreset.ids.filter((id) => !set.includes(id));
        updateEditState(host.store, { pickedAnimations: [...stay, ...set] });
    }
    play(host, set);
}

/** Run `commands`, which give the animations acted on an option, and play them
 *  once. */
export async function pickAnimationOption(host: EditHost, commands: readonly AnimationCommand[]): Promise<void> {
    await edit(host, commands);
    play(
        host,
        commands.flatMap((command) => {
            if ("setAnimationPreset" in command) return command.setAnimationPreset.ids;
            return "patchAnimations" in command ? command.patchAnimations.ids : [];
        }),
    );
}

/** Have what a pick of `menu` acts on go along `path`, one drawn for it. */
export async function drawnAnimation(host: EditHost, menu: GalleryMenu, path: Path): Promise<void> {
    const preset = { class: CUSTOM_PATH.class, key: CUSTOM_PATH.key };
    await (menu === "addAnimation" ? addAnimation(host, preset, path) : pickAnimation(host, preset, path));
}

/** Have the animations `ids` of the slide in hand go along `path`, and play them
 *  once. Says whether they do. */
export async function setMotionPath(host: EditHost, ids: readonly AnimationId[], path: Path): Promise<boolean> {
    const set = await edit(host, [{ patchAnimations: { ids: [...ids], patch: { path } } }]);
    play(host, set);
    return set.length > 0;
}

/** Have the texts the animations acted on build play as `build` says, and play
 *  them once. What was picked of them is what builds them now. */
export async function buildAnimationText(host: EditHost, build: AnimationTextBuild): Promise<void> {
    const state = editState(host.store.getState());
    const ids = acted(state).flatMap(({ id, textBuild }) => (textBuild === undefined ? [] : id));
    if (ids.length === 0) return;
    const built = await edit(host, [{ setAnimationTextBuild: { ids, build } }]);
    if (built.length === 0) return;
    const picked = state.pickedAnimations;
    if (picked.length > 0) {
        updateEditState(host.store, { pickedAnimations: [...picked.filter((id) => !ids.includes(id)), ...built] });
    }
    play(host, built);
}

/** Have a click on the shape `trigger` play the animations acted on, or, for null,
 *  the slide show as it moves on. */
export async function setAnimationTrigger(host: EditHost, trigger: string | null): Promise<void> {
    const ids = acted(editState(host.store.getState())).map(({ id }) => id);
    if (ids.length > 0) await edit(host, [{ setAnimationTrigger: { ids, ...(trigger !== null && { trigger }) } }]);
}

/** Write `patch` in the animations acted on. */
export async function patchAnimations(host: EditHost, patch: AnimationPatch): Promise<void> {
    const ids = acted(editState(host.store.getState())).map(({ id }) => id);
    if (ids.length > 0) await edit(host, [{ patchAnimations: { ids, patch } }]);
}

/** Take away the animations acted on, or all the slide's where they aren't edited
 *  one by one. */
export async function deleteAnimations(host: EditHost): Promise<void> {
    const state = editState(host.store.getState());
    const gone = state.slideAnimations?.editable === false ? state.slideAnimations.list : acted(state);
    if (gone.length > 0) await edit(host, [{ deleteAnimations: { ids: gone.map(({ id }) => id) } }]);
}

/** Whether there are animations to act on, over a deck's slides. */
function whenActed(c: CommandContext): boolean {
    return whenSlides(c) && acted(editStateOf(c)).length > 0;
}

/** Whether shapes are selected that can be animated. */
function whenAnimatable(c: CommandContext): boolean {
    const shown = editStateOf(c).slideAnimations;
    return (
        whenSlides(c) &&
        shown !== null &&
        shown.editable &&
        shown.selected.length > 0 &&
        allowsEdit(c.selection, "animation.createAnimations")
    );
}

/** Whether there are animations or shapes to pick an animation for. */
function whenPickable(c: CommandContext): boolean {
    return whenActed(c) || whenAnimatable(c);
}

/** Whether what `kind` acts on can play `preset`. */
function plays({ slideAnimations: shown, pickedAnimations: picked }: EditState, kind: GalleryMenu, name: string) {
    if (!shown || shown.unplayable.includes(name)) return false;
    return kind === "addAnimation" || !shown.recoloring.includes(name) || !picksParagraphs(shown, picked);
}

/** The gallery as the menu of `kind`: a fly-out per class, of the animations
 *  PowerPoint's own shows, then every one of the class under its headings, the ways
 *  of drawing a path ahead of those there are. What
 *  the animations acted on play is marked, for a pick to change. */
function galleryMenu(kind: GalleryMenu): MenuItem<MessageKey>[] {
    const enabledWhen = kind === "pickAnimation" ? whenPickable : whenAnimatable;
    const marked = (presets: readonly GalleryPreset[]): Pick<MenuItem<MessageKey>, "activeWhen"> => {
        if (kind === "addAnimation") return {};
        return {
            activeWhen(c) {
                const { slideAnimations, pickedAnimations } = editStateOf(c);
                const played = shownPreset(slideAnimations, pickedAnimations);
                const preset = played ? galleryPresetOf(played) : null;
                return preset !== null && presets.includes(preset);
            },
        };
    };
    const row = (preset: GalleryPreset): MenuItem<MessageKey> => ({
        action: editAction({ kind, preset: { class: preset.class, key: preset.key } }),
        label: preset.label,
        enabledWhen: (c) => enabledWhen(c) && plays(editStateOf(c), kind, `${preset.class}.${preset.key}`),
        ...marked([preset]),
    });
    const drawn: MenuItem<MessageKey> = {
        submenu: DRAWN.map((draw) => ({
            action: editAction({ kind: "drawMotionPath", menu: kind, draw }),
            label: `animationPath.${draw}`,
            enabledWhen(c) {
                const state = editStateOf(c);
                const name = `${CUSTOM_PATH.class}.${CUSTOM_PATH.key}`;
                const from = drawnFor(state.slideAnimations, state.pickedAnimations, kind);
                return enabledWhen(c) && from !== null && plays(state, kind, name);
            },
        })),
        label: CUSTOM_PATH.label,
        enabledWhen,
        ...marked([CUSTOM_PATH]),
    };
    const presetsOf = (section: GallerySection): GalleryPreset[] => [
        ...section.groups.flatMap((group) => group.presets),
        ...(section.class === "path" ? [CUSTOM_PATH] : []),
    ];
    return ANIMATION_GALLERY.map((section) => ({
        submenu: [
            ...(section.class === "path" ? [drawn] : []),
            ...section.first.map((preset, index) => ({
                ...row(preset),
                separatorBefore: section.class === "path" && index === 0,
            })),
            ...section.groups.map((group, index) => ({
                submenu: group.presets.map(row),
                label: group.label,
                enabledWhen,
                separatorBefore: index === 0,
                ...marked(group.presets),
            })),
        ],
        label: section.label,
        icon: ANIMATION_CLASS_ICONS[section.class],
        enabledWhen,
        ...marked(presetsOf(section)),
    }));
}

/** The Animation menu: None, then the gallery, as the Transition menu has its
 *  own. */
const ANIMATION_MENU: readonly MenuItem<MessageKey>[] = [
    {
        action: editAction({ kind: "pickAnimation", preset: null }),
        label: "animation.none",
        enabledWhen: whenPickable,
        activeWhen: (c) => !whenActed(c),
    },
    ...galleryMenu("pickAnimation").map((item, index) => ({ ...item, separatorBefore: index === 0 })),
];

const ADD_ANIMATION_MENU: readonly MenuItem<MessageKey>[] = galleryMenu("addAnimation");

/** The Effect Options menu, for the animations acted on in `state`: the color they
 *  bring, where each brings one, the ways their preset comes, where they share one
 *  and it has some, their motion paths the other way, where each has one, how a
 *  text plays them, where one does, and how often they play. */
function animationOptionsMenu(state: UIState): MenuItem<MessageKey>[] {
    const animations = acted(editState(state));
    const shared = agreed(animations, ({ preset }) => (preset ? { class: preset.class, key: preset.key } : null));
    const groups = shared ? optionsOf(shared) : [];
    const build = agreedTextBuild(animations);
    const builds = animations.some(({ textBuild }) => textBuild !== undefined) ? TEXT_BUILDS : [];
    const colors = colorRows(state, animations);
    const reversed = reverseCommands(animations);
    const paths: MenuItem<MessageKey>[] =
        reversed.length === 0
            ? []
            : [
                  {
                      action: editAction({ kind: "pickAnimationOption", commands: reversed }),
                      label: "animationOptions.reversePath",
                      enabledWhen: whenActed,
                      separatorBefore: groups.length > 0,
                  },
              ];
    return [
        ...colors,
        ...groups.flatMap((options, group) =>
            options.map((option, index) => ({
                action: editAction({ kind: "pickAnimationOption", commands: optionCommands(animations, option) }),
                label: option.label,
                enabledWhen: whenActed,
                activeWhen: () => animations.every(({ preset }) => option.is(preset?.variant)),
                separatorBefore: colors.length + group > 0 && index === 0,
            })),
        ),
        ...paths,
        ...builds.map((kind, index) => ({
            action: editAction({ kind: "buildAnimationText", build: ANIMATION_TEXT_BUILDS[kind] }),
            label: `animationOptions.${kind}` as const,
            enabledWhen: whenActed,
            activeWhen: () => build === kind,
            separatorBefore: colors.length + groups.length + paths.length > 0 && index === 0,
        })),
        {
            submenu: ANIMATION_REPEATS.map((repeats, index) => ({
                action: editAction({ kind: "patchAnimations", patch: { repeats } }),
                label: repeatLabel(repeats),
                enabledWhen: whenActed,
                activeWhen: () =>
                    JSON.stringify(agreed(animations, (animation) => animation.repeats)) === JSON.stringify(repeats),
                separatorBefore:
                    index > 0 && typeof repeats === "string" && typeof ANIMATION_REPEATS[index - 1] !== "string",
            })),
            label: "animationOptions.repeat",
            icon: ICON_ANIMATION_REPEAT,
            enabledWhen: whenActed,
            separatorBefore: colors.length + groups.length + paths.length + builds.length > 0,
        },
    ];
}

/** The row of the color `animations`, those acted on in `state`, bring, its
 *  fly-out the palette they take another from; none where one brings none. */
function colorRows(state: UIState, animations: readonly Animation[]): MenuItem<MessageKey>[] {
    const { slideAnimations, themePalette } = editState(state);
    const display = shownColor(slideAnimations, animations);
    if (!display) return [];
    const ids = animations.map(({ id }) => id);
    const row: MenuItem<MessageKey> = {
        panel: (el, host) =>
            buildPaintPanel(el, {
                i18n: host.i18n,
                variant: "fill",
                theme: mapThemeColors(themePalette),
                recent: host.recentColors?.recentPaint.fill ?? [],
                active: displayToActivePaint(display),
                stroke: null,
                none: false,
                onPick: (paint) => {
                    const color = paintToDrawingColor(paint);
                    if (paint.kind === "none" || !color) return;
                    host.recentColors?.pushRecent("fill", paint.hex);
                    const commands = [{ patchAnimations: { ids, patch: { color } } }];
                    host.action(editAction({ kind: "pickAnimationOption", commands }));
                    host.close();
                },
            }),
        label: "animationOptions.color",
        icon: paintSwatch(ICON_PALETTE, display),
        enabledWhen: whenActed,
    };
    return [row];
}

/** What playing `repeats` often is called. */
function repeatLabel(repeats: Animation["repeats"]): Message<MessageKey> {
    if (typeof repeats === "string") return `animationRepeat.${repeats}`;
    return repeats.times === 1 ? "animationRepeat.once" : ["animationRepeat.times", { times: repeats.times }];
}

/** The rows of what an animation starts on, the one of those acted on marked. */
const START_ROWS: readonly MenuItem<MessageKey>[] = STARTS.map((start) => ({
    action: editAction({ kind: "patchAnimations", patch: { start } }),
    label: `animationStart.${start}`,
    enabledWhen: whenActed,
    activeWhen: (c) => agreed(acted(editStateOf(c)), (animation) => animation.start) === start,
}));

/** The rows of what plays the animations acted on in `state`: what they start on,
 *  and the shape whose click does, if one's does. */
function startMenu(state: UIState): MenuItem<MessageKey>[] {
    const { slideAnimations } = editState(state);
    const trigger = agreed(acted(editState(state)), (animation) => animation.trigger ?? null);
    const row = (shape: string | null, label: Message<MessageKey>, separatorBefore = false): MenuItem<MessageKey> => ({
        action: editAction({ kind: "setAnimationTrigger", trigger: shape }),
        label,
        enabledWhen: whenActed,
        activeWhen: () => trigger === shape,
        separatorBefore,
    });
    return [
        ...START_ROWS,
        {
            submenu: [
                row(null, "animationTrigger.none"),
                ...(slideAnimations?.shapes ?? []).map(({ id, name }, index) =>
                    row(id, ["animationPane.onClickOf", { shape: name }], index === 0),
                ),
            ],
            label: "animationTrigger.trigger",
            icon: ICON_ANIMATION_TRIGGER,
            enabledWhen: whenActed,
            activeWhen: () => typeof trigger === "string",
            separatorBefore: true,
        },
    ];
}

/** The menu of a row of the pane: what plays its animation, and Remove. */
const animationMenu = (state: UIState): MenuItem<MessageKey>[] => [
    ...startMenu(state),
    {
        action: editAction({ kind: "deleteAnimations" }),
        label: "animationPane.remove",
        icon: ICON_DELETE,
        enabledWhen: whenActed,
        separatorBefore: true,
    },
];

/** Which time of an animation a field sets. */
interface TimeField {
    readonly id: "animationDuration" | "animationDelay";
    readonly icon: string;
    readonly range: { readonly min: number; readonly max: number };
    /** What `animation` says, null for none. */
    read(animation: Animation): number | null;
    patch(milliseconds: number): AnimationPatch;
}

const DURATION: TimeField = {
    id: "animationDuration",
    icon: ICON_DURATION,
    range: ANIMATION_DURATION_RANGE,
    read: (animation) => (takesTime(animation) ? (animation.duration ?? null) : null),
    patch: (duration) => ({ duration }),
};

const DELAY: TimeField = {
    id: "animationDelay",
    icon: ICON_ANIMATION_DELAY,
    range: ANIMATION_DELAY_RANGE,
    read: (animation) => animation.delay,
    patch: (delay) => ({ delay }),
};

/** A field of the ribbon holding a time of the animations acted on, empty where
 *  they differ. What is typed is written on Enter, or once it is left, and Escape
 *  drops it. */
function timeControl(env: RibbonControlEnv, tools: EditTools, time: TimeField): RibbonControl {
    const el = document.createElement("div");
    el.className = "udoc-animation-time";
    el.title = env.label;
    const icon = document.createElement("span");
    icon.className = "udoc-animation-time__icon";
    icon.innerHTML = time.icon;
    const label = document.createElement("span");
    label.textContent = env.label;
    const field = createSecondsField(env.label, tools.i18n.locale, time.range);
    const { input } = field;
    input.dataset.command = time.id;
    el.append(icon, label, field.el);
    input.addEventListener("focus", () => input.select());
    input.addEventListener("change", () => {
        const milliseconds = field.read();
        if (milliseconds !== null) void patchAnimations(tools.host, time.patch(milliseconds));
    });
    input.addEventListener("keydown", (e) => {
        // A key pressed here is its own: an arrow steps the number, not the
        // ribbon's focus or the slide.
        if (e.key !== "Tab") e.stopPropagation();
        if (e.key === "Escape") field.revert();
        if (e.key === "Enter" || e.key === "Escape") input.blur();
    });
    return {
        el,
        sync(state) {
            field.show(agreed(acted(editState(state)), (animation) => time.read(animation)) ?? null);
            el.classList.toggle("udoc-animation-time--disabled", input.disabled);
        },
    };
}

/** The Animation tab's animation commands. */
export function animationCommands(
    tools: () => EditTools,
): Record<
    | "animation"
    | "addAnimation"
    | "animationOptions"
    | "animationStart"
    | "animationDuration"
    | "animationDelay"
    | "animationPane",
    CommandDef<MessageKey>
> {
    return {
        animation: {
            id: "animation",
            label: "command.animation",
            icon: ICON_TAB_ANIMATION,
            group: "animation",
            run: { kind: "menu", menu: ANIMATION_MENU },
            enabledWhen: whenPickable,
        },
        addAnimation: {
            id: "addAnimation",
            label: "command.addAnimation",
            icon: ICON_ADD_ANIMATION,
            group: "animation",
            run: { kind: "menu", menu: ADD_ANIMATION_MENU },
            enabledWhen: whenAnimatable,
        },
        animationOptions: {
            id: "animationOptions",
            label: "command.animationOptions",
            icon: ICON_EFFECT_OPTIONS,
            group: "animation",
            run: { kind: "menu", menu: animationOptionsMenu },
            enabledWhen: whenActed,
        },
        // What they start on, on its face where they agree.
        animationStart: {
            id: "animationStart",
            label: "command.animationStart",
            icon: ICON_ANIMATION_START,
            group: "animationTiming",
            run: {
                kind: "menu",
                menu: startMenu,
                current: (state) => {
                    const start = agreed(acted(editState(state)), (animation) => animation.start);
                    return {
                        icon: ICON_ANIMATION_START,
                        label: start ? `animationStart.${start}` : "command.animationStart",
                    };
                },
            },
            enabledWhen: whenActed,
        },
        animationDuration: {
            id: "animationDuration",
            label: "command.animationDuration",
            icon: ICON_DURATION,
            group: "animationTiming",
            run: { kind: "control", create: (env) => timeControl(env, tools(), DURATION) },
            enabledWhen: (c) => whenActed(c) && acted(editStateOf(c)).every(takesTime),
        },
        animationDelay: {
            id: "animationDelay",
            label: "command.animationDelay",
            icon: ICON_ANIMATION_DELAY,
            group: "animationTiming",
            run: { kind: "control", create: (env) => timeControl(env, tools(), DELAY) },
            enabledWhen: whenActed,
        },
        animationPane: {
            id: "animationPane",
            label: "command.animationPane",
            icon: ICON_ANIMATION_PANE,
            group: "animationPane",
            run: {
                kind: "toggle",
                pressed: (state) => state.activePanel === "animation",
                press: (store) => store.dispatch({ type: "TOGGLE_PANEL", panel: "animation" }),
            },
            enabledWhen: whenSlides,
        },
    };
}

/** The Animation Pane, a tab of the right panel. */
export function animationPanel(tools: () => EditTools, animations: () => SlideAnimations | null): ExtensionPanel {
    return {
        id: "animation",
        label: "command.animationPane",
        create() {
            const { host, i18n } = tools();
            return createAnimationPane(i18n, {
                pick: (ids) => animations()?.pick(ids),
                remove: () => void deleteAnimations(host),
                reorder(ids, before) {
                    const list = editState(host.store.getState()).slideAnimations?.list ?? [];
                    const command = reorderCommand(list, ids, before);
                    if (command) void edit(host, [command]);
                },
                openMenu: (x, y) => host.openContextMenu(x, y, animationMenu(host.store.getState())),
            });
        },
    };
}
