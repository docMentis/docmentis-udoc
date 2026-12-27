// The Format panel's sections of a shape's effects: its shadow, glow, reflection and
// soft edges, each with what it is beside its heading, None or one of the usual
// ones, and its numbers under it. A change is one part of an effect of every shape
// selected, which keeps the rest of what it has.

import { buildOpacityInput } from "@docmentis/udoc-ui/internal";
import type { ThemeSwatch, UIShellHost } from "@docmentis/udoc-ui/internal";
import type { PaintColor, PaintEffectList } from "@docmentis/udoc-wasm";
import {
    EFFECT_PARTS,
    effectChoice,
    effectChoices,
    REFLECTION,
    resizedShadow,
    SHADOW,
    shadowOf,
    withEffect,
    withShadow,
} from "../effects-edit.js";
import type { EffectPart } from "../effects-edit.js";
import { shared } from "../fill-edit.js";
import type { I18n } from "../i18n/index.js";
import { colorOpacity } from "../opacity.js";
import type { ShownEffects } from "../worker/protocol.js";
import { createCheck, createChoice, createNumberField, createSection, formatRow, showWhile } from "./format-rows.js";
import type { Section } from "./format-rows.js";
import { accentPaint, atOpacity, BLACK, createColorDropdown, recolored } from "./paint-fields.js";
import type { Paint } from "./paint-fields.js";

/** The most each length takes, in points, as in PowerPoint's fields. */
const MAX_BLUR = 100;
const MAX_DISTANCE = 200;
const MAX_GLOW = 150;

/** What the effects' sections give their changes to. */
export interface EffectSectionsConfig {
    /** The theme's colors, for the color pickers. */
    theme(): readonly ThemeSwatch[];
    /** Give the effects of each shape shown what `change` makes of them. */
    onChange(change: (own: ShownEffects) => ShownEffects): void;
    /** Hear of the section of `part` opened or closed. */
    onToggle(part: EffectPart, expanded: boolean): void;
}

