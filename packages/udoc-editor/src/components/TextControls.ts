// The Text tab's controls: the style picker, the font picker, the point-size
// field, the character toggles and the two list split buttons. Each *mirrors* the selection's
// resolved format — what the selected text actually carries, pushed from the
// engine's selection properties into edit mode's state — rather than its own
// click-state; a click fires the edit, and the control's look follows when the
// resulting selection report lands.
import { createButton, createDropdownButton, createMenuItem, createSplitButton } from "@docmentis/udoc-ui/internal";
import type {
    DropdownButton,
    RibbonControl,
    RibbonControlEnv,
    TextFormatState,
    UIState,
} from "@docmentis/udoc-ui/internal";
import { editState } from "../state.js";
import { listStyles, paragraphStyleName } from "../text-format.js";
import type { ListKind, ListStyle, TextFormatProperty } from "../text-format.js";
import type { EditTools } from "../tools.js";
import { createComboBox } from "./ComboBox.js";
import type { ComboBox } from "./ComboBox.js";
import { renderFontList } from "./FontList.js";

/** The point sizes the Text tab's size dropdown offers — the sizes the engine's
 *  Increase / Decrease Font Size step lands on, so a stepped size is always a
 *  row here. The selection's own size still shows on the trigger even when it
 *  isn't one of these (a document can carry any size); the list is just the
 *  quick picks. */
const SIZE_PRESETS: readonly number[] = [
    5, 5.5, 6.5, 7.5, 8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80,
    88, 96,
];

/** A text-format toggle's `aria-pressed` for the tri-state selection format —
 *  `"mixed"` for a split selection, else the plain boolean string. The active
 *  tint lights for both `"on"` and `"mixed"` (the format is present); the aria
 *  value is what distinguishes them for assistive tech. */
function textFormatAria(state: TextFormatState): string {
    return state === "on" ? "true" : state === "mixed" ? "mixed" : "false";
}

// Reflect a value in a combobox's input. Skipped while the input is focused so
// it never stomps a value the user is typing (the incoming selection report
// re-mirrors on blur).
//
// A font name shows in the UI font, not its own typeface. We deliberately don't
// preview: the engine shapes font formats the browser can't load as web fonts
// (Type1, ...), and bundled / embedded faces never reach the DOM at all — an
// honest name beats a preview that only works for the subset a `font-family`
// CSS lookup happens to resolve.
function mirrorField(field: HTMLInputElement, value: string): void {
    if (field === document.activeElement) return;
    field.value = value;
}

// Commit a typed value on Enter, abandon it on Escape / blur (the mirror then
// restores the selection's value), either leaving the field for the document, as
// in Office. Open the list on ArrowDown, and keep the
// caret-movement keys for in-field editing — stopping them from reaching the
// ribbon's roving handler, which would otherwise jump focus to an adjacent
// tool. `mirror` re-reads the live selection each blur.
function wireComboInput(
    combo: ComboBox,
    commit: (raw: string) => void,
    mirror: () => void,
    toDocument: () => void,
): void {
    const leave = (): void => {
        // The document takes the keyboard from no field.
        combo.input.blur();
        toDocument();
    };
    combo.input.addEventListener("keydown", (e) => {
        switch (e.key) {
            case "Enter": {
                e.preventDefault();
                const typed = combo.input.value;
                // Left first: a wait for a font gives the keyboard back to what had it.
                leave();
                commit(typed);
                break;
            }
            case "Escape":
                leave();
                break;
            case "ArrowDown":
                e.preventDefault();
                combo.controller.open();
                break;
            case "ArrowLeft":
            case "ArrowRight":
            case "Home":
            case "End":
                e.stopPropagation();
                break;
        }
    });
    combo.input.addEventListener("focus", () => combo.input.select());
    combo.input.addEventListener("blur", mirror);
}

/**
 * The Text tab's font picker: a typeable combobox showing the *selection's*
 * resolved font. The list offers the catalog (opened full, virtualized), Enter
 * applies any name — one outside the list included — and, while the list is
 * open, typing filters it (the input doubles as a search field). The input
 * mirrors the selection; each render keeps it in sync.
 */
