// The Format panel, the right panel's Format tab: the fill, the line, the effects and
// the 3-D of what is selected, a section each, or a slide's background with nothing selected
// on it. A change goes to it as it is made, a whole drag one undo step, so the panel
// needs no preview, and nothing to apply. It follows the selection and the document,
// but while it is itself changing them.

import { createButton, on } from "@docmentis/udoc-ui/internal";
import type { ExtensionPanelView, UIState } from "@docmentis/udoc-ui/internal";
import { CELL_FILL } from "../cell-fill.js";
import type { EditHost } from "../edit-client.js";
import type { EffectPart } from "../effects-edit.js";
import type { FillOptions } from "../fill-edit.js";
import { formatKind, giveEveryBackground, giveFormat, readFormat, resetBackgrounds } from "../format-target.js";
import type { FormatItem, FormatKind, FormatPart } from "../format-target.js";
import type { I18n } from "../i18n/index.js";
import { changedDrawingLine } from "../line-edit.js";
import { linesHaveEnds, themeIn } from "../paint.js";
import type { PaintMemory } from "../paint.js";
import { editState } from "../state.js";
import { createEffectSections } from "./EffectSections.js";
import { createFillSection } from "./FillSection.js";
import { showWhile } from "./format-rows.js";
import type { Section } from "./format-rows.js";
import { historyOf, runHistory } from "./history-keys.js";
import { createLineRows } from "./LineRows.js";
import { createThreeDSections } from "./ThreeDSections.js";
import type { ThreeDSection } from "./ThreeDSections.js";

/** The panel's sections: a slide's background, and cells, are its fill. */
export type FormatSection = "fill" | "line" | EffectPart | ThreeDSection;

/** The panel, while it is open. */
export interface FormatPanel extends ExtensionPanelView {
    /** Open `section` and take the focus to it, once what is selected is shown. */
    reveal(section: FormatSection): void;
}

/** What shows a kind of what is formatted. */
interface Shown {
    sections: Partial<Record<FormatSection, Section>>;
    /** What stands under the sections. */
    foot: HTMLElement[];
    draw(items: readonly FormatItem[], fresh: boolean): void;
    destroy(): void;
}

/** Build the panel over what `host` has selected, `expanded` its sections that are
 *  open, kept as they are opened and closed. A shape with no line gets one of
 *  `memory`'s weight and dash. */
