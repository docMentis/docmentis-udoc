// The Animation tab's animation controls: Animation, the gallery of what is
// played, Effect Options and Timing, on the animations selected in the Animation
// Panel or by their marks on the slide, or else on all those of the shapes
// selected; and Add Animation, one more on those shapes, or on the shapes of the
// animations selected. Then the panel itself, and its toggle.
import type {
    Animation,
    AnimationCommand,
    AnimationId,
    AnimationPatch,
    AnimationPreset,
    AnimationTextBuild,
    Path,
} from "@docmentis/udoc-wasm";
import {
    allowsEdit,
    buildMenuInto,
    buildPaintPanel,
    commandContext,
    createDropdownButton,
    displayToActivePaint,
    ICON_DELETE,
    ICON_PALETTE,
    ICON_PREVIEW_SLIDE,
    ICON_SECTION_DOWN,
    ICON_SECTION_UP,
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
} from "@docmentis/udoc-ui/internal";
import {
    actedAnimations,
    agreed,
    agreedTextBuild,
    ANIMATION_DELAY,
    ANIMATION_DURATION,
    ANIMATION_REPEATS,
    ANIMATION_STARTS,
    ANIMATION_TEXT_BUILDS,
    drawnFor,
    moveCommand,
    optionCommands,
    pickCommand,
    picksParagraphs,
    reorderCommand,
    reverseCommands,
    shownColor,
    shownPreset,
    takesTime,
    triggersFor,
} from "./animation-edits.js";
import type { AnimationTime, GalleryMenu } from "./animation-edits.js";
import { ANIMATION_GALLERY, CUSTOM_PATH, galleryPresetOf, optionsOf } from "./animation-gallery.js";
import type { GalleryClass, GalleryPreset, GallerySection } from "./animation-gallery.js";
import { repeatLabel, triggerLabel } from "./animation-labels.js";
import { ANIMATION_CLASS_ICONS, createAnimationPanel } from "./components/AnimationPanel.js";
import { secondsRow } from "./components/menu-rows.js";
import type { SecondsRow } from "./components/menu-rows.js";
import type { EditHost } from "./edit-client.js";
import { editedAnimations } from "./edited-animations.js";
import type { I18n, MessageKey } from "./i18n/index.js";
import {
    ICON_ADD_ANIMATION,
    ICON_ANIMATION_DELAY,
    ICON_ANIMATION_PANEL,
    ICON_ANIMATION_REPEAT,
    ICON_ANIMATION_START,
    ICON_ANIMATION_TRIGGER,
    ICON_DURATION,
    ICON_EFFECT_OPTIONS,
    ICON_TAB_ANIMATION,
} from "./icons.js";
import { editAction, runEditMenuAction } from "./menu-action.js";
import type { EditMenuAction } from "./menu-action.js";
import { mapThemeColors, paintToDrawingColor } from "./paint.js";
import type { DrawnKind } from "./path-drawing.js";
import { selectAnimations } from "./slide-animations.js";
import type { SlideAnimations } from "./slide-animations.js";
import { whenSlides } from "./slide-commands.js";
import { editState, editStateOf } from "./state.js";
import type { EditState } from "./state.js";
import type { EditTools } from "./tools.js";
import type { ShownAnimations } from "./worker/protocol.js";

const DRAWN: readonly DrawnKind[] = ["line", "curve", "freeform"];

const TEXT_BUILDS = ["asOneObject", "allAtOnce", "byParagraph"] as const;