export function fontFamilyControl(env: RibbonControlEnv, id: string, tools: EditTools): RibbonControl {
    const { store, label } = env;
    const selectedFont = () => editState(store.getState()).selectionText.font;

    // Re-render the open font list. Set while a list is open, so a specimen
    // landing from the engine can put itself on screen; cleared on close, so a
    // late arrival for a closed list does nothing.
    let refreshFontMenu: (() => void) | null = null;
    const unlisten = tools.onSpecimens(() => refreshFontMenu?.());

    const renderFontMenu = (dd: ComboBox, query: string, keepScroll = false): void => {
        dd.menu.classList.add("udoc-font-menu");
        const pick = (name: string): void => {
            // The trigger mirrors the selection, so it updates when the resulting
            // report lands.
            void tools.text.fontFamilySelection(name);
            dd.controller.close();
        };
        renderFontList(dd.menu, tools, { selected: selectedFont(), pick }, query, keepScroll);
    };

    // What the open list is filtered by — deliberately *not* the input's value.
    // The input mirrors the selection, so on open it holds the font already
    // applied; filtering by that would narrow the list to the one row you
    // started from. It becomes a query only once typed into, and opening clears
    // it again.
    let fontQuery = "";
    const combo = createComboBox(
        { label, className: "udoc-font-select" },
        {
            menuLabel: label,
            onOpen: () => {
                fontQuery = "";
                // Held while the list is up so a specimen arriving from the
                // engine can put itself on screen (it lands a round trip after
                // the row was mounted).
                refreshFontMenu = () => renderFontMenu(combo, fontQuery, true);
                // Render from what the store already holds, then again when the
                // refreshed loaded set lands — rendering only on the reply would
                // blank the list for a round trip, and never re-rendering would
                // leave a font loaded since the last open below the divider.
                renderFontMenu(combo, fontQuery);
                void tools.refreshLoadedFontFamilies().then(() => {
                    if (combo.controller.isOpen) renderFontMenu(combo, fontQuery);
                });
            },
            onClose: () => {
                refreshFontMenu = null;
            },
        },
    );
    combo.input.dataset.command = id;
    mirrorField(combo.input, selectedFont());
    wireComboInput(
        combo,
        (raw) => {
            const name = raw.trim();
            if (name) void tools.text.fontFamilySelection(name);
        },
        () => mirrorField(combo.input, selectedFont()),
        () => tools.host.focusClipboardSink(),
    );
    // Type-to-filter: narrow the open list as the user types (closed, typing
    // just edits the value the mirror will restore).
    combo.input.addEventListener("input", () => {
        if (!combo.controller.isOpen) return;
        fontQuery = combo.input.value;
        renderFontMenu(combo, fontQuery);
    });
    return {
        el: combo.el,
        sync: (state) => mirrorField(combo.input, editState(state).selectionText.font),
        close: () => combo.controller.close(),
        destroy: () => {
            unlisten();
            combo.destroy();
        },
    };
}

/**
 * The Text tab's style picker: a field showing the paragraph style the
 * selection's paragraphs are in — blank where they disagree — whose list is
 * the document's style gallery, the current style checked. A pick puts the
 * touched paragraphs in that style. Not typeable: a style is one the document
 * defines, so there is nothing to enter that the list doesn't hold.
 *
 * The field names the current style even where the gallery leaves it out —
 * a paragraph in `Body Text` reads as that — from the document's whole list.
 */
