// The list of font families, each in its own typeface: the Text tab's font box
// drops it down, and Effect Options has it for the animation that changes a font.
import type { FontFamilySummary } from "@docmentis/udoc-wasm";
import { cssFontFamily, isEngineDrawn } from "../fonts/preview.js";
import type { FontPreviewLoader } from "../fonts/preview.js";
import { editState } from "../state.js";
import type { EditTools } from "../tools.js";
import { createOptionKeys } from "./ComboBox.js";
import type { OptionList } from "./ComboBox.js";

// Font dropdown virtualization knobs. FONT_ROW_H must match the fixed
// `.udoc-font-item` height in styles.ts; FONT_MENU_ROWS is how many rows
// the menu's (height-capped) max-height shows. The number of selectable
// fonts is unbounded — the list scrolls the whole catalog.
const FONT_ROW_H = 30;
const FONT_MENU_ROWS = 10;
const FONT_OVERSCAN = 4;

/** The em an engine-drawn specimen is rasterized at, in CSS px — matched to the
 *  row's own text size so a masked row and a live-text row read at the same
 *  weight beside each other. */
export const FONT_SPECIMEN_EM = 14;

/**
 * Whether a family answers what has been typed into the font box.
 *
 * **Prefix, not substring.** Across ~2000 families a match anywhere in the name
 * buries what you meant: `ar` used to return 227 rows — Akshar, Almarai and
 * Amaranth ahead of Arimo — where it now returns 31, and `oto` matched Roboto
 * without you having typed its start. Type-ahead is for a name you already know,
 * so the match has to begin where the name does.
 *
 * Every **word** is a starting point, not just the first, because a family's
 * distinguishing word is often not the one it leads with — `sans` has to keep
 * finding Open Sans, Noto Sans and PT Sans, and `mono` Roboto Mono. That is
 * still a prefix rule: it drops the mid-word matches and keeps the ones a reader
 * would call "starts with".
 *
 * Splitting on spaces is exhaustive for this catalog — every name in it is
 * letters, digits and spaces, with no hyphens or punctuation to miss.
 */
function matchesFontQuery(name: string, query: string): boolean {
    const lower = name.toLowerCase();
    return lower.startsWith(query) || lower.split(" ").some((word) => word.startsWith(query));
}

/**
 * Put a font-picker row's family into its label — as its own typeface where we
 * can, and as plain text where we can't yet.
 *
 * Three states, and the row is legible in all of them. A Google or local family
 * is **live text** with `font-family` set to it from the start, and the browser
 * swaps its face in once it arrives, with no work here. A URL family shows the
 * plain name in the UI face until its face has loaded, then turns live text the
 * same way. A family only the engine can draw shows the plain name until its
 * specimen lands, then the mask replaces it. A specimen the engine had nothing
 * to draw for stays plain text, which is exactly what the picker looked like
 * before specimens existed.
 *
 * The engine specimen is a `background: currentColor` box with the PNG as its
 * mask, so it takes the row's text color: the hovered row, the dark theme and
 * the forced-colors mode all come out right without a second raster. `width`
 * and `height` are the CSS box the engine sized it for, and `bleed` the
 * transparent margin inside it that a negative offset takes back out.
 */
function fillFontLabel(label: HTMLElement, family: FontFamilySummary, loader: FontPreviewLoader): void {
    const specimen = isEngineDrawn(family.sourceType) ? loader.specimen(family.name) : undefined;
    if (specimen) {
        const ink = document.createElement("span");
        ink.className = "udoc-font-specimen";
        ink.style.setProperty("--udoc-font-specimen", `url("${specimen.url}")`);
        ink.style.width = `${specimen.width}px`;
        ink.style.height = `${specimen.height}px`;
        // Pull the raster back by its bleed so the specimen's pen origin lands
        // where a live-text row's does; without it every engine row sits an
        // eighth of an em right of its neighbours.
        ink.style.marginLeft = `${-specimen.bleed}px`;
        label.replaceChildren(ink);
        return;
    }
    label.textContent = family.name;
    // An engine-drawn family keeps the UI face while it waits: naming it to CSS
    // would let a same-named OS font answer for a face the document isn't using.
    // A URL family keeps it until its face has loaded: until then nothing in the
    // page answers to its name, and a `font-family` naming it alone falls to the
    // browser's default font, not the UI's.
    const named = family.sourceType === "url" ? loader.urlFaceLoaded(family.name) : !isEngineDrawn(family.sourceType);
    if (named) label.style.fontFamily = cssFontFamily(family.name);
}

