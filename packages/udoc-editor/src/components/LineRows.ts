// The Line Options dialog's rows beside its fill's: the line's weight and dashes,
// its compound type, cap and join, and the arrowhead at each end of one that has
// ends. They edit a copy of the line's look, which the dialog reads and previews.

import {
    createButton,
    createDropdownButton,
    createMenuItem,
    createSegmentButton,
    on,
} from "@docmentis/udoc-ui/internal";
import type { DropdownButton } from "@docmentis/udoc-ui/internal";
import type { PaintLineEndSize, PaintLineEndType, PaintPresetDash } from "@docmentis/udoc-wasm";
import type { I18n, MessageKey } from "../i18n/index.js";
import { linePicture } from "../line-picture.js";
import type { LineLook } from "../line-picture.js";
import { columns, numberField, numberIn, row, unitLabel } from "./dialog-rows.js";

/** The heaviest line `DrawingML` takes, in points. */
const MAX_WEIGHT = 1584;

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

/** Build the line's rows, calling `onChange` as one is edited. */
export function createLineRows(i18n: I18n, onChange: () => void) {
    let look: LineLook;

    function change(changed: Partial<LineLook>): void {
        look = { ...look, ...changed };
        draw();
        onChange();
    }

    /** A dropdown showing what is picked as a picture, its menu filled by `fill`. */
    function pictureDropdown(label: string, fill: (dd: DropdownButton) => void): DropdownButton {
        const dd: DropdownButton = createDropdownButton(
            { icon: "<svg></svg>", label, field: true },
            {
                menuLabel: label,
                onOpen: () => {
                    dd.menu.replaceChildren();
                    fill(dd);
                },
            },
        );
        return dd;
    }

    /** Show `picture` on `dd`, called `name` after its row's `label`, where it has one. */
    function show(dd: DropdownButton, picture: string, label: string, name: string | null): void {
        dd.trigger.firstElementChild!.outerHTML = picture;
        dd.trigger.title = name === null ? label : `${label}: ${name}`;
        dd.trigger.setAttribute("aria-label", dd.trigger.title);
    }

    /** A row of `dd`'s menu, picking `changed`. */
    function pick(dd: DropdownButton, picture: string, text: string, picked: boolean, changed: () => void): void {
        const item = createMenuItem({ icon: picture, text, role: "menuitem" });
        item.classList.toggle("udoc-menu__item--selected", picked);
        on(item, "click", () => {
            dd.controller.close();
            changed();
        });
        dd.menu.append(item);
    }

    const weightLabel = i18n.t("paint.weight");
    const weight = numberField(weightLabel, 1, 0, MAX_WEIGHT);
    weight.step = "0.25";
    on(weight, "change", () => change({ width: numberIn(weight, look.width ?? 0.75) }));

    const dashesLabel = i18n.t("paint.dashes");
    const dashPicture = (dash: LineLook["dash"]) => linePicture({ width: 1.5, dash }, 64, 16);
    const presetOf = () => (look.dash ? ("preset" in look.dash ? look.dash.preset : null) : "solid");
    const dashes = pictureDropdown(dashesLabel, (dd) => {
        for (const { dash, label } of DASHES) {
            const changed = { dash: { preset: dash } };
            pick(dd, dashPicture(changed.dash), i18n.t(label), dash === presetOf(), () => change(changed));
        }
    });

    const compoundLabel = i18n.t("line.compound");
    const compound = createSegmentButton(
        COMPOUNDS.map(({ value, label }) => ({
            value,
            label: i18n.t(label),
            icon: linePicture({ width: 12, compound: value }, 24, 24),
        })),
        { label: compoundLabel, onSelect: (value) => change({ compound: value }) },
    );

    const capLabel = i18n.t("line.cap");
    const cap = createSegmentButton(
        CAPS.map(({ value, label, drawn }) => ({
            value,
            label: i18n.t(label),
            icon: penGlyph("M-9 12H14", 16, `stroke-linecap="${drawn}"`),
        })),
        { label: capLabel, onSelect: (value) => change({ cap: value }) },
    );

    const joinLabel = i18n.t("line.join");
    const join = createSegmentButton(
        JOINS.map(({ value, label }) => ({
            value,
            label: i18n.t(label),
            icon: penGlyph("M9 30V9H30", 12, `stroke-linejoin="${value}"`),
        })),
        {
            label: joinLabel,
            onSelect: (value) => change({ join: value === "miter" ? { miter: { limit: 8 } } : value }),
        },
    );

    /** The arrowhead at the line's `side`: its menu of heads, over their sizes. */
    function headDropdown(side: "headEnd" | "tailEnd", label: string) {
        const picture = (end: LineLook["headEnd"], width: number) => linePicture({ width: 2, [side]: end }, width, 16);
        const dd = pictureDropdown(label, () => {
            const end = look[side];
            const kind = end?.kind ?? "none";
            for (const head of HEADS) {
                const changed = { width: null, length: null, ...end, kind: head.kind };
                pick(dd, picture(changed, 40), i18n.t(head.label), head.kind === kind, () =>
                    change({ [side]: changed }),
                );
            }
            if (!end || kind === "none") return;
            const sizes = document.createElement("div");
            sizes.className = "udoc-line-rows__sizes";
            for (const [index, [width, length]] of SIZES.flatMap((w) => SIZES.map((l) => [w, l] as const)).entries()) {
                const changed = { kind, width, length };
                const size = createButton({
                    icon: picture(changed, 28),
                    label: i18n.t("line.arrowSize", { index: index + 1 }),
                });
                const picked = width === (end.width ?? "medium") && length === (end.length ?? "medium");
                size.classList.toggle("udoc-btn--selected", picked);
                on(size, "click", () => {
                    dd.controller.close();
                    change({ [side]: changed });
                });
                sizes.append(size);
            }
            dd.menu.append(sizes);
        });
        const draw = () => {
            const kind = look[side]?.kind ?? "none";
            const name = HEADS.find((head) => head.kind === kind)!.label;
            show(dd, picture(look[side], 40), label, i18n.t(name));
        };
        return { dd, draw };
    }
    const startLabel = i18n.t("paint.start");
    const endLabel = i18n.t("paint.end");
    const start = headDropdown("headEnd", startLabel);
    const end = headDropdown("tailEnd", endLabel);
    const headsRow = columns(row(startLabel, start.dd.el), row(endLabel, end.dd.el));
    const dropdowns = [dashes, start.dd, end.dd];

    const el = document.createElement("div");
    el.className = "udoc-line-rows";
    el.append(
        columns(row(weightLabel, weight, unitLabel(i18n.t("pageSettings.points"))), row(dashesLabel, dashes.el)),
        row(compoundLabel, compound.el),
        columns(row(capLabel, cap.el), row(joinLabel, join.el)),
        headsRow,
    );

    /** Bring the controls up to the look as it stands. */
    function draw(): void {
        weight.value = String(Math.round((look.width ?? 0.75) * 100) / 100);
        const preset = DASHES.find(({ dash }) => dash === presetOf());
        show(dashes, dashPicture(look.dash), dashesLabel, preset ? i18n.t(preset.label) : null);
        compound.select(look.compound ?? "single");
        cap.select(look.cap ?? "flat");
        join.select(typeof look.join === "string" ? look.join : "miter");
        start.draw();
        end.draw();
    }

    return {
        el,
        /** Show `opened`, its arrowheads where it `hasEnds`. */
        open(opened: LineLook, hasEnds: boolean): void {
            look = opened;
            headsRow.style.display = hasEnds ? "" : "none";
            draw();
        },
        /** The look as edited. */
        look: () => look,
        /** Close its menus. */
        close(): void {
            for (const dd of dropdowns) dd.controller.close();
        },
        destroy(): void {
            for (const dd of dropdowns) dd.destroy();
        },
    };
}
