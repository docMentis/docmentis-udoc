// What the Format panel's sections of a shape's effects and of its 3-D are built
// with. Each section is a part of them, with what it is beside its heading, None or
// one of the usual ones, over the rows of its numbers and its color, which show what
// the shapes selected all have. A change is one part of what each of them has, which
// keeps the rest.

import { buildOpacityInput } from "@docmentis/udoc-ui/internal";
import type { ThemeSwatch, UIShellHost } from "@docmentis/udoc-ui/internal";
import type { PaintColor } from "@docmentis/udoc-wasm";
import { NONE } from "../effects-edit.js";
import type { EffectChoice } from "../effects-edit.js";
import { shared } from "../fill-edit.js";
import type { I18n } from "../i18n/index.js";
import { colorOpacity } from "../opacity.js";
import type { Shown } from "../worker/protocol.js";
import { createChoice, createNumberField, createSection, formatRow, showWhile } from "./format-rows.js";
import type { NumberLimits, Section } from "./format-rows.js";
import { atOpacity, BLACK, createColorDropdown, recolored } from "./paint-fields.js";
import type { Paint } from "./paint-fields.js";

/** What of a shape the sections give their changes to. */
export interface PartsConfig<T, Of extends string> {
    /** The theme's colors, for the color pickers. */
    theme(): readonly ThemeSwatch[];
    /** Give what each shape shown has what `change` makes of it. */
    onChange(change: (own: Shown<T, Of>) => Shown<T, Of>): void;
}

/** A row that is drawn as what the shapes have changes. */
export interface Row {
    el: HTMLElement;
    draw(): void;
}

/** A section's part: its choices, and its rows. */
interface PartConfig<T> {
    label: string;
    /** What `own` has for it, as the value it is chosen by. */
    choice: (own: T) => string;
    /** What it is chosen from where it is `value`. */
    choices: (value: string | null) => readonly EffectChoice[];
    onPick: (value: string) => void;
    rows: Row[];
    /** Whether what it is has no rows, though it isn't None. */
    isBare?: () => boolean;
    /** Whether it shows. */
    isShown?: () => boolean;
    onToggle: (expanded: boolean) => void;
}

/** Build the rows and the sections of the parts of a `T`, `Of` those with a color. Their
 *  colors are among those `host`'s ribbon keeps as picked lately. */
export function createParts<T, Of extends string>(
    host: Pick<UIShellHost, "recentPaint" | "pushRecent">,
    i18n: I18n,
    { theme, onChange }: PartsConfig<T, Of>,
) {
    let each: readonly Shown<T, Of>[] = [];
    const drawn: Array<() => void> = [];
    const dropdowns: Array<{ destroy(): void }> = [];

    /** What the shapes all have `of` theirs, or null where they differ. */
    const agreed = <V>(of: (own: T) => V): V | null => shared(each.map(({ value }) => of(value)));

    /** Change what each shape has. */
    const change = (changed: (own: T) => T): void => onChange((own) => ({ ...own, value: changed(own.value) }));

    function numberRow(
        label: string,
        limits: NumberLimits,
        read: (own: T) => number,
        write: (own: T, value: number) => T,
    ): Row {
        const field = createNumberField(label, limits, (value) => change((own) => write(own, value)));
        return { el: formatRow(label, field.el), draw: () => field.show(agreed(read)) };
    }

    /** A select offering `choices`, with what the shapes have picked. */
    function choiceOf(
        label: string,
        read: (own: T) => string,
        choices: (value: string | null) => readonly EffectChoice[],
        onPick: (value: string) => void,
    ): Row {
        const select = createChoice(i18n, label, onPick);
        dropdowns.push(select);
        return {
            el: select.el,
            draw() {
                const value = agreed(read);
                select.show(
                    choices(value).map((each) => ({ value: each.value, label: i18n.t(each.label) })),
                    value,
                );
            },
        };
    }

    function choiceRow(
        label: string,
        read: (own: T) => string,
        choices: (value: string | null) => readonly EffectChoice[],
        write: (own: T, value: string) => T,
    ): Row {
        const { el, draw } = choiceOf(label, read, choices, (value) => change((own) => write(own, value)));
        return { el: formatRow(label, el), draw };
    }

    /** An opacity's row, drawn in the color `hex` says. */
    function opacityRow(hex: () => string, read: (own: T) => number, onInput: (opacity: number) => void): Row {
        const input = buildOpacityInput({ i18n, value: 1, onInput });
        return {
            el: formatRow(i18n.t("command.annotationOpacity"), input.el),
            draw() {
                input.setColor(hex());
                input.setValue(agreed(read));
            },
        };
    }

    /** The color of the part `of` names, and its opacity where it has one to set. */
    function colorRows(
        of: Of,
        read: (own: T) => PaintColor,
        write: (own: T, color: PaintColor) => T,
        { opacity = true } = {},
    ): Row[] {
        const paintOf = ({ value, hexes }: Shown<T, Of>): Paint => ({
            color: read(value),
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
                    value: write(own.value, recolored(paintOf(own), paint).color),
                    hexes: { ...own.hexes, [of]: paint.hex },
                })),
        });
        dropdowns.push(dd);
        const color: Row = { el: formatRow(label, dd.el), draw: () => dd.draw() };
        if (!opacity) return [color];
        return [
            color,
            opacityRow(
                () => hex() ?? BLACK.hex,
                (own) => colorOpacity(read(own)),
                (value) =>
                    onChange((own) => ({ ...own, value: write(own.value, atOpacity(paintOf(own), value).color) })),
            ),
        ];
    }

    /** `row`, there while what the shapes all have `is` so. */
    function rowWhile(is: (own: T) => boolean, row: Row): Row {
        return {
            el: row.el,
            draw() {
                showWhile(row.el, agreed(is) === true);
                row.draw();
            },
        };
    }

    function section({ label, choice, choices, onPick, rows, isBare, isShown, onToggle }: PartConfig<T>): Section {
        const beside = choiceOf(label, choice, choices, (value) => {
            onPick(value);
            made.expand(true);
            onToggle(true);
        });
        const made = createSection(label, { beside: beside.el, rows: rows.map(({ el }) => el), onToggle });
        drawn.push(() => {
            const value = agreed(choice);
            showWhile(made.el, each.length > 0 && isShown?.() !== false);
            made.setEmpty(value === null || value === NONE.value || isBare?.() === true);
            for (const row of [beside, ...rows]) row.draw();
        });
        return made;
    }

    return {
        agreed,
        change,
        numberRow,
        choiceRow,
        opacityRow,
        colorRows,
        rowWhile,
        section,
        /** Show what `shown`, the shapes selected, each have: none hides the sections. */
        show(shown: readonly Shown<T, Of>[]): void {
            each = shown;
            for (const draw of drawn) draw();
        },
        destroy(): void {
            for (const dd of dropdowns) dd.destroy();
        },
    };
}
