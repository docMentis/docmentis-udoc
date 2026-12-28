// The Animation Panel's Timing: when the animations picked play, each setting in a
// field of its own, empty where they differ. What an animation plays is the
// Animation tab's to change.
import type { Animation, AnimationPatch, AnimationRepeats, AnimationStart } from "@docmentis/udoc-wasm";
import { ICON_CHEVRON_DOWN } from "@docmentis/udoc-ui/internal";
import {
    agreed,
    ANIMATION_DELAY,
    ANIMATION_DURATION,
    ANIMATION_REPEATS,
    ANIMATION_STARTS,
    playsMedia,
    takesTime,
    triggersFor,
} from "../animation-edits.js";
import type { AnimationTime } from "../animation-edits.js";
import { repeatLabel, triggerLabel } from "../animation-labels.js";
import type { I18n, MessageKey } from "../i18n/index.js";
import type { ShownAnimations } from "../worker/protocol.js";
import { createCheck } from "./format-rows.js";
import { createSecondsField } from "./SecondsField.js";

export interface AnimationTimingCallbacks {
    /** Write `patch` in the animations picked. */
    patch(patch: AnimationPatch): void;
    /** Have a click on the shape `trigger` play them, or, for null, the show. */
    setTrigger(trigger: string | null): void;
}

export interface AnimationTiming {
    readonly el: HTMLElement;
    /** Show the timing of `animations`, some of `shown`: nothing of none. */
    show(shown: ShownAnimations | null, animations: readonly Animation[]): void;
}

/** A menu of values, each shown as its words. */
interface Choice<T> {
    readonly el: HTMLElement;
    /** Offer `values`, `value` picked, or none for undefined. */
    show(values: readonly { readonly value: T; readonly label: string }[], value: T | undefined): void;
}

/** A menu called `label`, that says what is picked of it. */
function createChoice<T>(label: string, pick: (value: T) => void): Choice<T> {
    const el = document.createElement("div");
    el.className = "udoc-data-panel__select";
    const select = document.createElement("select");
    select.setAttribute("aria-label", label);
    const chevron = document.createElement("span");
    chevron.className = "udoc-data-panel__chevron";
    chevron.innerHTML = ICON_CHEVRON_DOWN;
    el.append(select, chevron);
    let offered: readonly { readonly value: T; readonly label: string }[] = [];
    let said = "";
    select.addEventListener("change", () => {
        const picked = offered[select.selectedIndex];
        if (picked) pick(picked.value);
    });
    return {
        el,
        show(values, value) {
            offered = values;
            const next = JSON.stringify(values);
            if (next !== said) {
                said = next;
                select.replaceChildren(...values.map((option) => new Option(option.label)));
            }
            const key = JSON.stringify(value);
            select.selectedIndex = values.findIndex((option) => JSON.stringify(option.value) === key);
            select.title = select.selectedOptions[0]?.label ?? "";
        },
    };
}

/** Build the fields. */
export function createAnimationTiming(i18n: I18n, callbacks: AnimationTimingCallbacks): AnimationTiming {
    const el = document.createElement("div");
    el.className = "udoc-animation-timing";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", i18n.t("command.animationTiming"));
    const heading = document.createElement("div");
    heading.className = "udoc-animation-timing__heading";
    heading.setAttribute("aria-hidden", "true");
    heading.textContent = i18n.t("command.animationTiming");
    el.append(heading);
    // A key pressed here is its own, never the slide's or the list's.
    el.addEventListener("keydown", (e) => {
        if (e.key !== "Tab") e.stopPropagation();
    });

    const row = (label: string, field: HTMLElement): void => {
        const name = document.createElement("span");
        name.className = "udoc-animation-timing__label";
        name.setAttribute("aria-hidden", "true");
        name.textContent = label;
        el.append(name, field);
    };
    const choice = <T>(key: MessageKey, pick: (value: T) => void): Choice<T> => {
        const label = i18n.t(key);
        const made = createChoice(label, pick);
        row(label, made.el);
        return made;
    };
    const seconds = (key: MessageKey, time: AnimationTime) => {
        const label = i18n.t(key);
        const field = createSecondsField(label, i18n.locale, time.range);
        const { input } = field;
        field.el.classList.add("udoc-animation-timing__seconds");
        input.addEventListener("focus", () => input.select());
        input.addEventListener("change", () => {
            const milliseconds = field.read();
            if (milliseconds !== null) callbacks.patch(time.patch(milliseconds));
        });
        input.addEventListener("keydown", (e) => {
            if (e.key === "Escape") field.revert();
            if (e.key === "Enter" || e.key === "Escape") input.blur();
        });
        row(label, field.el);
        return {
            show(animations: readonly Animation[], enabled: boolean): void {
                field.show(agreed(animations, (animation) => time.read(animation)) ?? null);
                input.disabled = !enabled;
                field.el.classList.toggle("udoc-animation-timing__seconds--disabled", !enabled);
            },
        };
    };

    const start = choice<AnimationStart>("animationTiming.start", (value) => callbacks.patch({ start: value }));
    const duration = seconds("animationTiming.duration", ANIMATION_DURATION);
    const delay = seconds("animationTiming.delay", ANIMATION_DELAY);
    const repeat = choice<AnimationRepeats>("animationTiming.repeat", (repeats) => callbacks.patch({ repeats }));
    const rewind = createCheck(i18n.t("animationTiming.rewind"), (checked) => callbacks.patch({ rewind: checked }));
    el.append(rewind.el);
    const trigger = choice<string | null>("animationTiming.trigger", (shape) => callbacks.setTrigger(shape));

    return {
        el,
        show(shown, animations) {
            el.hidden = !shown || animations.length === 0;
            if (!shown || animations.length === 0) return;
            start.show(
                ANIMATION_STARTS.map((value) => ({ value, label: i18n.t(`animationStart.${value}`) })),
                agreed(animations, (animation) => animation.start),
            );
            duration.show(animations, animations.every(takesTime));
            delay.show(animations, true);
            // One that plays some other number of times says so.
            const repeats = agreed(animations, (animation) => animation.repeats);
            const offered = ANIMATION_REPEATS.some((other) => JSON.stringify(other) === JSON.stringify(repeats));
            repeat.show(
                [...(offered || !repeats ? [] : [repeats]), ...ANIMATION_REPEATS].map((value) => ({
                    value,
                    label: i18n.t(repeatLabel(value, i18n.locale)),
                })),
                repeats,
            );
            rewind.show(agreed(animations, (animation) => animation.rewind) ?? null, !animations.every(playsMedia));
            trigger.show(
                [
                    { value: null, label: i18n.t("animationTrigger.none") },
                    ...triggersFor(shown, animations).map((shape) => ({
                        value: shape,
                        label: i18n.t(triggerLabel(shown, shape, i18n)),
                    })),
                ],
                agreed(animations, (animation) => animation.trigger ?? null),
            );
        },
    };
}
