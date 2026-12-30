// The per-page settings dialog, opened from a page's control rail (its resize
// button) and as a PDF's Page tab's Resize Page. A modal — backdrop + centered
// dialog — that lets the user read and change one page's size (a named preset or
// a custom width × height in inches / millimetres / points) and layout (portrait
// or landscape). Apply commits them and closes it.
//
// Storeless and imperative: mounted once and reused across pages. `open(ctx)`
// seeds it with a page's current size and the callback that turns an Apply into a
// page edit; it owns no document state of its own. Its paper sizes and units are
// a word document's Page Setup's too.

import { ICON_CLEAR, on } from "@docmentis/udoc-ui/internal";
import type { I18n, MessageKey } from "../i18n/index.js";
import { dialogSelect, numberField, numberInput, selectField } from "./dialog-fields.js";
import type { Choices } from "./dialog-fields.js";

/** The unit the width/height fields are shown and entered in. */
export type Unit = "in" | "mm" | "pt";

/** Document points per unit — points are the engine's native page unit. */
export const PT_PER_UNIT: Record<Unit, number> = {
    in: 72,
    mm: 72 / 25.4,
    pt: 1,
};

/** Decimal places shown per unit (points are whole). */
export const UNIT_DECIMALS: Record<Unit, number> = { in: 2, mm: 1, pt: 0 };

/** What a measure steps by, in each unit. */
export const UNIT_STEPS: Record<Unit, number> = { in: 0.1, mm: 1, pt: 1 };

/** What the unit dropdown calls each unit. */
export const UNIT_LABELS: Record<Unit, MessageKey> = {
    in: "pageSettings.inches",
    mm: "pageSettings.millimeters",
    pt: "pageSettings.points",
};

/** The units, as the dropdown lists them. */
export const UNITS: Choices<Unit> = [
    ["in", UNIT_LABELS.in],
    ["mm", UNIT_LABELS.mm],
    ["pt", UNIT_LABELS.pt],
];

/** A named page size, in points, portrait (height ≥ width). */
export interface Preset {
    name: string;
    label: MessageKey;
    width: number;
    height: number;
}

/** The common page sizes offered in the preset dropdown. */
export const PRESETS: Preset[] = [
    { name: "Letter", label: "pageSize.letter", width: 612, height: 792 },
    { name: "Legal", label: "pageSize.legal", width: 612, height: 1008 },
    { name: "Tabloid", label: "pageSize.tabloid", width: 792, height: 1224 },
    { name: "A3", label: "pageSize.a3", width: 841.89, height: 1190.55 },
    { name: "A4", label: "pageSize.a4", width: 595.28, height: 841.89 },
    { name: "A5", label: "pageSize.a5", width: 419.53, height: 595.28 },
];

/** The preset dropdown's choices: the sizes by name, then Custom. */
export const PRESET_CHOICES: Choices<string> = [
    ...PRESETS.map((preset) => [preset.name, preset.label] as const),
    ["Custom", "pageSize.custom"],
];

/** Two sizes count as the same preset within half a point either way. */
export const MATCH_TOLERANCE = 0.5;

/** What `open` needs: the page being edited and how to apply changes to it. */
export interface PageSettingsContext {
    /** 0-based page index. */
    index: number;
    /** Current media-box width in points (rotation-independent). */
    width: number;
    /** Current media-box height in points. */
    height: number;
    /** Resize the page to `width` × `height` points (one undo step). */
    onResize: (width: number, height: number) => void;
}

function fmtLen(pt: number, unit: Unit): string {
    return (pt / PT_PER_UNIT[unit]).toFixed(UNIT_DECIMALS[unit]);
}

function parseLen(text: string, unit: Unit): number | null {
    const n = parseFloat(text);
    if (!isFinite(n) || n <= 0) return null;
    return n * PT_PER_UNIT[unit];
}

