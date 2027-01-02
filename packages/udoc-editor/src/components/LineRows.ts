// The Format panel's Line section's rows under its fill's: the line's weight and
// dashes, the arrowhead at each end of one that has ends, and, in a part of its own,
// its cap, join and compound type. Each change is one part of every line selected,
// which keeps the rest of what it has.

import {
    createButton,
    createDropdownButton,
    createMenuItem,
    createSegmentButton,
    on,
} from "@docmentis/udoc-ui/internal";
import type { DropdownButton } from "@docmentis/udoc-ui/internal";
import type { PaintLine, PaintLineEndSize, PaintLineEndType, PaintPresetDash } from "@docmentis/udoc-wasm";
import { shared } from "../fill-edit.js";
import type { I18n, MessageKey } from "../i18n/index.js";
import { joinOf, linePicture } from "../line-picture.js";
import type { LineLook } from "../line-picture.js";
import { createNumberField, createSection, formatRow, showWhile } from "./format-rows.js";

/** The heaviest line `DrawingML` takes, in points. */
const MAX_WEIGHT = 1584;

/** What a weight steps by, in points, as in PowerPoint's field. */
const WEIGHT_STEP = 0.25;

/** The dashes, from the Dashes menu's own to the shorter and longer ones beyond it. */
const DASHES: readonly { dash: PaintPresetDash; label: MessageKey }[] = [
    { dash: "solid", label: "paint.solid" },
    { dash: "dash", label: "paint.dashed" },
    { dash: "dot", label: "paint.dotted" },
    { dash: "dashDot", label: "paint.dashDot" },
    { dash: "systemDash", label: "line.shortDash" },
    { dash: "systemDot", label: "line.shortDot" },
    { dash: "systemDashDot", label: "line.shortDashDot" },
    { dash: "systemDashDotDot", label: "line.shortDashDotDot" },
    { dash: "largeDash", label: "line.longDash" },
    { dash: "largeDashDot", label: "line.longDashDot" },
    { dash: "largeDashDotDot", label: "line.longDashDotDot" },
];

const COMPOUNDS = [
    { value: "single", label: "line.single" },
    { value: "double", label: "line.double" },
    { value: "thickThin", label: "line.thickThin" },
    { value: "thinThick", label: "line.thinThick" },
    { value: "triple", label: "line.triple" },
] as const;

const CAPS = [
    { value: "flat", label: "line.capFlat", drawn: "butt" },
    { value: "square", label: "line.capSquare", drawn: "square" },
    { value: "round", label: "line.capRound", drawn: "round" },
] as const;

const JOINS = [
    { value: "miter", label: "line.joinMiter" },
    { value: "round", label: "line.joinRound" },
    { value: "bevel", label: "line.joinBevel" },
] as const;

/** The arrowheads, in the Start and End menus' order. */
const HEADS: readonly { kind: PaintLineEndType; label: MessageKey }[] = [
    { kind: "none", label: "lineEnding.none" },
    { kind: "arrow", label: "lineEnding.openArrow" },
    { kind: "triangle", label: "lineEnding.closedArrow" },
    { kind: "stealth", label: "line.stealthArrow" },
    { kind: "oval", label: "lineEnding.circle" },
    { kind: "diamond", label: "lineEnding.diamond" },
];

const SIZES: readonly PaintLineEndSize[] = ["small", "medium", "large"];

/** A wide pen's end, or its turn, over the path it follows: a cap's glyph, and a join's. */
function penGlyph(d: string, width: number, style: string): string {
    return (
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">` +
        `<path d="${d}" stroke-width="${width}" ${style} opacity="0.35"/><path d="${d}" stroke-width="1.5"/></svg>`
    );
}

