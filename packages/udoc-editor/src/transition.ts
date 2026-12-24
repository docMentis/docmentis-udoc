// The Animation tab's transition controls: Transition, the gallery of effects a
// slide show arrives at a slide by, and Transition Options, how the one picked
// plays and what moves the show past the slide. They act on the slides Layout
// does, and show the first one's.
import { buildMenuInto, commandContext, createDropdownButton } from "@docmentis/udoc-ui/internal";
import type {
    CommandContext,
    CommandDef,
    MenuItem,
    RibbonControl,
    RibbonControlEnv,
    UIState,
} from "@docmentis/udoc-ui/internal";
import type { Transition, TransitionPatch } from "@docmentis/udoc-wasm";
import type { EditHost } from "./edit-client.js";
import type { MessageKey } from "./i18n/index.js";
import {
    ICON_ADVANCE_AFTER,
    ICON_ADVANCE_ON_CLICK,
    ICON_APPLY_TO_ALL_SLIDES,
    ICON_TRANSITION,
    ICON_TRANSITION_DURATION,
    ICON_TRANSITION_EFFECT,
    ICON_TRANSITION_OPTIONS,
} from "./icons.js";
import { editAction } from "./menu-action.js";
import type { EditMenuAction } from "./menu-action.js";
import { slideIdsOf, targetSlides, whenSlides } from "./slide-commands.js";
import { editState, editStateOf } from "./state.js";
import type { EditTools } from "./tools.js";
import {
    ADVANCE_RANGE,
    DURATION_RANGE,
    effectPatch,
    millisecondsIn,
    patchSlideTransition,
    pickPatch,
    secondsText,
    wholePatch,
} from "./transition-edits.js";
import { TRANSITION_SECTIONS, transitionOf } from "./transition-gallery.js";
import type { TransitionPreset } from "./transition-gallery.js";

/** Write `patch` in the transition of the slides acted on — one committing
 *  edit — then, for a `play`, play it once on the slide shown, where that is one
 *  of them. */
export async function patchTransition(host: EditHost, patch: TransitionPatch, play: boolean): Promise<void> {
    const slides = targetSlides(host.store.getState());
    const ids = await slideIdsOf(host, slides);
    if (ids.length === 0) return;
    await host.commit(() => host.client.execute(patchSlideTransition(ids, patch)));
    // Played unasked, so not to a reader who asked for less motion: Preview is
    // there to press.
    const still = globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (play && !still && slides.includes(host.store.getState().pageIndex)) {
        host.store.dispatch({ type: "PREVIEW_TRANSITION" });
    }
}

/** Give every slide of the deck the transition the controls show. */
async function applyToAllSlides(host: EditHost): Promise<void> {
    const state = host.store.getState();
    const [shown, ids] = await Promise.all([
        host.edit.slideTransition(targetSlides(state)[0]!),
        slideIdsOf(
            host,
            Array.from({ length: state.pageCount }, (_, slide) => slide),
        ),
    ]);
    if (ids.length === 0) return;
    await host.commit(() => host.client.execute(patchSlideTransition(ids, wholePatch(shown))));
}

/** The gallery's transition the slide has: null for none, and undefined for one
 *  the gallery doesn't have, which marks no row. */
function presetIn(shown: Transition | null): TransitionPreset | null | undefined {
    return shown?.effect ? transitionOf(shown.effect)?.preset : null;
}

/** A row of the gallery picking `preset`, null for None. It takes its first
 *  option and that one's time, the slide's own picked again too, as in
 *  PowerPoint. */
function presetRow(label: MessageKey, preset: TransitionPreset | null): MenuItem<MessageKey> {
    const patch = pickPatch(preset && preset.options[0]);
    return {
        action: editAction({ kind: "patchTransition", patch, play: preset !== null }),
        label,
        enabledWhen: whenSlides,
        activeWhen: (c) => preset === presetIn(editStateOf(c).slideTransition),
    };
}

/** The Transition menu: None, then a fly-out per section of PowerPoint's gallery,
 *  its transitions by name, the slide's own marked. */
function transitionMenu(): MenuItem<MessageKey>[] {
    return [
        presetRow("transition.none", null),
        ...TRANSITION_SECTIONS.map(({ label, presets }, index) => ({
            submenu: presets.map((preset) => presetRow(preset.label, preset)),
            label,
            enabledWhen: whenSlides,
            activeWhen: (c: CommandContext) =>
                presets.some((preset) => preset === presetIn(editStateOf(c).slideTransition)),
            separatorBefore: index === 0,
        })),
    ];
}