/** The preset matching `width` × `height` (either orientation), or null. */
export function matchPreset(width: number, height: number): Preset | null {
    const near = (a: number, b: number) => Math.abs(a - b) <= MATCH_TOLERANCE;
    return (
        PRESETS.find(
            (p) => (near(p.width, width) && near(p.height, height)) || (near(p.width, height) && near(p.height, width)),
        ) ?? null
    );
}

/** The label above a control. */
function fieldLabel(text: string): HTMLSpanElement {
    const label = document.createElement("span");
    label.className = "udoc-page-modal__field-label";
    label.textContent = text;
    return label;
}

/**
 * Build the page-settings modal. The returned handle is mounted once by the
 * shell; `open` re-seeds it for whichever page's rail was clicked.
 */
export function createPageSettingsModal(i18n: I18n) {
    const el = document.createElement("div");
    el.className = "udoc-page-modal";
    el.style.display = "none";

    const backdrop = document.createElement("div");
    backdrop.className = "udoc-page-modal__backdrop";

    const dialog = document.createElement("div");
    dialog.className = "udoc-page-modal__dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");

    // --- header ---
    const header = document.createElement("div");
    header.className = "udoc-page-modal__header";
    const heading = document.createElement("h2");
    heading.className = "udoc-page-modal__heading";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "udoc-page-modal__close";
    closeBtn.setAttribute("aria-label", i18n.t("common.close"));
    closeBtn.title = i18n.t("common.close");
    closeBtn.innerHTML = ICON_CLEAR;
    header.append(heading, closeBtn);

    const body = document.createElement("div");
    body.className = "udoc-page-modal__body";

    // --- size section ---
    const presetSelect = dialogSelect(i18n, "pageSettings.pageSize", PRESET_CHOICES, (name) => {
        const preset = PRESETS.find((p) => p.name === name);
        if (preset) {
            // Keep the page's current orientation when swapping in a preset.
            const landscape = isLandscape();
            widthPt = landscape ? preset.height : preset.width;
            heightPt = landscape ? preset.width : preset.height;
        }
        render();
    });

    const dims = document.createElement("div");
    dims.className = "udoc-page-modal__dims";
    const widthInput = numberInput("decimal");
    const heightInput = numberInput("decimal");
    const steps = () => ({ step: UNIT_STEPS[unit], min: UNIT_STEPS[unit] });

    const unitSelect = dialogSelect(i18n, "pageSettings.units", UNITS, (picked) => {
        unit = picked;
        render();
    });
    const unitField = selectField(unitSelect);
    unitField.classList.add("udoc-page-modal__unit");
    dims.append(
        numberField(i18n.t("pageSettings.width"), widthInput, steps),
        numberField(i18n.t("pageSettings.height"), heightInput, steps),
        unitField,
    );
    // Which of the page's sizes they are, said in full.
    widthInput.setAttribute("aria-label", i18n.t("pageSettings.pageWidth"));
    heightInput.setAttribute("aria-label", i18n.t("pageSettings.pageHeight"));

    // --- layout section ---
    const portraitBtn = document.createElement("button");
    portraitBtn.type = "button";
    portraitBtn.className = "udoc-page-modal__orient-btn";
    portraitBtn.textContent = i18n.t("pageSettings.portrait");
    const landscapeBtn = document.createElement("button");
    landscapeBtn.type = "button";
    landscapeBtn.className = "udoc-page-modal__orient-btn";
    landscapeBtn.textContent = i18n.t("pageSettings.landscape");
    const layoutLabel = i18n.t("pageSettings.layout");
    const orient = document.createElement("div");
    orient.className = "udoc-page-modal__orient";
    orient.setAttribute("role", "group");
    orient.setAttribute("aria-label", layoutLabel);
    orient.append(portraitBtn, landscapeBtn);
    const layout = document.createElement("div");
    layout.className = "udoc-page-modal__field udoc-page-modal__row";
    layout.append(fieldLabel(layoutLabel), orient);

    // --- footer ---
    const footer = document.createElement("div");
    footer.className = "udoc-page-modal__footer";
    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.className = "udoc-page-modal__apply";
    applyBtn.textContent = i18n.t("pageSettings.applySize");
    footer.appendChild(applyBtn);

    body.append(selectField(presetSelect), dims, layout);
    dialog.append(header, body, footer);
    el.append(backdrop, dialog);

    // --- state ---
    // Width/height the fields currently represent, in points. `unit` persists
    // across opens so a user's chosen unit sticks for the session.
    let widthPt = 612;
    let heightPt = 792;
    let unit: Unit = "in";
    let ctx: PageSettingsContext | null = null;
    let isOpen = false;
    const unsubEvents: Array<() => void> = [];

    /** Whether the fields are wider than tall, past what measuring a page's size
     *  off the screen leaves on a square one. */
    function isLandscape(): boolean {
        return widthPt - heightPt > MATCH_TOLERANCE;
    }

    /** Reflect the current points/unit into the inputs, preset, orientation. */
    function render(): void {
        widthInput.value = fmtLen(widthPt, unit);
        heightInput.value = fmtLen(heightPt, unit);
        unitSelect.value = unit;
        const preset = matchPreset(widthPt, heightPt);
        presetSelect.value = preset ? preset.name : "Custom";
        const landscape = isLandscape();
        portraitBtn.classList.toggle("udoc-page-modal__orient-btn--selected", !landscape);
        landscapeBtn.classList.toggle("udoc-page-modal__orient-btn--selected", landscape);
    }

    /** Commit an edited field, falling back to the prior value if unparseable. */
    function commitInput(input: HTMLInputElement, set: (pt: number) => void): void {
        const pt = parseLen(input.value, unit);
        if (pt !== null) set(pt);
        render();
    }

    on(widthInput, "change", () => commitInput(widthInput, (pt) => (widthPt = pt)));
    on(heightInput, "change", () => commitInput(heightInput, (pt) => (heightPt = pt)));

    /** Force orientation by swapping the dimensions if needed. */
    function setOrientation(landscape: boolean): void {
        if (isLandscape() !== landscape) [widthPt, heightPt] = [heightPt, widthPt];
        render();
    }
    on(portraitBtn, "click", () => setOrientation(false));
    on(landscapeBtn, "click", () => setOrientation(true));

    /** Resize the page, unless nothing changed: its size as opened was measured
     *  off the screen, which writing back would nudge. */
    function apply(): void {
        if (ctx && (widthPt !== ctx.width || heightPt !== ctx.height)) ctx.onResize(widthPt, heightPt);
        close();
    }
    on(applyBtn, "click", apply);
    for (const input of [widthInput, heightInput]) {
        on(input, "keydown", (e) => {
            if ((e as KeyboardEvent).key === "Enter") {
                e.preventDefault();
                input.dispatchEvent(new Event("change"));
                apply();
            }
        });
    }

    on(closeBtn, "click", () => close());
    on(backdrop, "click", () => close());

    function open(context: PageSettingsContext): void {
        ctx = context;
        widthPt = context.width;
        heightPt = context.height;
        heading.textContent = i18n.t("pageSettings.title", { page: context.index + 1 });
        dialog.setAttribute("aria-label", i18n.t("pageControls.resizeLabel", { page: context.index + 1 }));
        render();
        isOpen = true;
        el.style.display = "";
        widthInput.focus();
        widthInput.select();
    }

    function close(): void {
        if (!isOpen) return;
        isOpen = false;
        ctx = null;
        el.style.display = "none";
    }

    function mount(parent: HTMLElement): void {
        parent.appendChild(el);
        const onKeydown = (e: KeyboardEvent) => {
            if (isOpen && e.key === "Escape") {
                e.stopPropagation();
                close();
            }
        };
        document.addEventListener("keydown", onKeydown);
        unsubEvents.push(() => document.removeEventListener("keydown", onKeydown));
    }

    function destroy(): void {
        for (const off of unsubEvents) off();
        el.remove();
    }

    return { el, mount, open, close, destroy };
}

export type PageSettingsModal = ReturnType<typeof createPageSettingsModal>;