/** What a {@link renderFontList} is of: the family checked, and what a pick does. */
export interface FontPick {
    readonly selected: string;
    pick(name: string): void;
}

/**
 * Fill `list`, in a `.udoc-font-menu`, with the font families `query` finds, one row
 * each, `selected` checked, a press giving its name to `pick`. Gives back the rows, for
 * the keys of the field the list is under.
 *
 * Every listed family is pickable whether or not its bytes are here yet: the engine
 * shapes a still-downloading family in a stand-in and re-shapes when it lands, so the
 * row has no load state to show. The catalog can run to ~2000 families, so the list is
 * **filtered by `query` and virtualized**: a full-height sizer the menu scrolls, with
 * only the visible rows (plus overscan) mounted, and the one the keys are on, each
 * absolutely positioned.
 *
 * It is in **two sections**: the families already loaded, then a divider, then the rest
 * of the catalog. Both are filtered by the same query, so a section can empty out and
 * the divider goes with it. The divider is a border on the first row below it rather
 * than a row of its own — a row of its own would have to carry a height through the
 * virtual list's index-to-offset arithmetic, and this needs nothing from it.
 */
export function renderFontList(
    list: HTMLElement,
    tools: EditTools,
    { selected, pick }: FontPick,
    query: string,
    keepScroll = false,
): OptionList {
    const { i18n } = tools;
    const state = editState(tools.host.store.getState());
    // A full rebuild replaces the scroll viewport, so where the list was has
    // to be carried across by hand. `keepScroll` marks the renders that are
    // *not* a new list — a specimen arriving mid-scroll — where jumping back
    // to the selection would yank the rows out from under the pointer.
    const wasAt = list.querySelector<HTMLElement>(".udoc-font-scroll")?.scrollTop ?? 0;
    const q = query.trim().toLowerCase();
    const matches = q ? state.fontFamilies.filter((family) => matchesFontQuery(family.name, q)) : state.fontFamilies;
    // A Set because this runs over the whole ~2000-family list.
    const here = new Set(state.loadedFontFamilyNames);
    const loaded = matches.filter((family) => here.has(family.name));
    const rest = matches.filter((family) => !here.has(family.name));
    // Every match — the virtual list mounts only the visible rows, so the
    // whole (unfiltered) ~2000-family catalog scrolls just as cheaply.
    const shown = [...loaded, ...rest];
    // Where the second section starts, so its first row draws the divider.
    // -1 when either section is empty: nothing to divide.
    const dividerAt = loaded.length > 0 && rest.length > 0 ? loaded.length : -1;

    list.innerHTML = "";
    if (shown.length === 0) {
        const empty = document.createElement("div");
        empty.className = "udoc-menu__empty";
        empty.textContent = i18n.t("ribbon.noMatchingFonts");
        list.appendChild(empty);
        return { values: [], option: () => undefined, scrollTo: () => {} };
    }
    // The scroll viewport is a child of the panel, not the panel — the
    // panel's rounded corners have to clip the native scrollbar. See
    // udoc-font-scroll in styles.ts.
    const viewport = document.createElement("div");
    viewport.className = "udoc-font-scroll";
    const sizer = document.createElement("div");
    sizer.className = "udoc-font-sizer";
    sizer.style.height = `${shown.length * FONT_ROW_H}px`;
    viewport.appendChild(sizer);
    list.appendChild(viewport);

    // Mount only the rows in view (+ overscan). One scrolled out of view is kept, to come
    // back as it was.
    const loader = tools.fontPreviews;
    const rows = new Map<number, HTMLButtonElement>();
    // The rows mounted, and the one that stays so out of view: the one the keys are on.
    let mounted = "";
    let held = -1;
    const buildRow = (i: number): HTMLButtonElement => {
        const family = shown[i]!;
        const name = family.name;
        const item = document.createElement("button");
        item.type = "button";
        item.className =
            i === dividerAt
                ? "udoc-menu__item udoc-font-item udoc-font-item--section"
                : "udoc-menu__item udoc-font-item";
        item.setAttribute("role", "option");
        // The field keeps the focus.
        item.tabIndex = -1;
        // Most of the list isn't there to be counted.
        item.setAttribute("aria-posinset", String(i + 1));
        item.setAttribute("aria-setsize", String(shown.length));
        // The label is the family drawn in its own face, so the row's
        // accessible name has to be stated rather than read off the text
        // — for an engine specimen there is no text to read.
        item.setAttribute("aria-label", name);
        item.title = name;
        item.style.top = `${i * FONT_ROW_H}px`;
        const isSelected = name === selected;
        item.classList.toggle("udoc-menu__item--selected", isSelected);
        item.setAttribute("aria-selected", String(isSelected));
        item.innerHTML = `<span class="udoc-menu__item-label"></span>`;
        fillFontLabel(item.lastElementChild as HTMLElement, family, loader);
        item.addEventListener("click", (e) => {
            e.stopPropagation();
            pick(name);
        });
        rows.set(i, item);
        return item;
    };
    const renderWindow = (): void => {
        const scrollTop = viewport.scrollTop;
        const viewH = viewport.clientHeight || FONT_ROW_H * FONT_MENU_ROWS;
        const first = Math.max(0, Math.floor(scrollTop / FONT_ROW_H) - FONT_OVERSCAN);
        const last = Math.min(shown.length, Math.ceil((scrollTop + viewH) / FONT_ROW_H) + FONT_OVERSCAN);
        const indices = Array.from({ length: last - first }, (_, i) => first + i);
        if (held >= 0 && !indices.includes(held)) indices.push(held);
        // Left alone while it is the same rows, as a screen reader may be on one.
        const key = indices.join();
        if (key === mounted) return;
        mounted = key;
        sizer.replaceChildren(...indices.map((i) => rows.get(i) ?? buildRow(i)));
        // Ask for the window's specimens once the rows are up, so the list
        // is on screen before any of this starts. Families already worked
        // on are skipped inside, which is what makes calling this on every
        // scroll step cheap.
        loader.request(shown.slice(first, last).map((f) => ({ family: f.name, sourceType: f.sourceType })));
    };
    viewport.onscroll = renderWindow;
    // On open (no filter), reveal the current selection; on a filter, top.
    const selectedIndex = q ? -1 : shown.findIndex((family) => family.name === selected);
    viewport.scrollTop = keepScroll
        ? wasAt
        : selectedIndex > 0
          ? Math.max(0, selectedIndex * FONT_ROW_H - (FONT_ROW_H * FONT_MENU_ROWS) / 2)
          : 0;
    renderWindow();
    return {
        values: shown.map((family) => family.name),
        option(index) {
            held = index;
            renderWindow();
            return rows.get(index);
        },
        scrollTo(index) {
            // The rows stand in the viewport's padding.
            const top = sizer.offsetTop + index * FONT_ROW_H;
            const past = top + FONT_ROW_H - viewport.clientHeight;
            viewport.scrollTop = Math.min(top, Math.max(past, viewport.scrollTop));
            renderWindow();
        },
    };
}