/** The unit of a field of seconds, as `locale` writes it after a number. */
function secondsUnit(locale: string): string {
    const parts = new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "narrow" }).formatToParts(
        1,
    );
    return parts.find((part) => part.type === "unit")?.value ?? "s";
}

/** A row's icon and label, as the shared menu draws them. */
function rowFace(icon: string, text: string): HTMLElement[] {
    const glyph = document.createElement("span");
    glyph.className = "udoc-toolbar__menu-icon";
    glyph.innerHTML = icon;
    const label = document.createElement("span");
    label.className = "udoc-toolbar__menu-label";
    label.textContent = text;
    return [glyph, label];
}

/** A row that is a button. */
function buttonRow(icon: string, text: string, press: () => void): HTMLButtonElement {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "udoc-toolbar__menu-item";
    row.setAttribute("role", "menuitem");
    row.append(...rowFace(icon, text));
    row.addEventListener("click", (e) => {
        e.stopPropagation();
        press();
    });
    return row;
}

/** A row holding a number of seconds, and what shows and reads its field. */
function secondsRow(icon: string, text: string, locale: string, range: { readonly min: number; readonly max: number }) {
    const el = document.createElement("div");
    el.className = "udoc-toolbar__menu-row";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", text);
    const box = document.createElement("label");
    box.className = "udoc-toolbar__menu-field";
    const input = document.createElement("input");
    input.type = "number";
    input.min = secondsText(range.min);
    input.max = secondsText(range.max);
    input.step = "any";
    input.setAttribute("aria-label", text);
    const unit = document.createElement("span");
    unit.textContent = secondsUnit(locale);
    unit.setAttribute("aria-hidden", "true");
    box.append(input, unit);
    el.append(...rowFace(icon, text), box);
    // A key pressed here is its own: an arrow steps the number, not the slide.
    // (Escape still closes the menu, which takes it before it gets here.)
    el.addEventListener("keydown", (e) => e.stopPropagation());
    let held = 0;
    return {
        el,
        input,
        /** Show `milliseconds`, but over what is being typed. */
        show(milliseconds: number): void {
            held = milliseconds;
            if (document.activeElement !== input) input.value = secondsText(milliseconds);
        },
        /** What the field says, written back as it is kept: saying nothing, what
         *  it last showed. */
        read(): number {
            const milliseconds = millisecondsIn(input.value, range) ?? held;
            input.value = secondsText(milliseconds);
            return milliseconds;
        },
        enable(enabled: boolean): void {
            input.disabled = !enabled;
            el.classList.toggle("udoc-toolbar__menu-row--disabled", !enabled);
        },
    };
}

/** Show the switch `button` turns, on `row`, as on or off. */
function turnSwitch(row: HTMLElement, button: HTMLElement, on: boolean): void {
    row.classList.toggle("udoc-toolbar__menu-item--checked", on);
    button.setAttribute("aria-checked", String(on));
}

/**
 * The Transition Options menu: the options the slide's transition has — its
 * directions, for one — in a fly-out, and how long it takes; what moves the show
 * past the slide, a click, some time, or both; then Apply to All Slides. Its rows
 * are the shared menu's, but two hold a field. They stand while it is open, and
 * follow the slide, so an edit's report leaves what is being typed alone. A pick
 * of an option closes it and plays the transition once, and Apply to All Slides
 * closes it.
 */