/** Build the effects' sections. Their colors are among those `host`'s ribbon keeps as picked lately. */
export function createEffectSections(
    host: Pick<UIShellHost, "recentPaint" | "pushRecent">,
    i18n: I18n,
    config: EffectSectionsConfig,
) {
    const { theme, onChange, onToggle } = config;
    let each: readonly ShownEffects[] = [];
    const dropdowns: Array<{ destroy(): void }> = [];

    /** What `of` their effects the shapes all have, or null where they differ. */
    const agreed = <T>(of: (effects: PaintEffectList) => T): T | null => shared(each.map(({ effects }) => of(effects)));

    /** Change the effects of each shape. */
    const change = (changed: (own: PaintEffectList) => PaintEffectList): void =>
        onChange((own) => ({ ...own, effects: changed(own.effects) }));

    /** A row that is drawn as the effects change. */
    interface Row {
        el: HTMLElement;
        draw(): void;
    }

    function numberRow(
        label: string,
        limits: { unit: string; min?: number; max: number },
        read: (effects: PaintEffectList) => number,
        write: (effects: PaintEffectList, value: number) => PaintEffectList,
    ): Row {
        const field = createNumberField(label, limits, (value) => change((own) => write(own, value)));
        return { el: formatRow(label, field.el), draw: () => field.show(agreed(read)) };
    }

    /** An opacity's row, drawn in the color `hex` says. */
    function opacityRow(
        hex: () => string,
        read: (effects: PaintEffectList) => number,
        onInput: (opacity: number) => void,
    ): Row {
        const input = buildOpacityInput({ i18n, value: 1, onInput });
        return {
            el: formatRow(i18n.t("command.annotationOpacity"), input.el),
            draw() {
                input.setColor(hex());
                input.setValue(agreed(read));
            },
        };
    }

    /** The color and the opacity of the shadow, or the glow, `of` names. */
    function colorRows(
        of: "shadow" | "glow",
        read: (effects: PaintEffectList) => PaintColor,
        write: (effects: PaintEffectList, color: PaintColor) => PaintEffectList,
    ): Row[] {
        const paintOf = ({ effects, ...hexes }: ShownEffects): Paint => ({
            color: read(effects),
            hex: hexes[of] ?? BLACK.hex,
        });
        const hex = () => shared(each.map((own) => paintOf(own).hex));
        const label = i18n.t("fill.color");
        const dd = createColorDropdown(host, i18n, {
            label,
            channel: "fill",
            theme,
            shown: () => (hex() === null ? null : paintOf(each[0]!)),
            onPick: (paint) =>
                onChange((own) => ({
                    ...own,
                    effects: write(own.effects, recolored(paintOf(own), paint).color),
                    [of]: paint.hex,
                })),
        });
        dropdowns.push(dd);
        const opacity = opacityRow(
            () => hex() ?? BLACK.hex,
            (effects) => colorOpacity(read(effects)),
            (value) =>
                onChange((own) => ({ ...own, effects: write(own.effects, atOpacity(paintOf(own), value).color) })),
        );
        return [{ el: formatRow(label, dd.el), draw: () => dd.draw() }, opacity];
    }

    const points = i18n.t("pageSettings.points");
    const size = i18n.t("effects.size");
    const blur = i18n.t("effects.blur");
    const distance = i18n.t("effects.distance");
    const percent = (max: number, min = 0) => ({ unit: "%", min, max });

    const shadow = (own: PaintEffectList) => shadowOf(own) ?? SHADOW;
    /** The rows of an outer shadow alone. */
    const isOuter = (row: Row): Row => ({
        el: row.el,
        draw() {
            showWhile(row.el, agreed((own) => effectChoice("shadow", own)) === "outer");
            row.draw();
        },
    });
    const turns = createCheck(i18n.t("fill.rotateWithShape"), (rotateWithShape) =>
        change((own) => withShadow(own, { ...shadow(own), rotateWithShape })),
    );
    const reflection = (own: PaintEffectList) => own.reflection ?? REFLECTION;
    const glow = (own: PaintEffectList) => own.glow ?? { radius: 0, color: BLACK.color };

    const rowsOf: Record<EffectPart, Row[]> = {
        shadow: [
            ...colorRows(
                "shadow",
                (own) => shadow(own).color,
                (own, color) => withShadow(own, { ...shadow(own), color }),
            ),
            isOuter(
                numberRow(
                    size,
                    percent(200, 1),
                    (own) => shadow(own).scaleX * 100,
                    (own, value) => withShadow(own, resizedShadow(shadow(own), value / 100)),
                ),
            ),
            numberRow(
                blur,
                { unit: points, max: MAX_BLUR },
                (own) => shadow(own).blurRadius,
                (own, blurRadius) => withShadow(own, { ...shadow(own), blurRadius }),
            ),
            numberRow(
                distance,
                { unit: points, max: MAX_DISTANCE },
                (own) => shadow(own).distance,
                (own, value) => withShadow(own, { ...shadow(own), distance: value }),
            ),
            numberRow(
                i18n.t("fill.angle"),
                { unit: "°", max: 359 },
                (own) => shadow(own).direction,
                (own, direction) => withShadow(own, { ...shadow(own), direction }),
            ),
            isOuter({ el: turns.el, draw: () => turns.show(agreed((own) => shadow(own).rotateWithShape)) }),
        ],
        glow: [
            ...colorRows(
                "glow",
                (own) => glow(own).color,
                (own, color) => ({ ...own, glow: { ...glow(own), color } }),
            ),
            numberRow(
                size,
                { unit: points, max: MAX_GLOW },
                (own) => glow(own).radius,
                (own, radius) => ({ ...own, glow: { ...glow(own), radius } }),
            ),
        ],
        reflection: [
            opacityRow(
                () => accentPaint(theme()).hex,
                (own) => reflection(own).startAlpha,
                (startAlpha) => change((own) => ({ ...own, reflection: { ...reflection(own), startAlpha } })),
            ),
            numberRow(
                size,
                percent(100),
                (own) => reflection(own).endPosition * 100,
                (own, value) => ({ ...own, reflection: { ...reflection(own), endPosition: value / 100 } }),
            ),
            numberRow(
                blur,
                { unit: points, max: MAX_BLUR },
                (own) => reflection(own).blurRadius,
                (own, blurRadius) => ({ ...own, reflection: { ...reflection(own), blurRadius } }),
            ),
            numberRow(
                distance,
                { unit: points, max: MAX_DISTANCE },
                (own) => reflection(own).distance,
                (own, value) => ({ ...own, reflection: { ...reflection(own), distance: value } }),
            ),
        ],
        softEdges: [
            numberRow(
                size,
                { unit: points, max: MAX_BLUR },
                (own) => own.softEdge ?? 0,
                (own, softEdge) => ({ ...own, softEdge }),
            ),
        ],
    };

    const built = EFFECT_PARTS.map(({ part, label }) => {
        const name = i18n.t(label);
        const choice = createChoice(i18n, name, (picked) => {
            const accent = atOpacity(accentPaint(theme()), 0.4);
            onChange((own) => ({
                effects: withEffect(own.effects, part, picked, accent.color),
                // One turned on is in the color it starts in.
                shadow: shadowOf(own.effects) ? own.shadow : BLACK.hex,
                glow: own.effects.glow ? own.glow : accent.hex,
            }));
            section.expand(true);
            onToggle(part, true);
        });
        const section = createSection(name, {
            beside: choice.el,
            rows: rowsOf[part].map(({ el }) => el),
            onToggle: (expanded) => onToggle(part, expanded),
        });
        const draw = (): void => {
            const value = agreed((own) => effectChoice(part, own));
            choice.show(
                effectChoices(part, value).map((each) => ({ value: each.value, label: i18n.t(each.label) })),
                value,
            );
            section.setEmpty(value === null || value === "none" || value === "preset");
            for (const row of rowsOf[part]) row.draw();
        };
        return { part, section, draw };
    });

    return {
        sections: Object.fromEntries(built.map(({ part, section }) => [part, section])) as Record<EffectPart, Section>,
        /** Show the effects of `each` of the shapes selected. */
        show(shown: readonly ShownEffects[]): void {
            each = shown;
            for (const { draw } of built) draw();
        },
        destroy(): void {
            for (const dd of dropdowns) dd.destroy();
        },
    };
}