export function createFormatPanel(
    host: EditHost,
    i18n: I18n,
    memory: PaintMemory,
    expanded: Set<FormatSection>,
): FormatPanel {
    const { store, client, edit } = host;
    const el = document.createElement("div");
    el.className = "udoc-format";
    el.setAttribute("role", "form");
    el.setAttribute("aria-label", i18n.t("format.title"));
    const nothing = document.createElement("div");
    nothing.className = "udoc-panel-placeholder";
    nothing.textContent = i18n.t("format.nothing");

    // --- what is formatted ---
    // Undefined until it is first read.
    let kind: FormatKind | null | undefined;
    let items: readonly FormatItem[] = [];
    let shown: Shown | null = null;
    let asked: FormatSection | null = null;

    // --- edits under way ---
    // The parts changed and not yet sent, one edit being under way at a time: the
    // last a drag comes to is what follows it.
    const changed = new Set<FormatPart>();
    let sending = false;
    // While a slider or a number's stepper is held, by the pointer or a key, or an
    // opacity typed, its edits are one undo step.
    let held: "slider" | "opacity" | null = null;
    let grouped = false;
    // Whether the panel's own edit is what there is to read, and whether anything is.
    let own = false;
    let stale = false;
    let reading = 0;
    let destroyed = false;
    const busy = () => sending || held !== null;

    /** Change `part` of each item that has one, and send it. */
    function change<P extends FormatPart>(
        part: P,
        changedPart: (own: Exclude<FormatItem[P], undefined>) => FormatItem[P],
    ) {
        items = items.map((item) => {
            const has = item[part] as Exclude<FormatItem[P], undefined> | undefined;
            return has === undefined ? item : { ...item, [part]: changedPart(has) };
        });
        changed.add(part);
        own = true;
        shown?.draw(items, false);
        void send();
    }

    async function send(): Promise<void> {
        if (sending) return;
        sending = true;
        try {
            while (changed.size > 0 && kind) {
                const [of, given, parts] = [kind, items, new Set(changed)];
                changed.clear();
                if (held && !grouped) {
                    grouped = true;
                    edit.undoGroup(true);
                }
                await host.commit(() => giveFormat(host, of, given, parts));
            }
        } finally {
            changed.clear();
            sending = false;
            settle();
        }
    }

    /** Once nothing is held or being sent, end the undo step, and read what came of it. */
    function settle(): void {
        if (busy()) return;
        if (grouped) edit.undoGroup(false);
        grouped = false;
        if (own || stale) void read();
    }

    function release(): void {
        if (!held) return;
        held = null;
        settle();
    }

    /** Show what is selected as it now is: once the panel's own edits are done. */
    async function read(): Promise<void> {
        stale = busy();
        if (stale || destroyed) return;
        const state = store.getState();
        const next = formatKind(state);
        const at = ++reading;
        const found = next ? await readFormat(host, state, next) : [];
        if (at !== reading || destroyed) return;
        // One changed since is read again once that is done.
        stale = busy();
        if (!stale) show(next, found);
    }

    function show(next: FormatKind | null, found: readonly FormatItem[]): void {
        const same = next === kind && found.length === items.length && found.every(({ id }, i) => id === items[i]!.id);
        const fresh = !same || !own;
        own = false;
        if (next !== kind) {
            const focused = el.contains(document.activeElement);
            shown?.destroy();
            shown = next && build(next);
            el.replaceChildren(
                nothing,
                ...Object.values(shown?.sections ?? {}).map(({ el }) => el),
                ...(shown?.foot ?? []),
            );
            // What held the focus is gone: it stays in the panel, whose keys are its own.
            if (focused) asked ??= "fill";
        }
        kind = next;
        if (!same || JSON.stringify(found) !== JSON.stringify(items)) {
            items = found;
            shown?.draw(items, fresh);
        }
        showWhile(nothing, found.length === 0);
        for (const each of shown?.foot ?? []) showWhile(each, found.length > 0);
        if (asked) focus(asked);
        asked = null;
    }

    function focus(asked: FormatSection): void {
        const section = shown?.sections[asked] ?? shown?.sections.fill;
        section?.expand(true);
        section?.heading.focus({ preventScroll: true });
        section?.el.scrollIntoView({ block: "nearest" });
    }

    // --- its sections ---
    const theme = () => themeIn(store.getState());
    const stage = async (file: File) => (await edit.stageImage(new Uint8Array(await file.arrayBuffer()), file.type)).id;
    const onToggle = (section: FormatSection) => (open: boolean) => {
        if (open) expanded.add(section);
        else expanded.delete(section);
    };

    /** What shows `kind`: its sections, open as they were left. */
    function build(kind: FormatKind): Shown {
        const built = kind === "shapes" ? shapeSections() : fillAlone(kind);
        for (const [name, section] of Object.entries(built.sections)) {
            section.expand(expanded.has(name as FormatSection));
        }
        return built;
    }

    /** The one section of what only a fill is formatted of. */
    function fillAlone(kind: Exclude<FormatKind, "shapes">): Shown {
        const kinds = ["solid", "gradient", "pattern", "picture"] as const;
        const options: Record<typeof kind, FillOptions> = {
            background: { kinds },
            tableCells: { kinds: ["none", ...kinds] },
            cells: CELL_FILL,
        };
        const isBackground = kind === "background";
        const fill = createFillSection(host, i18n, {
            label: i18n.t(isBackground ? "command.slideBackground" : "command.shapeFillColor"),
            options: options[kind],
            theme,
            stage,
            onChange: (made) => change("fill", made),
            onToggle: onToggle("fill"),
        });
        return {
            sections: { fill },
            foot: isBackground ? [backgroundButtons()] : [],
            draw: (items, fresh) =>
                fill.show(
                    items.map((item) => item.fill ?? null),
                    fresh,
                ),
            destroy: () => fill.destroy(),
        };
    }

    /** Reset Background, and Apply to All. */
    function backgroundButtons(): HTMLElement {
        const buttons = document.createElement("div");
        buttons.className = "udoc-format__buttons";
        const button = (label: string, press: () => void): void => {
            const made = createButton({ text: label, label, className: "udoc-format__button" });
            on(made, "click", press);
            buttons.append(made);
        };
        button(i18n.t("background.reset"), () => void resetBackgrounds(host, items));
        button(i18n.t("fill.applyToAll"), () => {
            const fill = items[0]?.fill;
            if (fill) void giveEveryBackground(host, fill.fill);
        });
        return buttons;
    }

    function shapeSections(): Shown {
        const kinds = ["none", "solid", "gradient", "pattern"] as const;
        // A picture is one only a deck takes, as only it brings an image in.
        const pictures = store.getState().docType === "presentation" ? (["picture"] as const) : [];
        const fill = createFillSection(host, i18n, {
            label: i18n.t("command.shapeFillColor"),
            options: { kinds: [...kinds, ...pictures], rotates: true },
            theme,
            stage,
            onChange: (made) => change("fill", made),
            onToggle: onToggle("fill"),
        });
        const fallback = { fill: "none", ...memory.lastStroke } as const;
        const rows = createLineRows(i18n, (made) =>
            change("line", ({ line, colors }) => ({ line: changedDrawingLine(line, made, fallback), colors })),
        );
        const line = createFillSection(host, i18n, {
            label: i18n.t("command.shapeStrokeColor"),
            options: { kinds, rotates: true, line: true },
            theme,
            stage,
            onChange: (made) =>
                change("line", ({ line, colors }) => {
                    const paint = made({ fill: line?.fill ?? "none", colors });
                    return { line: changedDrawingLine(line, { fill: paint.fill }, fallback), colors: paint.colors };
                }),
            onToggle: onToggle("line"),
            more: [rows.el],
        });
        const toggled = (section: FormatSection, open: boolean) => onToggle(section)(open);
        const effects = createEffectSections(
            host,
            i18n,
            { theme, onChange: (made) => change("effects", made) },
            toggled,
        );
        const threeD = createThreeDSections(host, i18n, { theme, onChange: (made) => change("threeD", made) }, toggled);
        return {
            sections: { fill, line, ...effects.sections, ...threeD.sections },
            foot: [],
            draw(items, fresh) {
                const fills = items.flatMap((item) => (item.fill === undefined ? [] : [item.fill]));
                const lines = items.flatMap((item) => item.line ?? []);
                showWhile(fill.el, fills.length > 0);
                showWhile(line.el, lines.length > 0);
                fill.show(fills, fresh);
                line.show(
                    lines.map(({ line, colors }) => ({ fill: line?.fill ?? "none", colors })),
                    fresh,
                );
                rows.show(
                    lines.map((own) => own.line),
                    linesHaveEnds(store.getState()),
                );
                effects.show(items.flatMap((item) => item.effects ?? []));
                threeD.show(items.flatMap((item) => item.threeD ?? []));
            },
            destroy() {
                fill.destroy();
                line.destroy();
                rows.destroy();
                effects.destroy();
                threeD.destroy();
            },
        };
    }

    // --- its keys, its sliders and its steppers ---
    const isIn = (e: Event, selector: string) => (e.target as Element).closest(selector) !== null;
    const isCommand = (e: KeyboardEvent) => e.ctrlKey || e.metaKey;
    /** Whether `e` steps a number by its arrow keys, as its buttons do. */
    const isStep = (e: KeyboardEvent) =>
        (e.key === "ArrowUp" || e.key === "ArrowDown") && isIn(e, "input") && !isIn(e, ".udoc-opacity-input");
    /** Hold `as` from here on, as another step than what was. */
    const hold = (as: typeof held): void => {
        if (held === as) return;
        release();
        held = as;
    };
    // On their way down: before the slider makes its first change, which is of the step.
    const holds = {
        pointerdown: (e: Event) =>
            isIn(e, '[role="slider"], .udoc-toolbar__menu-field .udoc-stepper') && hold("slider"),
        keydown(e: Event) {
            const steps = isIn(e, '[role="slider"]') || isStep(e as KeyboardEvent);
            if (steps && !isCommand(e as KeyboardEvent)) hold("slider");
        },
        input: (e: Event) => isIn(e, ".udoc-opacity-input") && hold("opacity"),
    };
    for (const [type, listener] of Object.entries(holds)) el.addEventListener(type, listener, true);
    const letGo = () => held === "slider" && release();
    const entered = () => held === "opacity" && release();
    on(el, "change", entered);
    on(el, "focusout", entered);
    on(el, "keydown", (e) => {
        const command = isCommand(e);
        const op = historyOf(e);
        if (op && e.target instanceof HTMLInputElement) {
            e.preventDefault();
            release();
            runHistory(host, op);
        }
        // A key pressed in the panel is its own: the shell's, past it, would delete
        // the selection on Backspace. Escape closes the panel, and F6 leaves it.
        if (!command && e.key !== "Escape" && e.key !== "F6") e.stopPropagation();
    });
    const releases = ["pointerup", "pointercancel", "keyup", "blur"] as const;
    for (const each of releases) window.addEventListener(each, letGo);
    const unfollow = client.onDocumentChanged(() => {
        // The cells' fill comes with the selection's properties, which follow.
        if (kind !== "tableCells") void read();
    });

    // What of the state what is selected, and its colors, go by.
    let followed: readonly unknown[] = [];

    return {
        el,
        sync(state: UIState) {
            const { docType, docGeneration, presentationView, pageIndex, pageCount, currentPlane, activeCell } = state;
            const { selectionCaps, selectedPages, selectedSlideSections } = state;
            const { selectionProperties, themePalette } = editState(state);
            const page = [docType, docGeneration, presentationView, pageIndex, pageCount, currentPlane];
            const selection = [selectionCaps, selectedPages, selectedSlideSections, activeCell, selectionProperties];
            const next = [...page, ...selection, themePalette];
            if (next.every((each, index) => each === followed[index])) return;
            followed = next;
            void read();
        },
        reveal(section) {
            asked = section;
            void read();
        },
        destroy() {
            destroyed = true;
            held = null;
            settle();
            unfollow();
            for (const each of releases) window.removeEventListener(each, letGo);
            shown?.destroy();
            const focused = document.activeElement;
            if (!(focused instanceof HTMLElement) || !el.contains(focused)) return;
            // The page takes the focus from none of its controls.
            focused.blur();
            host.focusClipboardSink();
        },
    };
}
