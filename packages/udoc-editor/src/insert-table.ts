// Insert Table: a grid to size the table on — the rows and columns pointed at
// lit, their count above — and a click inserting it, with the caret in its
// first cell: on a deck's slide from its Slide or Table tab, over an image's page
// from its Image or Table tab, at the caret in a word document's body from its
// Table tab.

import { allowsTextEdit, createDropdownButton } from "@docmentis/udoc-ui/internal";
import type { CommandContext, CommandDef, RibbonControl, RibbonControlEnv } from "@docmentis/udoc-ui/internal";
import type { EditHost } from "./edit-client.js";
import type { MessageKey } from "./i18n/index.js";
import { ICON_INSERT_TABLE } from "./icons.js";
import { placeMarkupTable } from "./image.js";
import { overImage, placeSlideTable } from "./insert.js";
import { whenTableEdit } from "./table.js";
import { inSize, PICKER_COLUMNS, PICKER_ROWS, pickedSize } from "./table-picker.js";
import type { TableSize } from "./table-picker.js";
import type { EditTools } from "./tools.js";

/** Where a table can go: a deck's slide shown, an image's page that takes what is
 *  drawn over it, or a caret in a word document's body — text, not a cell's,
 *  which nests none yet. */
export function canInsertTable(c: CommandContext): boolean {
    if (!c.ready) return false;
    if (c.docType === "presentation") return c.presentationView === "normal" && c.pageCount > 0;
    if (c.docType === "image") return overImage(c);
    if (c.docType !== "wordprocessing") return false;
    return allowsTextEdit(c.selection, "insertText") && !whenTableEdit("createRows")(c);
}

/** Insert a `size` table and put the caret in its first cell — one committing
 *  edit. A deck's is centred on its slide, an image's drawn over its page, as
 *  their shapes are, and a word document's goes in at the caret. */
export function insertTable(host: EditHost, size: TableSize): Promise<void> {
    const { docType } = host.store.getState();
    if (docType === "image") return placeMarkupTable(host, size);
    if (docType === "presentation") return placeSlideTable(host, size);
    return host.commit(() =>
        host.client.executeOnSelection({ kind: "createTable", rows: size.rows, columns: size.columns }),
    );
}

/**
 * The Insert Table dropdown: a table glyph opening a grid of
 * {@link PICKER_ROWS} × {@link PICKER_COLUMNS} cells. Pointing at a cell lights
 * the table it stands for and names its size above — columns by rows, as Word
 * and PowerPoint write it — and a click inserts it. The cell with the
 * focus is lit as one pointed at is, so the menu's arrow keys size the table too.
 */
export function insertTableControl(env: RibbonControlEnv, tools: EditTools): RibbonControl {
    const { i18n } = tools;
    const dd = createDropdownButton(
        { icon: ICON_INSERT_TABLE, label: env.label },
        { menuLabel: env.label, onOpen: () => fill() },
    );
    dd.trigger.dataset.command = "insertTable";
    dd.menu.classList.add("udoc-table-picker");

    let caption: HTMLElement | null = null;
    let cells: HTMLButtonElement[] = [];

    const show = (next: TableSize | null): void => {
        if (caption) {
            caption.textContent = next
                ? i18n.t("command.insertTableSize", { columns: next.columns, rows: next.rows })
                : env.label;
        }
        cells.forEach((cell, index) => {
            const row = Math.floor(index / PICKER_COLUMNS);
            cell.classList.toggle("udoc-table-picker__cell--lit", inSize(next, row, index % PICKER_COLUMNS));
        });
    };
    const insert = (picked: TableSize): void => {
        dd.controller.close();
        void insertTable(tools.host, picked);
    };

    function fill(): void {
        dd.menu.innerHTML = "";
        caption = document.createElement("div");
        caption.className = "udoc-table-picker__caption";
        const grid = document.createElement("div");
        grid.className = "udoc-table-picker__grid";
        grid.setAttribute("role", "group");
        grid.setAttribute("aria-label", env.label);
        grid.style.gridTemplateColumns = `repeat(${PICKER_COLUMNS}, auto)`;
        cells = [];
        for (let row = 0; row < PICKER_ROWS; row++) {
            for (let column = 0; column < PICKER_COLUMNS; column++) {
                const picked = pickedSize(row, column);
                const cell = document.createElement("button");
                cell.type = "button";
                cell.className = "udoc-table-picker__cell";
                cell.setAttribute("role", "menuitem");
                cell.setAttribute(
                    "aria-label",
                    i18n.t("command.insertTableSize", { columns: picked.columns, rows: picked.rows }),
                );
                cell.addEventListener("pointerenter", () => show(picked));
                cell.addEventListener("focus", () => show(picked));
                cell.addEventListener("click", (e) => {
                    e.stopPropagation();
                    insert(picked);
                });
                cells.push(cell);
                grid.append(cell);
            }
        }
        grid.addEventListener("pointerleave", () => show(null));
        dd.menu.append(caption, grid);
        show(null);
    }

    return {
        el: dd.el,
        close: () => dd.controller.close(),
        destroy: () => dd.destroy(),
    };
}

/** The Insert Table command — a control, as its panel is a grid of its own. */
export function insertTableCommand(tools: () => EditTools): CommandDef<MessageKey> {
    return {
        id: "insertTable",
        label: "command.insertTable",
        icon: ICON_INSERT_TABLE,
        group: "insert",
        run: { kind: "control", create: (env) => insertTableControl(env, tools()) },
        enabledWhen: canInsertTable,
    };
}
