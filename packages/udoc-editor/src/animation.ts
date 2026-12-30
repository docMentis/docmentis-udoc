// The Animation tab's animation controls: Animation, the gallery of what a shape can
// play, for the animations selected in the Animation Panel or by their marks on the
// slide to play instead, or, with none, for the shapes selected to play; Effect
// Options and Timing, on the animations selected; and Add Animation, the same gallery,
// which always adds. Then the panel itself, which has Add Animation too, and its
// toggle.
import type {
    Animation,
    AnimationCommand,
    AnimationId,
    AnimationPatch,
    AnimationPreset,
    AnimationRepeats,
    PaintColor,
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
    MenuAction,
    MenuItem,
    Message,
    PaintDisplay,
    RibbonControl,
    RibbonControlEnv,
} from "@docmentis/udoc-ui/internal";
import {
    agreed,
    agreedTextBuild,
    ANIMATION_AFTER_EFFECTS,
    ANIMATION_DELAY,
    ANIMATION_DELAY_RANGE,
    ANIMATION_DURATION,
    ANIMATION_REPEAT_COUNTS,
    ANIMATION_REPEAT_RANGE,
    ANIMATION_REPEAT_TIME_RANGE,
    ANIMATION_STARTS,
    ANIMATION_TEXT_LEVELS,
    ANIMATION_TEXT_UNIT_TIME,
    TEXT_UNIT_STEP,
    ANIMATION_TEXT_UNITS,
    becoming,
    buildTextAfter,
    buildTextBackwards,
    buildTextBy,
    buildTextLevel,
    changeCommands,
    changedPreset,
    drawnFor,
    easedFor,
    easedOver,
    moveCommand,
    optionCommand,
    pickCommand,
    playsMedia,
    pickedAnimations,
    picksParagraphs,
    reorderCommand,
    reverseCommands,
    shownColor,
    shownDim,
    takesBounce,
    takesEasing,
    takesTime,
    textBackwards,
    textBuildCommands,
    textBy,
    textShapeCommands,
    textUnitKind,
    textUnitPace,
    textUnitsOf,
    triggersFor,
} from "./animation-edits.js";
import type {
    AnimationChange,
    AnimationEasedPart,
    AnimationTextBuildChange,
    AnimationTextEdit,
    AnimationTime,
    GalleryMenu,
} from "./animation-edits.js";
import { ANIMATION_GALLERY, CUSTOM_PATH, galleryPresetOf, optionsOf } from "./animation-gallery.js";
import type { GalleryPreset, GallerySection } from "./animation-gallery.js";
import { repeatLabel, triggerLabel } from "./animation-labels.js";
import { amountIn, FONT_STYLES, parameterChange, parametersOf } from "./animation-parameters.js";
import type { ParameterChange, ParameterOption } from "./animation-parameters.js";
import { ANIMATION_CLASS_ICONS, createAnimationPanel } from "./components/AnimationPanel.js";
import { buildFontPanel } from "./components/FontList.js";
import { runHistory } from "./components/history-keys.js";
import { secondsRow } from "./components/menu-rows.js";
import { SECONDS_STEP, secondsUnit } from "./components/SecondsField.js";
import type { SecondsRow } from "./components/menu-rows.js";
import type { EditHost } from "./edit-client.js";
import { editedAnimations } from "./edited-animations.js";
import type { I18n, MessageKey } from "./i18n/index.js";
import {
    ICON_ADD_ANIMATION,
    ICON_ANIMATION_DELAY,
    ICON_ANIMATION_PANEL,
    ICON_ANIMATION_REPEAT,
    ICON_ANIMATION_REWIND,
    ICON_ANIMATION_TRIGGER,
    ICON_BOLD,
    ICON_DURATION,
    ICON_EFFECT_OPTIONS,
    ICON_FONTS,
    ICON_ITALIC,
    ICON_TAB_ANIMATION,
    ICON_TIMING,
    ICON_UNDERLINE,
} from "./icons.js";
import { editAction, runEditMenuAction } from "./menu-action.js";
import type { EditMenuAction } from "./menu-action.js";
import { mapThemeColors, paintToDrawingColor } from "./paint.js";
import type { DrawnKind } from "./path-drawing.js";
import { selectAnimations } from "./slide-animations.js";
import type { SlideAnimations } from "./slide-animations.js";
import { whenSlides } from "./slide-commands.js";
import { editState, editStateOf, updateEditState } from "./state.js";
import type { EditState } from "./state.js";
import type { EditTools } from "./tools.js";
import type { ShownAnimations } from "./worker/protocol.js";