export function paragraphStyleControl(env: RibbonControlEnv, id: string, tools: EditTools): RibbonControl {
    const { store, label } = env;
    const { i18n } = tools;

    /** The name the field shows for the selection's style, `""` for none. */
    const currentName = (state: UIState): string => {
        const { paragraphStyles, selectionText } = editState(state);
        const current = paragraphStyles.find((style) => style.id === selectionText.paragraphStyle);
        return current ? paragraphStyleName(current, i18n) : "";
    };

    const fillStyles = (dd: DropdownButton): void => {
        const { paragraphStyles, selectionText } = editState(store.getState());
        dd.menu.innerHTML = "";
        for (const style of paragraphStyles) {
            if (!style.inGallery) continue;
            const item = createMenuItem({ text: "", role: "option" });
            // Set as text, not markup: a name is the document's to choose.
            item.querySelector(".udoc-menu__item-label")!.textContent = paragraphStyleName(style, i18n);
            const selected = style.id === selectionText.paragraphStyle;
            item.classList.toggle("udoc-menu__item--selected", selected);
            item.setAttribute("aria-selected", String(selected));
            item.addEventListener("click", (e) => {
                e.stopPropagation();
                // The field mirrors the selection, so it updates when the
                // resulting report lands.
                void tools.text.applyParagraphStyle(style.id);
                dd.controller.close();
            });
            dd.menu.appendChild(item);
        }
    };

    const dd = createDropdownButton(
        { text: "", label, field: true, className: "udoc-style-select" },
        { menuLabel: label, menuRole: "listbox", onOpen: () => fillStyles(dd) },
    );
    dd.trigger.dataset.command = id;
    const shown = dd.trigger.querySelector<HTMLElement>(".udoc-btn__label")!;
    const mirror = (state: UIState): void => {
        shown.textContent = currentName(state);
    };
    mirror(store.getState());
    return {
        el: dd.el,
        sync: mirror,
        close: () => dd.controller.close(),
        destroy: () => dd.destroy(),
    };
}

/**
 * The Text tab's size field: a typeable combobox showing the selection's
 * resolved point size, its list the preset sizes (rebuilt on open so the check
 * tracks the selection). Enter applies any point size in range — one outside
 * the presets included. Mirror-only like the font picker.
 */
export function fontSizeControl(env: RibbonControlEnv, id: string, tools: EditTools): RibbonControl {
    const { store, label } = env;
    const selectedSize = () => editState(store.getState()).selectionText.size;

    // Fill the list (a listbox) — one option per preset point size, the one
    // matching the selection marked selected. Like the font picker the input is
    // a mirror, so it updates when the resulting selection report lands, not on
    // the click.
    const fillSizes = (dd: ComboBox): void => {
        dd.menu.innerHTML = "";
        for (const size of SIZE_PRESETS) {
            const item = document.createElement("button");
            item.type = "button";
            item.className = "udoc-menu__item udoc-size-item";
            item.setAttribute("role", "option");
            const selected = String(size) === selectedSize();
            item.classList.toggle("udoc-menu__item--selected", selected);
            item.setAttribute("aria-selected", String(selected));
            item.innerHTML = `<span class="udoc-menu__item-label">${size}</span>`;
            item.addEventListener("click", (e) => {
                e.stopPropagation();
                void tools.text.fontSizeSelection(size);
                dd.controller.close();
            });
            dd.menu.appendChild(item);
        }
    };

    const combo = createComboBox(
        { label, className: "udoc-size-select", inputMode: "decimal" },
        { menuLabel: label, onOpen: () => fillSizes(combo) },
    );
    combo.input.dataset.command = id;
    mirrorField(combo.input, selectedSize());
    wireComboInput(
        combo,
        (raw) => {
            const size = parseFloat(raw);
            // Office's point-size range; an out-of-range or non-numeric entry is
            // dropped and the mirror restores the real value.
            if (!isNaN(size) && size >= 1 && size <= 4000) void tools.text.fontSizeSelection(size);
        },
        () => mirrorField(combo.input, selectedSize()),
        () => tools.host.focusClipboardSink(),
    );
    return {
        el: combo.el,
        sync: (state) => mirrorField(combo.input, editState(state).selectionText.size),
        close: () => combo.controller.close(),
        destroy: () => combo.destroy(),
    };
}

/**
 * A character toggle (Bold / Italic / Underline / …): an icon button
 * reflecting whether the selection carries that format (on / off / mixed). A
 * mixed / off selection turns the format on, a fully-on one turns it off (the
 * Office gesture).
 */