/** Build the line's rows, giving each part changed to `onChange`. */
export function createLineRows(i18n: I18n, onChange: (changed: Partial<PaintLine>) => void) {
    let lines: readonly Partial<LineLook>[] = [];

    /** What the lines all have `of` theirs, or null where they differ. */
    const agreed = <T>(of: (line: Partial<LineLook>) => T): T | null => shared(lines.map(of));

    /** A dropdown showing what is picked as a picture, its menu filled by `fill`. */
    function pictureDropdown(label: string, fill: (dd: DropdownButton) => void): DropdownButton {
        const dd: DropdownButton = createDropdownButton(
            { icon: "<svg></svg>", label, field: true },
            {
                menuLabel: label,
                floats: true,
                onOpen: () => {
                    dd.menu.replaceChildren();
                    fill(dd);
                },
            },
        );
        return dd;
    }

    /** Show `picture` on `dd`, called `name` after its row's `label`: neither, where the lines differ. */
    function show(dd: DropdownButton, picture: string | null, label: string, name: string | null): void {
        dd.trigger.firstElementChild!.outerHTML = picture ?? `<svg viewBox="0 0 64 16"></svg>`;
        dd.trigger.title = name === null ? label : `${label}: ${name}`;
        dd.trigger.setAttribute("aria-label", dd.trigger.title);
    }

    /** A row of `dd`'s menu, picking `changed`. */
    function pick(dd: DropdownButton, picture: string, text: string, picked: boolean, changed: Partial<PaintLine>) {
        const item = createMenuItem({ icon: picture, text, role: "menuitemradio" });
        item.setAttribute("aria-checked", String(picked));
        item.classList.toggle("udoc-menu__item--selected", picked);
        on(item, "click", () => {
            dd.controller.close();
            onChange(changed);
        });
        dd.menu.append(item);
    }

    const weightLabel = i18n.t("paint.weight");
    const weights = { unit: i18n.t("pageSettings.points"), max: MAX_WEIGHT, step: WEIGHT_STEP };
    const weight = createNumberField(weightLabel, weights, (width) => onChange({ width }));

    const dashesLabel = i18n.t("paint.dashes");
    const dashPicture = (dash: LineLook["dash"]) => linePicture({ width: 1.5, dash }, 64, 16);
    const presetOf = ({ dash }: Partial<LineLook>) => (dash ? ("preset" in dash ? dash.preset : null) : "solid");
    const dashes = pictureDropdown(dashesLabel, (dd) => {
        const preset = agreed(presetOf);
        for (const { dash, label } of DASHES) {
            const changed = { dash: { preset: dash } };
            pick(dd, dashPicture(changed.dash), i18n.t(label), dash === preset, changed);
        }
    });

    const compoundLabel = i18n.t("line.compound");
    const compound = createSegmentButton<PaintLine["compound"]>(
        COMPOUNDS.map(({ value, label }) => ({
            value,
            label: i18n.t(label),
            icon: linePicture({ width: 12, compound: value }, 24, 24),
        })),
        { label: compoundLabel, onSelect: (value) => onChange({ compound: value }) },
    );

    const capLabel = i18n.t("line.cap");
    const cap = createSegmentButton<PaintLine["cap"]>(
        CAPS.map(({ value, label, drawn }) => ({
            value,
            label: i18n.t(label),
            icon: penGlyph("M-9 12H14", 16, `stroke-linecap="${drawn}"`),
        })),
        { label: capLabel, onSelect: (value) => onChange({ cap: value }) },
    );

    const joinLabel = i18n.t("line.join");
    const join = createSegmentButton<(typeof JOINS)[number]["value"] | null>(
        JOINS.map(({ value, label }) => ({
            value,
            label: i18n.t(label),
            icon: penGlyph("M9 30V9H30", 12, `stroke-linejoin="${value}"`),
        })),
        {
            label: joinLabel,
            onSelect: (value) => onChange({ join: value === "miter" ? { miter: { limit: 8 } } : value }),
        },
    );

    /** The arrowhead at the line's `side`: its menu of heads, over their sizes. */
    function headDropdown(side: "headEnd" | "tailEnd", label: string) {
        const picture = (end: LineLook["headEnd"], width: number) => linePicture({ width: 2, [side]: end }, width, 16);
        const kindOf = (line: Partial<LineLook>) => line[side]?.kind ?? "none";
        const dd = pictureDropdown(label, () => {
            const end = agreed((line) => line[side] ?? null);
            const kind = agreed(kindOf);
            for (const head of HEADS) {
                const changed = { width: null, length: null, ...end, kind: head.kind };
                pick(dd, picture(changed, 40), i18n.t(head.label), head.kind === kind, { [side]: changed });
            }
            if (!end || !kind || kind === "none") return;
            const sizes = document.createElement("div");
            sizes.className = "udoc-format__sizes";
            sizes.setAttribute("role", "group");
            sizes.setAttribute("aria-label", i18n.t("line.arrowSizes"));
            for (const [index, [width, length]] of SIZES.flatMap((w) => SIZES.map((l) => [w, l] as const)).entries()) {
                const changed = { kind, width, length };
                const size = createButton({
                    icon: picture(changed, 28),
                    label: i18n.t("line.arrowSize", { index: index + 1 }),
                });
                const picked = width === (end.width ?? "medium") && length === (end.length ?? "medium");
                size.setAttribute("role", "menuitemradio");
                size.setAttribute("aria-checked", String(picked));
                size.classList.toggle("udoc-btn--selected", picked);
                on(size, "click", () => {
                    dd.controller.close();
                    onChange({ [side]: changed });
                });
                sizes.append(size);
            }
            dd.menu.append(sizes);
        });
        const draw = () => {
            const head = HEADS.find(({ kind }) => kind === agreed(kindOf));
            const shown =
                agreed((line) => line[side] ?? null) ?? (head && { kind: head.kind, width: null, length: null });
            show(dd, head ? picture(shown ?? null, 40) : null, label, head ? i18n.t(head.label) : null);
        };
        return { dd, row: formatRow(label, dd.el), draw };
    }
    const heads = [headDropdown("headEnd", i18n.t("paint.start")), headDropdown("tailEnd", i18n.t("paint.end"))];
    const dropdowns = [dashes, ...heads.map(({ dd }) => dd)];

    const part = createSection([capLabel, joinLabel, compoundLabel].join(", "), {
        rows: [formatRow(capLabel, cap.el), formatRow(joinLabel, join.el), formatRow(compoundLabel, compound.el)],
    });
    part.el.classList.add("udoc-format__section--part");

    const el = document.createElement("div");
    el.className = "udoc-format__rows udoc-format__line";
    el.append(
        formatRow(weightLabel, weight.el),
        formatRow(dashesLabel, dashes.el),
        ...heads.map(({ row }) => row),
        part.el,
    );

    return {
        el,
        /** Show `each` of the lines, null for no line, with arrowheads where they have `ends`. */
        show(each: readonly (PaintLine | null)[], ends: boolean): void {
            lines = each.map((line) => line ?? {});
            weight.show(agreed((line) => line.width ?? 0.75));
            const preset = agreed(presetOf);
            const named = DASHES.find(({ dash }) => dash === preset);
            const dash = agreed((line) => line.dash ?? { preset: "solid" as const });
            show(dashes, dash && dashPicture(dash), dashesLabel, named ? i18n.t(named.label) : null);
            compound.select(agreed((line) => line.compound ?? "single"));
            cap.select(agreed((line) => line.cap ?? "flat"));
            join.select(agreed(joinOf));
            for (const head of heads) {
                showWhile(head.row, ends);
                head.draw();
            }
        },
        destroy(): void {
            for (const dd of dropdowns) dd.destroy();
        },
    };
}
