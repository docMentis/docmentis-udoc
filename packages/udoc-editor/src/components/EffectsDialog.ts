// The Effects dialog: the shadow, glow, reflection and soft edges of the shapes
// selected, each on or off, its numbers under it, beside a preview. It edits a
// copy: the shapes stay as they are until Apply gives them what was chosen, in
// one undo step. What they have that it doesn't show, a blur or a fill over
// theirs, stays.

import type { PaintColor, PaintEffectList, PaintGlowEffect, PaintOuterShadowEffect } from "@docmentis/udoc-wasm";
import { applyPaintBar, buildOpacityInput, createSegmentButton, on } from "@docmentis/udoc-ui/internal";
import type { DropdownButton, ThemeSwatch, UIShellHost } from "@docmentis/udoc-ui/internal";
import { DOCMENTIS_LINE } from "../docmentis-theme.js";
import {
    NO_EFFECTS,
    REFLECTION,
    resizedShadow,
    SHADOW,
    shadowKind,
    withShadow,
    withShadowKind,
} from "../effects-edit.js";
import type { ShadowKind } from "../effects-edit.js";
import { effectsPicture } from "../effects-picture.js";
import type { I18n } from "../i18n/index.js";
import { colorOpacity } from "../opacity.js";
import { drawingColorOf } from "../paint.js";
import { createDialogFrame } from "./dialog-frame.js";
import { checkbox, columns, numberField, numberIn, row, shownNumber, unitLabel } from "./dialog-rows.js";
import { atOpacity, BLACK, createColorDropdown, recolored, themePaint } from "./paint-fields.js";
import type { Paint } from "./paint-fields.js";

/** What the dialog is opened over: the shapes, as they are now and as the effects chosen go to them. */
export interface EffectsTarget {
    /** The theme's colors, for the color pickers. */
    theme: readonly ThemeSwatch[];
    /** The effects they have. */
    effects: PaintEffectList;
    /** The `#rrggbb` their fill and their effects' colors paint as: null where they have none. */
    colors: { fill: string | null; shadow: string | null; glow: string | null };
    /** Give them the effects chosen. */
    apply(effects: PaintEffectList): Promise<void>;
}

/** What a glow starts in, and the preview is filled with, where there is no theme. */
const NO_THEME: Paint = { color: drawingColorOf(DOCMENTIS_LINE), hex: DOCMENTIS_LINE };

/** The most each length takes, in points, as in PowerPoint's fields. */
const MAX_BLUR = 100;
const MAX_DISTANCE = 200;
const MAX_GLOW = 150;

/** A number's field: its unit, its most and its least, and what it reads and writes. */
interface Field {
    label: string;
    unit: string;
    max: number;
    min?: number;
    read: () => number;
    write: (value: number) => void;
}

/** Build the Effects dialog, mounted once and opened over shapes by `open`. Its
 *  colors are among those `host`'s ribbon keeps as picked lately. */