/** The animations the controls act on in `state`. */
function acted(state: EditState): readonly Animation[] {
    return actedAnimations(state.slideAnimations);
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

/** Pick the animations `ids`, made or changed on the slide `shown` was, while it is
 *  the one in hand. */
function pickEdited(host: EditHost, shown: ShownAnimations, ids: readonly AnimationId[]): void {
    if (editState(host.store.getState()).slideAnimations?.slide === shown.slide)
        selectAnimations(host.client, shown.slide, ids);
}

/** Play the animations `ids` of the slide in hand once, where it is the one shown. */
function preview(host: EditHost, ids: readonly AnimationId[]): void {
    const state = host.store.getState();
    if (ids.length === 0 || editState(state).slideAnimations?.index !== state.pageIndex) return;
    host.store.dispatch({ type: "PREVIEW_ANIMATIONS", animations: ids });
}

/** {@link preview} those just made or changed. Played unasked, so not to a reader
 *  who asked for less motion: the panel's Play is there to press. */
function play(host: EditHost, ids: readonly AnimationId[]): void {
    if (!globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches) preview(host, ids);
}

/** Play the animations acted on. */
export function playAnimations(host: EditHost): void {
    preview(
        host,
        acted(editState(host.store.getState())).map(({ id }) => id),
    );
}

/** Move the animations acted on `step` places on in their sequence, or back for one
 *  below 0. */
export async function moveAnimations(host: EditHost, step: number): Promise<void> {
    const state = editState(host.store.getState());
    const command = moveCommand(
        state.slideAnimations?.list ?? [],
        acted(state).map(({ id }) => id),
        step,
    );
    if (command) await edit(host, [command]);
}

/** Animate the shapes selected, or those the animations picked play on, with
 *  `preset`, along `path` where one is given, beside the animations they have: the
 *  first of them on a click, the others with it. They are picked, and played once. */
export async function addAnimation(host: EditHost, preset: AnimationPreset, path?: Path): Promise<void> {
    const shown = editState(host.store.getState()).slideAnimations;
    if (!shown || shown.selected.length === 0) return;
    const shapes = [...shown.selected];
    const made = await edit(host, [{ createAnimations: { shapes, preset, start: "onClick" } }], path);
    if (made.length === 0) return;
    pickEdited(host, shown, made);
    play(host, made);
}

/** Have the animations picked play `preset`, along `path` where one is given, or,
 *  with none picked, the shapes selected play it alone, and play them once. Null
 *  takes them away. */
export async function pickAnimation(host: EditHost, preset: AnimationPreset | null, path?: Path): Promise<void> {
    if (!preset) return deleteAnimations(host);
    const { slideAnimations: shown } = editState(host.store.getState());
    if (!shown) return;
    const command = pickCommand(shown, preset);
    const set = await edit(host, [command], path);
    // One of text alone and back takes a background off its text's list, and
    // puts another on.
    if ("setAnimationPreset" in command) {
        const stay = command.setAnimationPreset.ids.filter((id) => !set.includes(id));
        pickEdited(host, shown, [...stay, ...set]);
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
    const shown = state.slideAnimations;
    if (shown && shown.picked.length > 0)
        pickEdited(host, shown, [...shown.picked.filter((id) => !ids.includes(id)), ...built]);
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
 *  one by one. Those picked go as the slide's Delete takes them, which leaves
 *  nothing selected. */
export async function deleteAnimations(host: EditHost): Promise<void> {
    const state = editState(host.store.getState());
    const shown = state.slideAnimations;
    if (shown?.editable && shown.picked.length > 0)
        return host.commit(() => host.client.executeOnSelection({ family: "animation", kind: "deleteAnimations" }));
    const gone = shown?.editable === false ? shown.list : acted(state);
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
function plays({ slideAnimations: shown }: EditState, kind: GalleryMenu, name: string): boolean {
    if (!shown || shown.unplayable.includes(name)) return false;
    return kind === "addAnimation" || !shown.recoloring.includes(name) || !picksParagraphs(shown);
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
                const played = shownPreset(editStateOf(c).slideAnimations);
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
                const from = drawnFor(state.slideAnimations, kind);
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
 *  and it has some, their motion paths the other way, where each has one, and how a
 *  text plays them, where one does. */
function animationOptionsMenu(state: EditState): MenuItem<MessageKey>[] {
    const animations = acted(state);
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
    ];
}

/** Whether the animations acted on have options to choose. */
function whenOptions(c: CommandContext): boolean {
    return whenActed(c) && animationOptionsMenu(editStateOf(c)).length > 0;
}

/** The row of the color `animations`, those acted on in `state`, bring, its
 *  fly-out the palette they take another from; none where one brings none. */
function colorRows(state: EditState, animations: readonly Animation[]): MenuItem<MessageKey>[] {
    const { slideAnimations, themePalette } = state;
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

/** The rows of what an animation starts on, the one of those acted on marked. */
const START_ROWS: readonly MenuItem<MessageKey>[] = ANIMATION_STARTS.map((start) => ({
    action: editAction({ kind: "patchAnimations", patch: { start } }),
    label: `animationStart.${start}`,
    enabledWhen: whenActed,
    activeWhen: (c) => agreed(acted(editStateOf(c)), (animation) => animation.start) === start,
}));

/** The rows of how often the animations acted on in `state` play, and of the shape
 *  whose click plays them, if one's does: each a fly-out. */
function timingRows(state: EditState, i18n: I18n): MenuItem<MessageKey>[] {
    const { slideAnimations: shown } = state;
    const animations = acted(state);
    const repeated = JSON.stringify(agreed(animations, ({ repeats }) => repeats));
    const trigger = agreed(animations, (animation) => animation.trigger ?? null);
    const row = (shape: string | null, label: Message<MessageKey>, separatorBefore = false): MenuItem<MessageKey> => ({
        action: editAction({ kind: "setAnimationTrigger", trigger: shape }),
        label,
        enabledWhen: whenActed,
        activeWhen: () => trigger === shape,
        separatorBefore,
    });
    return [
        {
            submenu: ANIMATION_REPEATS.map((repeats, index) => ({
                action: editAction({ kind: "patchAnimations", patch: { repeats } }),
                label: repeatLabel(repeats),
                enabledWhen: whenActed,
                activeWhen: () => repeated === JSON.stringify(repeats),
                separatorBefore:
                    index > 0 && typeof repeats === "string" && typeof ANIMATION_REPEATS[index - 1] !== "string",
            })),
            label: "animationTiming.repeat",
            icon: ICON_ANIMATION_REPEAT,
            enabledWhen: whenActed,
        },
        {
            submenu: [
                row(null, "animationTrigger.none"),
                ...(shown ? triggersFor(shown, animations) : []).map((shape, index) =>
                    row(shape, triggerLabel(shown!, shape, i18n), index === 0),
                ),
            ],
            label: "animationTiming.trigger",
            icon: ICON_ANIMATION_TRIGGER,
            enabledWhen: whenActed,
            activeWhen: () => typeof trigger === "string",
        },
    ];
}

/** The menu of a row of the panel: all there is to do to the animations picked. */
function animationMenu(state: EditState, i18n: I18n): MenuItem<MessageKey>[] {
    const list = state.slideAnimations?.list ?? [];
    const ids = acted(state).map(({ id }) => id);
    const move = (step: number, label: MessageKey, icon: string): MenuItem<MessageKey> => ({
        action: editAction({ kind: "moveAnimations", step }),
        label,
        icon,
        enabledWhen: () => moveCommand(list, ids, step) !== null,
    });
    const options = animationOptionsMenu(state);
    return [
        {
            action: editAction({ kind: "playAnimations" }),
            label: "animationPanel.play",
            icon: ICON_PREVIEW_SLIDE,
            enabledWhen: whenActed,
        },
        ...START_ROWS.map((row, index) => ({ ...row, separatorBefore: index === 0 })),
        ...timingRows(state, i18n).map((row, index) => ({ ...row, separatorBefore: index === 0 })),
        {
            submenu: options,
            label: "command.animationOptions",
            icon: ICON_EFFECT_OPTIONS,
            enabledWhen: whenOptions,
        },
        { ...move(-1, "animationPanel.moveEarlier", ICON_SECTION_UP), separatorBefore: true },
        move(1, "animationPanel.moveLater", ICON_SECTION_DOWN),
        {
            action: editAction({ kind: "deleteAnimations" }),
            label: "animationPanel.remove",
            icon: ICON_DELETE,
            enabledWhen: whenActed,
            separatorBefore: true,
        },
    ];
}

/**
 * The Timing menu: what the animations acted on start on, how long they take and
 * wait, how often they play and whose click plays them, as the panel's fields have
 * it for one who works without it. Its rows are the shared menu's, but two hold a
 * field. They stand while it is open, and follow the animations, so an edit's
 * report leaves what is being typed alone.
 */
function animationTimingControl(env: RibbonControlEnv, tools: EditTools): RibbonControl {
    const { host, i18n } = tools;
    const dd = createDropdownButton(
        { icon: ICON_ANIMATION_START, label: env.label, text: env.label },
        { menuLabel: env.label, onOpen: () => show(editState(env.store.getState()), true) },
    );
    dd.trigger.dataset.command = "animationTiming";
    const field = (icon: string, label: MessageKey, time: AnimationTime): SecondsRow => {
        const row = secondsRow(icon, i18n.t(label), i18n.locale, time.range);
        row.input.addEventListener("change", () => {
            const milliseconds = row.read();
            if (milliseconds !== null) void patchAnimations(host, time.patch(milliseconds));
        });
        return row;
    };
    const starts = document.createElement("div");
    const duration = field(ICON_DURATION, "animationTiming.duration", ANIMATION_DURATION);
    duration.el.classList.add("udoc-toolbar__menu-item--divider");
    const delay = field(ICON_ANIMATION_DELAY, "animationTiming.delay", ANIMATION_DELAY);
    const more = document.createElement("div");
    dd.menu.append(starts, duration.el, delay.el, more);

    /** Fill `el` with `rows`, the keyboard kept on the row it was on. */
    const fill = (el: HTMLElement, rows: readonly MenuItem<MessageKey>[]): void => {
        const focused = document.activeElement;
        const at = focused && el.contains(focused) ? [...el.querySelectorAll("button")].indexOf(focused as never) : -1;
        buildMenuInto(el, rows, {
            i18n,
            context: () => commandContext(env.store.getState()),
            action: (action) => {
                if (action.kind === "extension") runEditMenuAction(tools, action.action as EditMenuAction);
            },
            close: () => dd.controller.close(),
        });
        if (at >= 0) el.querySelectorAll("button")[at]?.focus();
    };
    let listed = "";
    function show(state: EditState, opening = false): void {
        const animations = acted(state);
        // Built again only for something they show, so a fly-out open stays so.
        const { clickable, shapes } = state.slideAnimations ?? {};
        const key = JSON.stringify([
            animations.map(({ start, repeats, trigger }) => [start, repeats, trigger]),
            clickable,
            shapes,
        ]);
        if (opening || key !== listed) {
            listed = key;
            fill(
                starts,
                START_ROWS.map((row) => ({ ...row, keepsOpen: true })),
            );
            fill(more, timingRows(state, i18n));
        }
        duration.show(agreed(animations, (animation) => ANIMATION_DURATION.read(animation)) ?? null);
        duration.enable(animations.length > 0 && animations.every(takesTime));
        delay.show(agreed(animations, (animation) => ANIMATION_DELAY.read(animation)) ?? null);
        delay.enable(animations.length > 0);
    }

    return {
        el: dd.el,
        sync: (state) => {
            if (dd.controller.isOpen) show(editState(state));
        },
        close: () => dd.controller.close(),
        destroy: () => dd.destroy(),
    };
}

/** The Animation tab's animation commands. */
export function animationCommands(
    tools: () => EditTools,
): Record<
    "animation" | "addAnimation" | "animationOptions" | "animationTiming" | "animationPanel",
    CommandDef<MessageKey>
> {
    return {
        animation: {
            id: "animation",
            label: "command.animation",
            icon: ICON_TAB_ANIMATION,
            group: "animation",
            run: {
                kind: "menu",
                menu: ANIMATION_MENU,
                // On its face, what those acted on play, where they agree.
                current: (state) => {
                    const played = shownPreset(editState(state).slideAnimations);
                    const label = (played && galleryPresetOf(played)?.label) ?? "command.animation";
                    return {
                        icon: played ? ANIMATION_CLASS_ICONS[played.class as GalleryClass] : ICON_TAB_ANIMATION,
                        label,
                    };
                },
            },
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
            run: { kind: "menu", menu: (state) => animationOptionsMenu(editState(state)) },
            enabledWhen: whenOptions,
        },
        animationTiming: {
            id: "animationTiming",
            label: "command.animationTiming",
            icon: ICON_ANIMATION_START,
            group: "animation",
            // A control of its own, as the menu's rows hold no field.
            run: { kind: "control", create: (env) => animationTimingControl(env, tools()) },
            enabledWhen: whenActed,
        },
        animationPanel: {
            id: "animationPanel",
            label: "command.animationPanel",
            icon: ICON_ANIMATION_PANEL,
            group: "animationPanel",
            run: {
                kind: "toggle",
                pressed: (state) => state.activePanel === "animation",
                press: (store) => store.dispatch({ type: "TOGGLE_PANEL", panel: "animation" }),
            },
            enabledWhen: whenSlides,
        },
    };
}

/** The Animation Panel, a tab of the right panel. */
export function animationPanel(tools: () => EditTools, animations: () => SlideAnimations | null): ExtensionPanel {
    return {
        id: "animation",
        label: "command.animationPanel",
        create() {
            const { host, i18n } = tools();
            return createAnimationPanel(i18n, {
                pick: (ids) => animations()?.pick(ids),
                remove: () => void deleteAnimations(host),
                reorder(ids, before) {
                    const list = editState(host.store.getState()).slideAnimations?.list ?? [];
                    const command = reorderCommand(list, ids, before);
                    if (command) void edit(host, [command]);
                },
                move: (step) => void moveAnimations(host, step),
                patch: (patch) => void patchAnimations(host, patch),
                setTrigger: (trigger) => void setAnimationTrigger(host, trigger),
                play() {
                    const state = host.store.getState();
                    if (state.slidePreviewing) host.store.dispatch({ type: "STOP_SLIDE_PREVIEW" });
                    else if (acted(editState(state)).length > 0) playAnimations(host);
                    else host.store.dispatch({ type: "PREVIEW_SLIDE" });
                },
                openMenu: (x, y) => host.openContextMenu(x, y, animationMenu(editState(host.store.getState()), i18n)),
            });
        },
    };
}