const DRAWN: readonly DrawnKind[] = ["line", "curve", "freeform"];

const TEXT_BUILDS = ["asOneObject", "allAtOnce", "byParagraph"] as const;

/** The animations picked in `state`, which the controls act on. */
function picks(state: EditState): readonly Animation[] {
    return pickedAnimations(state.slideAnimations);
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

/** Play the animations picked. */
export function playAnimations(host: EditHost): void {
    preview(
        host,
        picks(editState(host.store.getState())).map(({ id }) => id),
    );
}

/** Move the animations picked `step` places on in their sequence, or back for one
 *  below 0. */
export async function moveAnimations(host: EditHost, step: number): Promise<void> {
    const state = editState(host.store.getState());
    const command = moveCommand(
        state.slideAnimations?.list ?? [],
        picks(state).map(({ id }) => id),
        step,
    );
    if (command) await edit(host, [command]);
}

/** Do what a pick of `preset` in `menu` is for ({@link pickCommand}), along `path`
 *  where one is given. What it added or changed is picked, for the next pick to
 *  change, and played once. */
export async function pickAnimation(
    host: EditHost,
    menu: GalleryMenu,
    preset: AnimationPreset,
    path?: Path,
): Promise<void> {
    const { slideAnimations: shown } = editState(host.store.getState());
    const command = shown && pickCommand(shown, menu, preset);
    if (!command) return;
    const edited = await edit(host, [command], path);
    if (edited.length === 0) return;
    // One of text alone and back takes a background off its text's list, and
    // puts another on.
    const stay = "setAnimationPreset" in command ? command.setAnimationPreset.ids : [];
    pickEdited(host, shown, [...stay.filter((id) => !edited.includes(id)), ...edited]);
    play(host, edited);
}

/** Run `commands`, which give the animations picked an option, and play them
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

/** Make `change` to each animation picked, and play them once. */
export async function changeAnimations(host: EditHost, change: AnimationChange): Promise<void> {
    const state = editState(host.store.getState());
    const { slideAnimations: shown } = state;
    if (!shown) return;
    const animations = picks(state);
    const list = shown.list.map((animation) =>
        animations.includes(animation) ? { ...animation, ...change(animation) } : animation,
    );
    // Shown at once, for the next change to go by: the press on a row that ends the
    // typing of a number is one more.
    updateEditState(host.store, { slideAnimations: { ...shown, list } });
    await pickAnimationOption(host, changeCommands(animations, change));
}

/** Have what a pick of `menu` acts on go along `path`, one drawn for it. */
export async function drawnAnimation(host: EditHost, menu: GalleryMenu, path: Path): Promise<void> {
    await pickAnimation(host, menu, { class: CUSTOM_PATH.class, key: CUSTOM_PATH.key }, path);
}

/** Have the animations `ids` of the slide in hand go along `path`, and play them
 *  once. Says whether they do. */
export async function setMotionPath(host: EditHost, ids: readonly AnimationId[], path: Path): Promise<boolean> {
    const set = await edit(host, [{ patchAnimations: { ids: [...ids], patch: { path } } }]);
    play(host, set);
    return set.length > 0;
}

/** Run what `textEdit` makes of the animations picked that build a text, and play them
 *  once. What was picked of them is what builds them now. */
export async function buildAnimationText(host: EditHost, textEdit: AnimationTextEdit): Promise<void> {
    const state = editState(host.store.getState());
    const texts = picks(state).filter(({ textBuild }) => textBuild !== undefined);
    const built = await edit(host, textEdit(texts));
    if (built.length === 0) return;
    const shown = state.slideAnimations;
    const others = shown?.picked.filter((id) => !texts.some((text) => text.id === id)) ?? [];
    if (shown) pickEdited(host, shown, [...others, ...built]);
    play(host, built);
}

/** Have a click on the shape `trigger` play the animations picked, or, for null,
 *  the slide show as it moves on. */
export async function setAnimationTrigger(host: EditHost, trigger: string | null): Promise<void> {
    const ids = picks(editState(host.store.getState())).map(({ id }) => id);
    if (ids.length > 0) await edit(host, [{ setAnimationTrigger: { ids, ...(trigger !== null && { trigger }) } }]);
}

/** Write `patch` in the animations picked. */
export async function patchAnimations(host: EditHost, patch: AnimationPatch): Promise<void> {
    const ids = picks(editState(host.store.getState())).map(({ id }) => id);
    if (ids.length > 0) await edit(host, [{ patchAnimations: { ids, patch } }]);
}

/** Take away the animations picked, as the slide's Delete does, which leaves nothing
 *  selected, or all the slide's where they aren't edited one by one. */
export async function deleteAnimations(host: EditHost): Promise<void> {
    const state = editState(host.store.getState());
    if (picks(state).length > 0)
        return host.commit(() => host.client.executeOnSelection({ family: "animation", kind: "deleteAnimations" }));
    const shown = state.slideAnimations;
    if (shown && !shown.editable && shown.list.length > 0)
        await edit(host, [{ deleteAnimations: { ids: shown.list.map(({ id }) => id) } }]);
}

/** Whether animations are picked, over a deck's slides. */
function whenPicked(c: CommandContext): boolean {
    return whenSlides(c) && picks(editStateOf(c)).length > 0;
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

/** Whether there are animations or shapes for a pick of Animation. */
function whenPickable(c: CommandContext): boolean {
    return whenPicked(c) || whenAnimatable(c);
}

/** Whether what a pick of `menu` acts on can play `preset`. */
function plays({ slideAnimations: shown }: EditState, menu: GalleryMenu, name: string): boolean {
    if (!shown || shown.unplayable.includes(name)) return false;
    return menu === "addAnimation" || !shown.recoloring.includes(name) || !picksParagraphs(shown);
}

/** The gallery as `menu`: a fly-out per class, of the animations PowerPoint's own
 *  shows, then every one of the class under its headings, the ways of drawing a path
 *  ahead of those there are. What is played is marked where a pick changes it. */
function galleryMenu(menu: GalleryMenu): MenuItem<MessageKey>[] {
    const enabledWhen = menu === "animation" ? whenPickable : whenAnimatable;
    const marked = (presets: readonly GalleryPreset[]): Pick<MenuItem<MessageKey>, "activeWhen"> => {
        if (menu === "addAnimation") return {};
        return {
            activeWhen(c) {
                const played = changedPreset(editStateOf(c).slideAnimations);
                const preset = played ? galleryPresetOf(played) : null;
                return preset !== null && presets.includes(preset);
            },
        };
    };
    const row = (preset: GalleryPreset): MenuItem<MessageKey> => ({
        action: editAction({ kind: "pickAnimation", menu, preset: { class: preset.class, key: preset.key } }),
        label: preset.label,
        enabledWhen: (c) => enabledWhen(c) && plays(editStateOf(c), menu, `${preset.class}.${preset.key}`),
        ...marked([preset]),
    });
    const drawn: MenuItem<MessageKey> = {
        submenu: DRAWN.map((draw) => ({
            action: editAction({ kind: "drawMotionPath", menu, draw }),
            label: `animationPath.${draw}`,
            enabledWhen(c) {
                const state = editStateOf(c);
                const name = `${CUSTOM_PATH.class}.${CUSTOM_PATH.key}`;
                const from = drawnFor(state.slideAnimations, menu);
                return enabledWhen(c) && from !== null && plays(state, menu, name);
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

/** The Animation menu: None, for the animations picked, then the gallery, as the
 *  Transition menu has its own. */
const ANIMATION_MENU: readonly MenuItem<MessageKey>[] = [
    {
        action: editAction({ kind: "deleteAnimations" }),
        label: "animation.none",
        enabledWhen: whenPicked,
    },
    ...galleryMenu("animation").map((item, index) => ({ ...item, separatorBefore: index === 0 })),
];

/** The Add Animation menu, the tab's and the panel's. */
const ADD_ANIMATION_MENU: readonly MenuItem<MessageKey>[] = galleryMenu("addAnimation");

/** The Effect Options menu, for the animations picked in `state`: the color they
 *  bring, where each brings one, the value their effect is set to, where they share
 *  one, the ways their preset comes, where they share one and it has some, their
 *  motion paths the other way, where each has one, how long they speed up and slow
 *  down for and whether they play back again, where each takes time, what becomes of
 *  their shapes after them, and how a text plays them, where one does. */
function animationOptionsMenu(state: EditState, tools: () => EditTools): MenuItem<MessageKey>[] {
    const animations = picks(state);
    const shared = agreed(animations, ({ preset }) => (preset ? { class: preset.class, key: preset.key } : null));
    const build = agreedTextBuild(animations);
    const builds = animations.some(({ textBuild }) => textBuild !== undefined) ? TEXT_BUILDS : [];
    const reversed = reverseCommands(animations);
    const sections: MenuItem<MessageKey>[][] = [
        colorRows(state, animations),
        ...parameterRows(animations, tools),
        (shared ? optionsOf(shared) : []).map((option) => ({
            action: editAction({ kind: "pickAnimationOption", commands: [optionCommand(animations, option)] }),
            label: option.label,
            enabledWhen: whenPicked,
            activeWhen: () => animations.every(({ preset }) => preset?.variant === option.variant),
        })),
        reversed.length === 0
            ? []
            : [
                  {
                      action: editAction({ kind: "pickAnimationOption", commands: reversed }),
                      label: "animationOptions.reversePath",
                      enabledWhen: whenPicked,
                  },
              ],
        easingRows(animations, tools),
        [...afterEffectRows(state, animations), ...textUnitRows(animations, tools)],
        [
            ...builds.map((kind) => ({
                action: textBuildAction(buildTextBy(kind)),
                label: `animationOptions.${kind}` as const,
                enabledWhen: whenPicked,
                activeWhen: () => build === kind,
            })),
            ...(build === "byParagraph" ? paragraphRows(animations, tools) : []),
            ...textShapeRows(animations),
        ],
    ];
    return sections
        .filter((rows) => rows.length > 0)
        .flatMap((rows, section) => rows.map((row, i) => ({ ...row, separatorBefore: section > 0 && i === 0 })));
}

function textBuildAction(change: AnimationTextBuildChange): MenuAction {
    return editAction({ kind: "buildAnimationText", edit: (texts) => textBuildCommands(texts, change) });
}

/** The row of whether the shapes whose text `animations`, those picked, build play
 *  with it. None where none has a fill or a line to play, and where the text plays as
 *  one with its shape. */
function textShapeRows(animations: readonly Animation[]): MenuItem<MessageKey>[] {
    const texts = animations.filter(({ withShape }) => withShape !== undefined);
    if (texts.length === 0) return [];
    const on = texts.every(({ withShape }) => withShape);
    return [
        {
            action: editAction({ kind: "buildAnimationText", edit: (texts) => textShapeCommands(texts, !on) }),
            label: "animationOptions.attachedShape",
            enabledWhen: whenPicked,
            checked: () => on,
        },
    ];
}

/** The rows of the texts `animations`, those picked, build by their paragraphs: which
 *  levels of them come in on their own, whether the last comes first, and whether each
 *  comes in without a click, then how long after the ones before it. */
function paragraphRows(animations: readonly Animation[], tools: () => EditTools): MenuItem<MessageKey>[] {
    const texts = animations.flatMap(({ textBuild }) => (typeof textBuild === "object" ? textBuild.byParagraph : []));
    const back = texts.every(({ backwards }) => backwards);
    const waits = texts.map(({ advanceAfter }) => advanceAfter);
    const [first] = waits;
    const itself = waits.every((wait) => wait !== undefined);
    const rows: MenuItem<MessageKey>[] = [
        {
            submenu: ANIMATION_TEXT_LEVELS.map((level) => ({
                action: textBuildAction(buildTextLevel(level)),
                label: `animationOptions.level${level}` as const,
                enabledWhen: whenPicked,
                activeWhen: () => texts.every((text) => text.level === level),
            })),
            label: "animationOptions.groupText",
            enabledWhen: whenPicked,
        },
        {
            action: textBuildAction(buildTextBackwards(!back)),
            label: "animationOptions.reverseOrder",
            enabledWhen: whenPicked,
            checked: () => back,
        },
        {
            action: textBuildAction(buildTextAfter(itself ? null : ANIMATION_DELAY_RANGE.min)),
            label: "animationOptions.advanceAutomatically",
            enabledWhen: whenPicked,
            checked: () => itself,
        },
    ];
    if (itself && first !== undefined) {
        rows.push({
            field: {
                value: () => (waits.every((wait) => wait === first) ? first / 1000 : null),
                min: ANIMATION_DELAY_RANGE.min / 1000,
                max: ANIMATION_DELAY_RANGE.max / 1000,
                step: SECONDS_STEP,
                unit: secondsUnit(tools().i18n.locale),
                set: (typed) => textBuildAction(buildTextAfter(Math.round(typed * 1000))),
            },
            label: "animationOptions.paragraphDelay",
            enabledWhen: whenPicked,
        });
    }
    return rows;
}

/** The rows of the value `animations`, those picked, are set to, in sections: a font's
 *  is a fly-out of them all, a font style's a switch for each part, and any other's
 *  which way, then how much, in steps or typed. */
function parameterRows(animations: readonly Animation[], tools: () => EditTools): MenuItem<MessageKey>[][] {
    const values = parametersOf(animations);
    const [first] = values;
    if (!first) return [];
    const set = (change: ParameterChange): MenuAction =>
        editAction({ kind: "changeAnimations", change: parameterChange(change) });
    if ("font" in first) {
        const selected = agreed(animations, ({ parameter }) => parameter);
        const row: MenuItem<MessageKey> = {
            panel: (el, host) =>
                buildFontPanel(el, tools(), {
                    selected: selected && "font" in selected ? selected.font : "",
                    pick(font) {
                        host.action(set(() => ({ font })));
                        host.close();
                    },
                }),
            label: "command.fontFamily",
            icon: ICON_FONTS,
            enabledWhen: whenPicked,
        };
        return [[row]];
    }
    if ("fontStyle" in first) {
        const styles = values.flatMap((value) => ("fontStyle" in value ? value.fontStyle : []));
        const rows = FONT_STYLES.map((part): MenuItem<MessageKey> => {
            const on = styles.every((style) => style[part]);
            return {
                action: set((given) =>
                    "fontStyle" in given ? { fontStyle: { ...given.fontStyle, [part]: !on } } : given,
                ),
                label: `command.${part}`,
                icon: FONT_STYLE_ICONS[part],
                enabledWhen: whenPicked,
                checked: () => on,
            };
        });
        return [rows];
    }
    const amount = amountIn(first);
    if (!amount) return [];
    const row = (option: ParameterOption): MenuItem<MessageKey> => ({
        action: set(option.change),
        label: option.label,
        enabledWhen: whenPicked,
        activeWhen: () => values.every(option.is),
    });
    const read = amount.read(first);
    const custom: MenuItem<MessageKey> = {
        field: {
            value: () => (values.every((value) => amount.read(value) === read) ? read : null),
            min: amount.min,
            max: amount.max,
            unit: amount.unit,
            set: (typed) => set((given) => amount.write(given, typed)),
        },
        label: "animationOptions.custom",
        enabledWhen: whenPicked,
    };
    return [amount.ways.map(row), [...amount.steps.map(row), custom]];
}

const FONT_STYLE_ICONS = { bold: ICON_BOLD, italic: ICON_ITALIC, underline: ICON_UNDERLINE } as const;

/** The rows of how long `animations`, those picked, speed up, slow down and bounce for,
 *  and of whether they play back again, where each can: none where one is over as it
 *  starts. */
function easingRows(animations: readonly Animation[], tools: () => EditTools): MenuItem<MessageKey>[] {
    if (animations.length === 0 || !animations.every(takesEasing)) return [];
    const row = (at: AnimationEasedPart, label: MessageKey): MenuItem<MessageKey> => ({
        field: {
            value(c) {
                const milliseconds = agreed(picks(editStateOf(c)), (animation) => easedFor(animation, at));
                return milliseconds === undefined ? null : milliseconds / 1000;
            },
            min: 0,
            max: Math.max(...animations.map(({ duration = 0 }) => duration)) / 1000,
            step: SECONDS_STEP,
            unit: secondsUnit(tools().i18n.locale),
            set: (seconds) => editAction({ kind: "changeAnimations", change: easedOver(at, seconds * 1000) }),
        },
        label,
        enabledWhen: whenPicked,
    });
    const back = animations.every(({ autoReverse }) => autoReverse);
    return [
        row("start", "animationOptions.smoothStart"),
        row("end", "animationOptions.smoothEnd"),
        ...(animations.every(takesBounce) ? [row("bounce", "animationOptions.bounceEnd")] : []),
        {
            action: editAction({ kind: "changeAnimations", change: () => ({ autoReverse: !back }) }),
            label: "animationOptions.autoReverse",
            enabledWhen: whenPicked,
            checked: () => back,
        },
    ];
}

/** The row of what becomes of the shapes of `animations`, those picked in `state`, once
 *  they have played: a menu of that, with the palette of the colors they dim to. None
 *  where they play on none. */
function afterEffectRows(state: EditState, animations: readonly Animation[]): MenuItem<MessageKey>[] {
    const those = animations.filter(({ afterEffect }) => afterEffect !== undefined);
    if (those.length === 0) return [];
    const after = agreed(those, ({ afterEffect }) => afterEffect);
    const dim = shownDim(state.slideAnimations, those);
    const rows: MenuItem<MessageKey>[] = ANIMATION_AFTER_EFFECTS.map((effect) => ({
        action: editAction({ kind: "changeAnimations", change: becoming(effect) }),
        label: `animationAfterEffect.${effect}` as const,
        enabledWhen: whenPicked,
        activeWhen: () => after === effect,
    }));
    const palette = paletteRow(state, dim, "animationAfterEffect.dim", (color) =>
        changeCommands(those, becoming({ dim: color })),
    );
    rows.push({ ...palette, activeWhen: () => dim !== null, separatorBefore: true });
    return [{ submenu: rows, label: "animationOptions.afterAnimation", enabledWhen: whenPicked }];
}

/** The row of what `animations`, those picked, play their text by, how long after one
 *  word or letter the next starts, where they all play by one: a part of the time each
 *  takes, or a time for ones that take none, and whether they start with the last. None
 *  where none plays on a text. */
function textUnitRows(animations: readonly Animation[], tools: () => EditTools): MenuItem<MessageKey>[] {
    const units = textUnitsOf(animations);
    if (units.length === 0) return [];
    const change = (by: AnimationChange): MenuAction => editAction({ kind: "changeAnimations", change: by });
    const only = <T extends string>(kinds: readonly T[]): T | undefined =>
        new Set(kinds).size === 1 ? kinds[0] : undefined;
    const kind = only(units.map(textUnitKind));
    const paces = units.map(textUnitPace);
    const delays = paces.map((pace) => pace?.delay);
    const [first] = delays;
    const measure = only(delays.map((delay) => (delay && "time" in delay ? "time" : "part")));
    const rows: MenuItem<MessageKey>[] = ANIMATION_TEXT_UNITS.map((unit) => ({
        action: change(textBy(unit)),
        label: `animationTextUnit.${unit}` as const,
        enabledWhen: whenPicked,
        activeWhen: () => kind === unit,
    }));
    if (kind && kind !== "together" && first && measure) {
        const same = delays.every((delay) => JSON.stringify(delay) === JSON.stringify(first));
        rows.push({
            field: {
                value: () => (!same ? null : "part" in first ? first.part * 100 : first.time / 1000),
                min: 0,
                max: measure === "part" ? 100 : ANIMATION_TEXT_UNIT_TIME / 1000,
                step: measure === "part" ? 1 : TEXT_UNIT_STEP,
                unit: measure === "part" ? "%" : secondsUnit(tools().i18n.locale),
                set: (typed) =>
                    change(
                        textBy(kind, measure === "part" ? { part: typed / 100 } : { time: Math.round(typed * 1000) }),
                    ),
            },
            label: `animationTextUnit.${kind}Delay`,
            enabledWhen: whenPicked,
            separatorBefore: true,
        });
    }
    if (paces.every((pace) => pace !== null)) {
        const back = paces.every((pace) => pace.backwards);
        rows.push({
            action: change(textBackwards(!back)),
            label: "animationOptions.reverseOrder",
            enabledWhen: whenPicked,
            checked: () => back,
            separatorBefore: rows.length === ANIMATION_TEXT_UNITS.length,
        });
    }
    return [{ submenu: rows, label: "animationOptions.animateText", enabledWhen: whenPicked }];
}

/** The row of the color `animations`, those picked in `state`, bring, its
 *  fly-out the palette they take another from; none where one brings none. */
function colorRows(state: EditState, animations: readonly Animation[]): MenuItem<MessageKey>[] {
    const display = shownColor(state.slideAnimations, animations);
    if (!display) return [];
    const ids = animations.map(({ id }) => id);
    return [
        paletteRow(state, display, "animationOptions.color", (color) => [
            { patchAnimations: { ids, patch: { color } } },
        ]),
    ];
}

/** The row `label` whose fly-out is the palette, `display` the color it has, if any: one
 *  picked runs the commands `take` makes of it. */
function paletteRow(
    { themePalette }: EditState,
    display: PaintDisplay | null,
    label: MessageKey,
    take: (color: PaintColor) => AnimationCommand[],
): MenuItem<MessageKey> {
    return {
        panel: (el, host) =>
            buildPaintPanel(el, {
                i18n: host.i18n,
                variant: "fill",
                theme: mapThemeColors(themePalette),
                recent: host.recentColors?.recentPaint.fill ?? [],
                active: display && displayToActivePaint(display),
                stroke: null,
                none: false,
                onPick: (paint) => {
                    const color = paintToDrawingColor(paint);
                    if (paint.kind === "none" || !color) return;
                    host.recentColors?.pushRecent("fill", paint.hex);
                    host.action(editAction({ kind: "pickAnimationOption", commands: take(color) }));
                    host.close();
                },
            }),
        label,
        icon: display ? paintSwatch(ICON_PALETTE, display) : ICON_PALETTE,
        enabledWhen: whenPicked,
    };
}

/** The rows of what an animation starts on, the one of those picked marked. */
const START_ROWS: readonly MenuItem<MessageKey>[] = ANIMATION_STARTS.map((start) => ({
    action: editAction({ kind: "patchAnimations", patch: { start } }),
    label: `animationStart.${start}`,
    enabledWhen: whenPicked,
    activeWhen: (c) => agreed(picks(editStateOf(c)), (animation) => animation.start) === start,
}));

/** The rows of how often the animations picked in `state` play, of whether they are
 *  rewound, and of the shape whose click plays them, if one's does. */
function timingRows(state: EditState, i18n: I18n): MenuItem<MessageKey>[] {
    const { slideAnimations: shown } = state;
    const animations = picks(state);
    const plays = agreed(animations, ({ repeats }) => repeats);
    const repeated = JSON.stringify(plays);
    const rewound = animations.every(({ rewind }) => rewind);
    const trigger = agreed(animations, (animation) => animation.trigger ?? null);
    const repeat = (repeats: AnimationRepeats): MenuItem<MessageKey> => ({
        action: editAction({ kind: "patchAnimations", patch: { repeats } }),
        label: repeatLabel(repeats, i18n.locale),
        enabledWhen: whenPicked,
        activeWhen: () => repeated === JSON.stringify(repeats),
    });
    const row = (shape: string | null, label: Message<MessageKey>, separatorBefore = false): MenuItem<MessageKey> => ({
        action: editAction({ kind: "setAnimationTrigger", trigger: shape }),
        label,
        enabledWhen: whenPicked,
        activeWhen: () => trigger === shape,
        separatorBefore,
    });
    return [
        {
            submenu: [
                ...ANIMATION_REPEAT_COUNTS.map((times) => repeat({ times })),
                {
                    field: {
                        value: () => (typeof plays === "object" && "times" in plays ? plays.times : null),
                        ...ANIMATION_REPEAT_RANGE,
                        set: (times) => editAction({ kind: "patchAnimations", patch: { repeats: { times } } }),
                    },
                    label: "animationOptions.custom",
                    enabledWhen: whenPicked,
                },
                {
                    field: {
                        value: () => (typeof plays === "object" && "for" in plays ? plays.for / 1000 : null),
                        min: ANIMATION_REPEAT_TIME_RANGE.min / 1000,
                        max: ANIMATION_REPEAT_TIME_RANGE.max / 1000,
                        step: SECONDS_STEP,
                        unit: secondsUnit(i18n.locale),
                        set: (seconds) =>
                            editAction({
                                kind: "patchAnimations",
                                patch: { repeats: { for: Math.round(seconds * 1000) } },
                            }),
                    },
                    label: "animationRepeat.time",
                    enabledWhen: whenPicked,
                    separatorBefore: true,
                },
                repeat("untilNextClick"),
                repeat("untilSlideEnds"),
            ],
            label: "animationTiming.repeat",
            icon: ICON_ANIMATION_REPEAT,
            enabledWhen: whenPicked,
        },
        {
            action: editAction({ kind: "patchAnimations", patch: { rewind: !rewound } }),
            label: "animationTiming.rewind",
            icon: ICON_ANIMATION_REWIND,
            enabledWhen: (c) => whenPicked(c) && !animations.every(playsMedia),
            checked: () => rewound,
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
            enabledWhen: whenPicked,
            activeWhen: () => typeof trigger === "string",
        },
    ];
}

/** The menu of a row of the panel: what there is to do to the animations picked. When
 *  they play is set under the list, in fields that show it while any is picked. */
function animationMenu(state: EditState, tools: EditTools): MenuItem<MessageKey>[] {
    const list = state.slideAnimations?.list ?? [];
    const ids = picks(state).map(({ id }) => id);
    const move = (step: number, label: MessageKey, icon: string): MenuItem<MessageKey> => ({
        action: editAction({ kind: "moveAnimations", step }),
        label,
        icon,
        enabledWhen: () => moveCommand(list, ids, step) !== null,
    });
    const options = animationOptionsMenu(state, () => tools);
    return [
        {
            action: editAction({ kind: "playAnimations" }),
            label: "animationPanel.play",
            icon: ICON_PREVIEW_SLIDE,
            enabledWhen: whenPicked,
        },
        {
            submenu: options,
            label: "command.animationOptions",
            icon: ICON_EFFECT_OPTIONS,
            enabledWhen: () => options.length > 0,
        },
        { ...move(-1, "animationPanel.moveEarlier", ICON_SECTION_UP), separatorBefore: true },
        move(1, "animationPanel.moveLater", ICON_SECTION_DOWN),
        {
            action: editAction({ kind: "deleteAnimations" }),
            label: "animationPanel.remove",
            icon: ICON_DELETE,
            enabledWhen: whenPicked,
            separatorBefore: true,
        },
    ];
}

/**
 * The Timing menu: what the animations picked start on, how long they take and
 * wait, how often they play and whose click plays them, as the panel's fields have
 * it for one who works without it. Its rows are the shared menu's, but two hold a
 * field. They stand while it is open, and follow the animations, so an edit's
 * report leaves what is being typed alone.
 */
function animationTimingControl(env: RibbonControlEnv, tools: EditTools): RibbonControl {
    const { host, i18n } = tools;
    const dd = createDropdownButton(
        { icon: ICON_TIMING, label: env.label },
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
        const animations = picks(state);
        // Built again only for something they show, so a fly-out open stays so.
        const { clickable, shapes } = state.slideAnimations ?? {};
        const key = JSON.stringify([
            animations.map(({ start, repeats, rewind, trigger }) => [start, repeats, rewind, trigger]),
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
    "animation" | "animationOptions" | "animationTiming" | "addAnimation" | "animationPanel",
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
        animationOptions: {
            id: "animationOptions",
            label: "command.animationOptions",
            icon: ICON_EFFECT_OPTIONS,
            group: "animation",
            run: { kind: "menu", menu: (state) => animationOptionsMenu(editState(state), tools) },
            enabledWhen: (c) => whenPicked(c) && animationOptionsMenu(editStateOf(c), tools).length > 0,
        },
        animationTiming: {
            id: "animationTiming",
            label: "command.animationTiming",
            icon: ICON_TIMING,
            group: "animation",
            // A control of its own, as the menu's rows hold no field.
            run: { kind: "control", create: (env) => animationTimingControl(env, tools()) },
            enabledWhen: whenPicked,
        },
        addAnimation: {
            id: "addAnimation",
            label: "command.addAnimation",
            icon: ICON_ADD_ANIMATION,
            group: "animationPanel",
            run: { kind: "menu", menu: ADD_ANIMATION_MENU },
            enabledWhen: whenAnimatable,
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
                history: (op) => runHistory(host, op),
                play() {
                    const state = host.store.getState();
                    if (state.slidePreviewing) host.store.dispatch({ type: "STOP_SLIDE_PREVIEW" });
                    else if (picks(editState(state)).length > 0) playAnimations(host);
                    else host.store.dispatch({ type: "PREVIEW_SLIDE" });
                },
                addable: (state) => whenAnimatable(commandContext(state)),
                openAddMenu: (opener) => host.openMenuFrom(opener, ADD_ANIMATION_MENU),
                openMenu(at) {
                    const rows = animationMenu(editState(host.store.getState()), tools());
                    if (at instanceof HTMLElement) host.openMenuFrom(at, rows);
                    else host.openContextMenu(at.x, at.y, rows);
                },
            });
        },
    };
}