export function createEffectsDialog(
    host: Pick<UIShellHost, "recentPaint" | "pushRecent" | "focusClipboardSink">,
    i18n: I18n,
) {
    const { el, dialog, heading, body, applyBtn } = createDialogFrame(i18n, () => close());
    heading.textContent = i18n.t("command.shapeEffects");
    dialog.setAttribute("aria-label", heading.textContent);
    dialog.classList.add("udoc-fill-dialog__dialog--line");

    let target: EffectsTarget | null = null;
    let effects = NO_EFFECTS;
    // Each effect as it was last on, for one turned off and on again, and the
    // `#rrggbb` its color paints as.
    let shadow = SHADOW;
    let glow: PaintGlowEffect = { radius: 8, color: BLACK.color };
    let reflection = REFLECTION;
    let softEdge = 5;
    let hexes = { shadow: BLACK.hex, glow: BLACK.hex };

    const dropdowns: DropdownButton[] = [];
    // What brings each control up to the effects as they stand.
    const draws: (() => void)[] = [];

    function change(changed: PaintEffectList): void {
        effects = changed;
        draw();
    }
    function changeShadow(changed: Partial<PaintOuterShadowEffect>): void {
        shadow = { ...shadow, ...changed };
        change(withShadow(effects, shadow));
    }
    function changeGlow(changed: Partial<PaintGlowEffect>): void {
        glow = { ...glow, ...changed };
        change({ ...effects, glow });
    }
    function changeReflection(changed: Partial<typeof reflection>): void {
        reflection = { ...reflection, ...changed };
        change({ ...effects, reflection });
    }

    /** Fields of numbers side by side, each before its unit. */
    function numbers(...fields: Field[]): HTMLElement {
        const group = columns(
            ...fields.map(({ label, unit, max, min = 0, read, write }) => {
                const input = numberField(label, 0, min, max);
                input.step = "any";
                on(input, "change", () => write(numberIn(input, read())));
                draws.push(() => (input.value = shownNumber(read())));
                return row(label, input, unitLabel(unit));
            }),
        );
        group.classList.add("udoc-effects-dialog__numbers");
        return group;
    }

    /** An opacity's row, reading and writing one, drawn in the color `hex` says. */
    function opacityRow(hex: () => string, read: () => number, write: (opacity: number) => void): HTMLElement {
        const input = buildOpacityInput({ i18n, value: 1, onInput: write });
        draws.push(() => {
            input.setColor(hex());
            input.setValue(read());
        });
        return row(i18n.t("command.annotationOpacity"), input.el);
    }

    /** The color and the opacity of the shadow, or the glow, `of` names. */
    function colorRow(of: "shadow" | "glow", read: () => PaintColor, write: (color: PaintColor) => void): HTMLElement {
        const label = i18n.t("fill.color");
        const shown = (): Paint => ({ color: read(), hex: hexes[of] });
        const dd = createColorDropdown(host, i18n, {
            label,
            channel: () => "fill",
            theme: () => target?.theme ?? [],
            shown,
            onPick: (paint) => {
                hexes = { ...hexes, [of]: paint.hex };
                write(recolored(shown(), paint).color);
            },
        });
        dropdowns.push(dd);
        draws.push(() => applyPaintBar(dd.trigger, { kind: "solid", hex: hexes[of] }));
        const opacity = opacityRow(
            () => hexes[of],
            () => colorOpacity(read()),
            (value) => write(atOpacity(shown(), value).color),
        );
        return columns(row(label, dd.el), opacity);
    }

    /** `rows`, there while the effect they are of `isOn`. */
    function rowsWhile(isOn: () => boolean, ...rows: HTMLElement[]): HTMLElement {
        const group = document.createElement("div");
        group.append(...rows);
        draws.push(() => (group.style.display = isOn() ? "" : "none"));
        return group;
    }

    /** An effect turned on and off by a checkbox, over its rows. */
    function effect(label: string, isOn: () => boolean, turn: (on: boolean) => void, ...rows: HTMLElement[]) {
        const check = checkbox(label, turn);
        draws.push(() => (check.input.checked = isOn()));
        const group = document.createElement("div");
        group.className = "udoc-effects-dialog__effect";
        group.append(check.el, rowsWhile(isOn, ...rows));
        return group;
    }

    const points = i18n.t("pageSettings.points");
    const size = i18n.t("effects.size");
    const blur = i18n.t("effects.blur");
    const distance = i18n.t("effects.distance");
    const angle = i18n.t("fill.angle");

    const shadowLabel = i18n.t("effects.shadow");
    const kinds = createSegmentButton<ShadowKind | null>(
        [
            { value: "none", label: i18n.t("effects.none") },
            { value: "outer", label: i18n.t("effects.outer") },
            { value: "inner", label: i18n.t("effects.inner") },
        ],
        { label: shadowLabel, onSelect: (kind) => change(withShadowKind(effects, kind ?? "none", shadow)) },
    );
    draws.push(() => kinds.select(shadowKind(effects)));
    const turns = checkbox(i18n.t("fill.rotateWithShape"), (rotateWithShape) => changeShadow({ rotateWithShape }));
    draws.push(() => (turns.input.checked = shadow.rotateWithShape));
    const isOuter = () => shadowKind(effects) === "outer";
    const shadowRows = rowsWhile(
        () => isOuter() || shadowKind(effects) === "inner",
        colorRow(
            "shadow",
            () => shadow.color,
            (color) => changeShadow({ color }),
        ),
        numbers(
            {
                label: blur,
                unit: points,
                max: MAX_BLUR,
                read: () => shadow.blurRadius,
                write: (blurRadius) => changeShadow({ blurRadius }),
            },
            {
                label: distance,
                unit: points,
                max: MAX_DISTANCE,
                read: () => shadow.distance,
                write: (value) => changeShadow({ distance: value }),
            },
            {
                label: angle,
                unit: "°",
                max: 359,
                read: () => shadow.direction,
                write: (direction) => changeShadow({ direction }),
            },
        ),
        rowsWhile(
            isOuter,
            numbers({
                label: size,
                unit: "%",
                min: 1,
                max: 200,
                read: () => shadow.scaleX * 100,
                write: (percent) => changeShadow(resizedShadow(shadow, percent / 100)),
            }),
            turns.el,
        ),
    );

    const glowGroup = effect(
        i18n.t("effects.glow"),
        () => effects.glow !== null,
        (isOn) => change({ ...effects, glow: isOn ? glow : null }),
        colorRow(
            "glow",
            () => glow.color,
            (color) => changeGlow({ color }),
        ),
        numbers({
            label: size,
            unit: points,
            max: MAX_GLOW,
            read: () => glow.radius,
            write: (radius) => changeGlow({ radius }),
        }),
    );

    const reflectionGroup = effect(
        i18n.t("effects.reflection"),
        () => effects.reflection !== null,
        (isOn) => change({ ...effects, reflection: isOn ? reflection : null }),
        columns(
            opacityRow(
                () => target?.colors.fill ?? BLACK.hex,
                () => reflection.startAlpha,
                (startAlpha) => changeReflection({ startAlpha }),
            ),
        ),
        numbers(
            {
                label: size,
                unit: "%",
                max: 100,
                read: () => reflection.endPosition * 100,
                write: (percent) => changeReflection({ endPosition: percent / 100 }),
            },
            {
                label: blur,
                unit: points,
                max: MAX_BLUR,
                read: () => reflection.blurRadius,
                write: (blurRadius) => changeReflection({ blurRadius }),
            },
            {
                label: distance,
                unit: points,
                max: MAX_DISTANCE,
                read: () => reflection.distance,
                write: (value) => changeReflection({ distance: value }),
            },
        ),
    );

    const softGroup = effect(
        i18n.t("effects.softEdges"),
        () => effects.softEdge !== null,
        (isOn) => change({ ...effects, softEdge: isOn ? softEdge : null }),
        numbers({
            label: size,
            unit: points,
            max: MAX_BLUR,
            read: () => softEdge,
            write: (radius) => {
                softEdge = radius;
                change({ ...effects, softEdge });
            },
        }),
    );

    const preview = document.createElement("div");
    preview.className = "udoc-fill-dialog__preview udoc-effects-dialog__preview";
    preview.setAttribute("aria-hidden", "true");
    draws.push(() => {
        const colors = { ...hexes, fill: target?.colors.fill ?? BLACK.hex };
        preview.innerHTML = effectsPicture(effects, colors, preview.clientWidth, preview.clientHeight);
    });

    const panes = document.createElement("div");
    panes.className = "udoc-fill-dialog__panes udoc-effects-dialog__panes";
    const [left, right] = [document.createElement("div"), document.createElement("div")];
    left.append(row(shadowLabel, kinds.el), shadowRows);
    right.append(glowGroup, reflectionGroup, softGroup);
    panes.append(left, right);
    body.append(preview, panes);

    /** Bring the controls and the preview up to the effects as they stand. */
    function draw(): void {
        for (const each of draws) each();
    }

    on(applyBtn, "click", () => {
        const opened = target;
        const chosen = effects;
        close();
        void opened?.apply(chosen);
    });

    function open(opened: EffectsTarget): void {
        const accent = themePaint(opened.theme, "accent1", NO_THEME, false);
        const { outerShadow, innerShadow } = opened.effects;
        target = { ...opened, colors: { ...opened.colors, fill: opened.colors.fill ?? accent.hex } };
        effects = opened.effects;
        shadow = { ...SHADOW, ...(outerShadow ?? innerShadow) };
        glow = effects.glow ?? { radius: 8, color: atOpacity(accent, 0.4).color };
        reflection = effects.reflection ?? REFLECTION;
        softEdge = effects.softEdge ?? 5;
        hexes = { shadow: opened.colors.shadow ?? BLACK.hex, glow: opened.colors.glow ?? accent.hex };
        // Shown first, as the preview draws at its own size.
        el.style.display = "";
        draw();
        applyBtn.focus();
    }

    function close(): void {
        if (!target) return;
        target = null;
        for (const dd of dropdowns) dd.controller.close();
        el.style.display = "none";
        host.focusClipboardSink();
    }

    function destroy(): void {
        close();
        for (const dd of dropdowns) dd.destroy();
        el.remove();
    }

    return { el, open, close, destroy };
}
