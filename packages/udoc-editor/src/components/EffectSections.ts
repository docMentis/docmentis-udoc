// The Format panel's sections of a shape's effects: its shadow, glow, reflection and
// soft edges, each with what it is beside its heading, None or one of the usual
// ones, and its numbers under it. A change is one part of an effect of every shape
// selected, which keeps the rest of what it has.

import type { UIShellHost } from "@docmentis/udoc-ui/internal";
import type { PaintEffectList } from "@docmentis/udoc-wasm";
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
import type { I18n } from "../i18n/index.js";
import { createCheck } from "./format-rows.js";
import type { Section } from "./format-rows.js";
import { accentPaint, atOpacity, BLACK } from "./paint-fields.js";
import { createParts } from "./part-sections.js";
import type { PartsConfig, Row } from "./part-sections.js";

/** The most each length takes, in points, as in PowerPoint's fields. */
const MAX_BLUR = 100;
const MAX_DISTANCE = 200;
const MAX_GLOW = 150;

/** Build the effects' sections over `host`, giving `onToggle` one opened or closed. */
export function createEffectSections(
    host: Pick<UIShellHost, "recentPaint" | "pushRecent">,
    i18n: I18n,
    config: PartsConfig<PaintEffectList, "shadow" | "glow">,
    onToggle: (part: EffectPart, expanded: boolean) => void,
) {
    const { theme, onChange } = config;
    const parts = createParts(host, i18n, config);
    const { agreed, change, numberRow, colorRows, opacityRow, rowWhile } = parts;

    const points = i18n.t("pageSettings.points");
    const size = i18n.t("effects.size");
    const blur = i18n.t("effects.blur");
    const distance = i18n.t("effects.distance");
    const percent = (max: number, min = 0) => ({ unit: "%", min, max });

    const shadow = (own: PaintEffectList) => shadowOf(own) ?? SHADOW;
    /** A row of an outer shadow alone. */
    const outerRow = (row: Row) => rowWhile((own) => effectChoice("shadow", own) === "outer", row);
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
            outerRow(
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
            outerRow({ el: turns.el, draw: () => turns.show(agreed((own) => shadow(own).rotateWithShape)) }),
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

    const sections = EFFECT_PARTS.map(({ part, label }) => [
        part,
        parts.section({
            label: i18n.t(label),
            choice: (own) => effectChoice(part, own),
            choices: (value) => effectChoices(part, value),
            onPick(value) {
                const accent = atOpacity(accentPaint(theme()), 0.4);
                onChange((own) => ({
                    value: withEffect(own.value, part, value, accent.color),
                    // One turned on is in the color it starts in.
                    hexes: {
                        shadow: shadowOf(own.value) ? own.hexes.shadow : BLACK.hex,
                        glow: own.value.glow ? own.hexes.glow : accent.hex,
                    },
                }));
            },
            rows: rowsOf[part],
            isBare: () => part === "shadow" && agreed((own) => effectChoice(part, own)) === "preset",
            onToggle: (expanded) => onToggle(part, expanded),
        }),
    ]);

    return {
        sections: Object.fromEntries(sections) as Record<EffectPart, Section>,
        show: parts.show,
        destroy: parts.destroy,
    };
}