export function textFormatControl(
    env: RibbonControlEnv,
    command: { id: string; icon: string; property: TextFormatProperty },
    tools: EditTools,
): RibbonControl {
    const { property } = command;
    const btn = createButton({ icon: command.icon, label: env.label });
    btn.dataset.command = command.id;
    const sync = (state: ReturnType<typeof env.store.getState>): void => {
        const format = editState(state).selectionText[property];
        btn.classList.toggle("udoc-btn--selected", format !== "off");
        btn.setAttribute("aria-pressed", textFormatAria(format));
    };
    sync(env.store.getState());
    btn.addEventListener("click", () => {
        void tools.text.toggleTextFormat(property);
    });
    return { el: btn, sync };
}

/**
 * A Bullets / Numbering split button: the main region toggles the selection's
 * paragraphs into the last-picked style (or out of the list when it's already
 * lit), the caret opens the style gallery. A mirror like the character toggles
 * — the lit state re-derives from the selection each render, not from the click.
 */
export function listControl(
    env: RibbonControlEnv,
    command: { id: string; icon: string; list: ListKind },
    tools: EditTools,
): RibbonControl {
    const { i18n, lastListStyle } = tools;
    const { list } = command;
    const listed = () => editState(env.store.getState()).selectionText[list];

    // Fill the gallery — one row per marker style. No row is marked: the
    // selection reports only whether its paragraphs are in a list, not which
    // style, and the last pick the main region re-applies is not a value the
    // selection holds. The row's sample is the markers themselves ("1. 2. 3."),
    // not a glyph: the gallery's whole question is what the marker *looks
    // like*, which a drawn icon would only paraphrase. Picking applies the
    // style and remembers it for the main region; the button's lit state still
    // comes from the selection report that follows.
    const fillListStyles = (): void => {
        split.menu.innerHTML = "";
        for (const style of listStyles(list)) {
            const item = document.createElement("button");
            item.type = "button";
            item.className = "udoc-menu__item udoc-list-item";
            item.setAttribute("role", "menuitem");
            const label = i18n.t(style.label);
            item.setAttribute("aria-label", label);
            item.title = label;
            item.innerHTML = `<span class="udoc-menu__item-label udoc-list-sample">${style.preview}</span>`;
            item.addEventListener("click", (e) => {
                e.stopPropagation();
                lastListStyle[list] = style;
                void tools.text.listSelection(style);
                split.controller.close();
            });
            split.menu.appendChild(item);
        }
    };

    const split = createSplitButton({
        mainLabel: env.label,
        mainIcon: command.icon,
        caretLabel: i18n.t("ribbon.listOptions", { label: env.label }),
        menuLabel: i18n.t("ribbon.listStyles", { label: env.label }),
        onOpen: fillListStyles,
    });
    split.main.dataset.command = command.id;
    split.caret.dataset.command = command.id;
    split.setActive(listed() !== "off");
    split.main.addEventListener("click", () => {
        // Lit means every touched paragraph is already in this kind of list, so
        // the button's job is to take them out; mixed and off both put them in.
        void tools.text.toggleList(list, lastListStyle[list]);
    });
    return {
        el: split.el,
        // Both halves carry the command id (so each greys with it), but the lit
        // state belongs to the pair — set it on the wrapper they share.
        sync: (state) => {
            const format = editState(state).selectionText[list];
            split.el.classList.toggle("udoc-split--selected", format !== "off");
            split.main.setAttribute("aria-pressed", textFormatAria(format));
        },
        close: () => split.controller.close(),
        destroy: () => split.destroy(),
    };
}

/** The style each list button applies when its main region is clicked — the
 *  gallery's first entry until one is picked, that pick from then on (the
 *  split-button contract: the caret chooses, the main repeats). */
export function createLastListStyle(): Record<ListKind, ListStyle> {
    return { bulleted: listStyles("bulleted")[0]!, numbered: listStyles("numbered")[0]! };
}