function transitionOptionsControl(env: RibbonControlEnv, tools: EditTools): RibbonControl {
    const { host, i18n } = tools;
    const dd = createDropdownButton(
        { icon: ICON_TRANSITION_OPTIONS, label: env.label, text: env.label },
        { menuLabel: env.label, onOpen: () => show(env.store.getState(), true) },
    );
    dd.trigger.dataset.command = "transitionOptions";
    const patch = (change: TransitionPatch): void => void patchTransition(host, change, false);

    const effect = document.createElement("div");
    const duration = secondsRow(
        ICON_TRANSITION_DURATION,
        i18n.t("transitionOptions.duration"),
        i18n.locale,
        DURATION_RANGE,
    );
    duration.input.addEventListener("change", () => patch({ duration: duration.read() }));

    const onClick = buttonRow(ICON_ADVANCE_ON_CLICK, i18n.t("transitionOptions.onClick"), () => {
        const on = onClick.getAttribute("aria-checked") !== "true";
        turnSwitch(onClick, onClick, on);
        patch({ advanceOnClick: on });
    });
    onClick.setAttribute("role", "menuitemcheckbox");
    onClick.classList.add("udoc-toolbar__menu-item--checkable", "udoc-toolbar__menu-item--divider");
    const track = document.createElement("span");
    track.className = "udoc-toolbar__menu-switch";
    track.setAttribute("aria-hidden", "true");
    onClick.append(track);

    const after = secondsRow(ICON_ADVANCE_AFTER, i18n.t("transitionOptions.after"), i18n.locale, ADVANCE_RANGE);
    const afterSwitch = document.createElement("button");
    afterSwitch.type = "button";
    afterSwitch.className = "udoc-toolbar__menu-switch";
    afterSwitch.setAttribute("role", "switch");
    afterSwitch.setAttribute("aria-label", i18n.t("transitionOptions.after"));
    after.el.append(afterSwitch);
    const advanceAfter = (on: boolean): void => {
        turnSwitch(after.el, afterSwitch, on);
        patch({ advanceAfterTime: on ? { after: after.read() } : "never" });
    };
    // A time typed turns it on, as one can only be meant to.
    after.input.addEventListener("change", () => advanceAfter(true));
    // A press after typing finds that done: the field's own change, on losing
    // the focus, came first.
    let typed = false;
    afterSwitch.addEventListener("pointerdown", () => {
        typed = document.activeElement === after.input && afterSwitch.getAttribute("aria-checked") !== "true";
    });
    afterSwitch.addEventListener("click", (e) => {
        e.stopPropagation();
        const on = afterSwitch.getAttribute("aria-checked") === "true";
        if (!(typed && on)) advanceAfter(!on);
        typed = false;
    });

    const applyToAll = buttonRow(ICON_APPLY_TO_ALL_SLIDES, i18n.t("transitionOptions.applyToAll"), () => {
        dd.controller.close();
        void applyToAllSlides(host);
    });
    applyToAll.classList.add("udoc-toolbar__menu-item--divider");
    dd.menu.append(effect, duration.el, onClick, after.el, applyToAll);

    /** The Effect Options row, for the transition `shown`. */
    const effectRow = (shown: Transition | null): MenuItem<MessageKey> => {
        const found = shown?.effect ? transitionOf(shown.effect) : null;
        const options = found?.preset.options ?? [];
        return {
            submenu: options.map((option) => ({
                // The slide's own, picked again, keeps the time it was given.
                action: editAction({
                    kind: "patchTransition",
                    patch: option === found?.option ? effectPatch(option.effect) : pickPatch(option),
                    play: true,
                }),
                label: option.label,
                enabledWhen: whenSlides,
                activeWhen: () => option === found?.option,
            })),
            label: "transitionOptions.effect",
            icon: ICON_TRANSITION_EFFECT,
            // A transition with one way to play has none to choose.
            enabledWhen: () => options.length > 1,
        };
    };
    let listed = "";
    function show(state: UIState, opening = false): void {
        const shown = editState(state).slideTransition;
        // Built again only for another effect, so a fly-out open stays so.
        const key = JSON.stringify(shown?.effect ?? null);
        if (opening || key !== listed) {
            listed = key;
            buildMenuInto(effect, [effectRow(shown)], {
                i18n,
                context: () => commandContext(env.store.getState()),
                action: (action) => {
                    if (action.kind !== "extension") return;
                    const picked = action.action as EditMenuAction;
                    if (picked.kind === "patchTransition") void patchTransition(host, picked.patch, picked.play);
                },
                close: () => dd.controller.close(),
            });
        }
        duration.show(shown?.duration ?? 0);
        duration.enable(Boolean(shown?.effect));
        if (!shown?.effect) duration.input.value = "";
        turnSwitch(onClick, onClick, shown?.advanceOnClick !== false);
        turnSwitch(after.el, afterSwitch, typeof shown?.advanceAfterTime === "number");
        after.show(shown?.advanceAfterTime ?? 0);
    }

    return {
        el: dd.el,
        sync: (state) => {
            if (dd.controller.isOpen) show(state);
        },
        close: () => dd.controller.close(),
        destroy: () => dd.destroy(),
    };
}

/** The Animation tab's transition commands. */
export function transitionCommands(
    tools: () => EditTools,
): Record<"transition" | "transitionOptions", CommandDef<MessageKey>> {
    return {
        transition: {
            id: "transition",
            label: "command.transition",
            icon: ICON_TRANSITION,
            group: "transition",
            run: { kind: "menu", menu: transitionMenu },
            enabledWhen: whenSlides,
        },
        transitionOptions: {
            id: "transitionOptions",
            label: "command.transitionOptions",
            icon: ICON_TRANSITION_OPTIONS,
            group: "transition",
            // A control of its own, as the menu's rows hold no field.
            run: { kind: "control", create: (env) => transitionOptionsControl(env, tools()) },
            enabledWhen: whenSlides,
        },
    };
}