/**
 * Fill `el`, a fly-out, with the font list under a box to find one in: typing
 * narrows the list, the arrows go through it, and Enter picks the font they are on, or
 * the name typed, one the list hasn't included.
 */
export function buildFontPanel(el: HTMLElement, tools: EditTools, font: FontPick): void {
    const label = tools.i18n.t("command.fontFamily");
    el.classList.add("udoc-font-menu");
    const box = document.createElement("div");
    box.className = "udoc-combobox udoc-font-find";
    const input = document.createElement("input");
    input.className = "udoc-combobox__input";
    input.type = "text";
    input.value = font.selected;
    input.setAttribute("aria-label", label);
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-expanded", "true");
    input.setAttribute("autocomplete", "off");
    box.append(input);
    const list = document.createElement("div");
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", label);
    el.replaceChildren(box, list);
    const keys = createOptionKeys(input, list);

    // It opens on every family, the one there is in view: what it holds is a query
    // only once typed into.
    let query = "";
    const render = (keepScroll = false): void =>
        keys.offer(renderFontList(list, tools, font, query, keepScroll), keepScroll);
    render();
    // Again once the fly-out shows, as a list that doesn't can't be scrolled.
    queueMicrotask(render);
    void tools.refreshLoadedFontFamilies().then(() => {
        if (list.isConnected) render(true);
    });
    const unlisten = tools.onSpecimens(() => {
        if (list.isConnected) render(true);
        else unlisten();
    });
    input.addEventListener("focus", () => input.select());
    input.addEventListener("input", () => {
        query = input.value;
        keys.release();
        render();
    });
    // A press in the list leaves the focus in the box.
    list.addEventListener("mousedown", (e) => e.preventDefault());
    input.addEventListener("keydown", (e) => {
        // A key pressed here is its own. (Escape still closes the menu, which takes
        // it before it gets here.)
        e.stopPropagation();
        if (e.isComposing) return;
        if (keys.press(e)) e.preventDefault();
        if (e.key !== "Enter") return;
        e.preventDefault();
        const name = input.value.trim();
        if (keys.option) keys.option.click();
        else if (name) font.pick(name);
    });
}
