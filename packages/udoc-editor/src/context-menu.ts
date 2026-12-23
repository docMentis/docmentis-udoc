// Edit mode's canvas context menu rows: the clipboard and Delete over any
// selection, over a table the Select, Insert, Delete, Merge and Table
// Properties rows, and over a workbook's grid the Insert and Delete of its rows
// and columns. The shell opens the menu (`UIExtension.contextMenuItems`).
import {
    allowsEdit,
    selectionEditKind,
    allowsTextEdit,
    COPY_MENU_ITEM,
    ICON_COPY,
    ICON_DELETE,
    ICON_TOOL_POINTER,
} from "@docmentis/udoc-ui/internal";
import type { EnabledWhen, MenuItem } from "@docmentis/udoc-ui/internal";
import { cutDeletes } from "./clipboard.js";
import { whenEquationSelected } from "./equation.js";
import { whenInLink, whenLinkCopies, whenLinkOpens, whenNotInLink } from "./link.js";
import { whenInEndnote, whenInFootnote } from "./note-options.js";
import type { MessageKey } from "./i18n/index.js";
import {
    ICON_CUT,
    ICON_DELETE_COLUMNS,
    ICON_DELETE_ROWS,
    ICON_EQUATION,
    ICON_INSERT_COLUMN_LEFT,
    ICON_INSERT_COLUMN_RIGHT,
    ICON_INSERT_ROW_ABOVE,
    ICON_INSERT_ROW_BELOW,
    ICON_LINE_SPACING,
    ICON_LINK,
    ICON_MERGE_CELLS,
    ICON_OPEN_LINK,
    ICON_PASTE,
    ICON_REMOVE_LINK,
    ICON_SUPERSCRIPT,
    ICON_TABLE_PROPERTIES,
    ICON_UNMERGE_CELLS,
} from "./icons.js";
import { editAction } from "./menu-action.js";
import { whenParagraphFormat } from "./text-format.js";
import { TABLE_DELETE_MENU, TABLE_INSERT_MENU, TABLE_SELECT_MENU, whenTableEdit } from "./table.js";

/** A clipboard operation of edit mode's on the current selection / caret — a
 *  copy is the shell's (`COPY_MENU_ITEM`). */
export type ClipboardOp = "cut" | "paste";

/** Enabled whenever a document is open — the rows that act on the document at
 *  large rather than on the selection. */
const whenReady: EnabledWhen = (c) => c.ready;

/** Whether the selection deletes — a range of text, objects, annotations or
 *  shapes. */
const whenDeletes: EnabledWhen = (c) =>
    allowsTextEdit(c.selection, "deleteText") ||
    allowsEdit(c.selection, "object.deleteObjects", "annotation.deleteAnnotations", "shape.deleteShapes");

/** Whether the selection cuts: copies, and deletes what it copied (see
 *  `cutDeletes`) or, a workbook's cells, marks them for a paste to move — a
 *  copyable but locked object is only copied. */
const whenCuts: EnabledWhen = (c) =>
    c.selection.copyable && (cutDeletes(c) || allowsEdit(c.selection, "worksheet.cutCells"));

/**
 * The canvas context menu in edit mode — what a right-click offers for the
 * current selection: the shell's Copy row among edit mode's own. These are
 * *acts on the selection*, not properties of it: they mean the same thing for a
 * shape, a slide, or a range of text, so they belong beside the selection
 * rather than on a toolbar tab competing for width with the controls that do
 * vary by type.
 *
 * Cut and Copy gate on the engine's `copyable` verdict (Cut additionally on
 * deleting what it copies — cut is copy-then-delete, so a copyable-but-locked
 * object is only copied — or, over a workbook's cells, on marking them for a
 * paste to move). Delete is left out where it
 * can't run, as over a workbook's cells, rather than shown greyed, and so is
 * Edit Equation but on an equation selected. Paste needs a document, not a selection: it reads the system
 * clipboard, which may hold something to paste even when nothing is selected.
 *
 * Text offers Paragraph, the Paragraph dialog on the paragraphs the selection
 * touches, as Word's and PowerPoint's menus do. Text that can be linked offers
 * Link, as Word's menu does; in a link, Edit
 * Link, Open Link, Copy Link and Remove Link in its place, as Google Docs'
 * does. A right-click on text off the range selected has placed the caret
 * where it landed, so these act on the link clicked. In a footnote, Convert to
 * Endnote, and in an endnote Convert to Footnote, as Word's menu on a note
 * does.
 *
 * Paste pastes the object, not merely its text: the copy path carries the
 * fragment in a `text/html` envelope precisely so this row's async clipboard read
 * can recover it (udoc-ui's `clipboard.ts` has the why). Ctrl/Cmd+V is still
 * the quieter path — the async read is permission-gated, and Safari fronts it
 * with its own paste-confirmation UI.
 */
export const CONTEXT_MENU: readonly MenuItem<MessageKey>[] = [
    {
        action: editAction({ kind: "clipboard", op: "cut" }),
        label: "contextMenu.cut",
        icon: ICON_CUT,
        enabledWhen: whenCuts,
    },
    COPY_MENU_ITEM,
    {
        action: editAction({ kind: "clipboard", op: "paste" }),
        label: "contextMenu.paste",
        icon: ICON_PASTE,
        enabledWhen: whenReady,
    },
    {
        action: editAction({ kind: "delete" }),
        label: "contextMenu.delete",
        icon: ICON_DELETE,
        enabledWhen: whenDeletes,
        shownWhen: whenDeletes,
        separatorBefore: true,
    },
    {
        action: editAction({ kind: "formatParagraph" }),
        label: "contextMenu.paragraph",
        icon: ICON_LINE_SPACING,
        enabledWhen: whenParagraphFormat,
        shownWhen: whenParagraphFormat,
        separatorBefore: true,
    },
    {
        action: editAction({ kind: "editLink" }),
        label: "command.insertLink",
        icon: ICON_LINK,
        enabledWhen: whenNotInLink,
        shownWhen: whenNotInLink,
        separatorBefore: true,
    },
    {
        action: editAction({ kind: "editLink" }),
        label: "contextMenu.editLink",
        icon: ICON_LINK,
        enabledWhen: whenInLink,
        shownWhen: whenInLink,
        separatorBefore: true,
    },
    {
        action: editAction({ kind: "openLink" }),
        label: "contextMenu.openLink",
        icon: ICON_OPEN_LINK,
        enabledWhen: whenLinkOpens,
        shownWhen: whenInLink,
    },
    {
        action: editAction({ kind: "copyLink" }),
        label: "contextMenu.copyLink",
        icon: ICON_COPY,
        enabledWhen: whenLinkCopies,
        shownWhen: whenInLink,
    },
    {
        action: editAction({ kind: "removeLink" }),
        label: "contextMenu.removeLink",
        icon: ICON_REMOVE_LINK,
        enabledWhen: whenInLink,
        shownWhen: whenInLink,
    },
    {
        action: editAction({ kind: "editEquation" }),
        label: "contextMenu.editEquation",
        icon: ICON_EQUATION,
        enabledWhen: whenEquationSelected,
        shownWhen: whenEquationSelected,
        separatorBefore: true,
    },
    {
        action: editAction({ kind: "convertNote" }),
        label: "contextMenu.convertToEndnote",
        icon: ICON_SUPERSCRIPT,
        enabledWhen: whenInFootnote,
        shownWhen: whenInFootnote,
        separatorBefore: true,
    },
    {
        action: editAction({ kind: "convertNote" }),
        label: "contextMenu.convertToFootnote",
        icon: ICON_SUPERSCRIPT,
        enabledWhen: whenInEndnote,
        shownWhen: whenInEndnote,
        separatorBefore: true,
    },
];

/** A workbook's grid edit of its rows or columns, as a menu row runs it,
 *  gated on its kind. */
function sheetTrackRow(edit: SheetTrackEdit, label: MessageKey, icon: string): MenuItem<MessageKey> {
    return {
        action: { kind: "selectionEdit", edit },
        label,
        icon,
        enabledWhen: (c) => allowsEdit(c.selection, selectionEditKind(edit)),
    };
}

/** An edit of a workbook's rows or columns. */
type SheetTrackEdit =
    | { family: "worksheet"; kind: "createRows"; before: boolean }
    | { family: "worksheet"; kind: "createColumns"; before: boolean }
    | { family: "worksheet"; kind: "deleteRows" }
    | { family: "worksheet"; kind: "deleteColumns" };

/**
 * The context menu as it reads over a **workbook's grid** or its headers — the
 * rows above plus Select, Insert and Delete fly-outs, as a table's read: the
 * selection widened to whole rows or columns or the whole sheet, rows above or
 * below it and columns left or right of it, as many as it spans, and its rows
 * or columns deleted. Whole columns offer the column rows, whole rows the row
 * rows.
 */
export const GRID_CONTEXT_MENU: readonly MenuItem<MessageKey>[] = [
    ...CONTEXT_MENU,
    {
        submenu: [
            { action: editAction({ kind: "selectSheet", scope: "rows" }), label: "table.row", enabledWhen: whenReady },
            {
                action: editAction({ kind: "selectSheet", scope: "columns" }),
                label: "table.column",
                enabledWhen: whenReady,
            },
            {
                action: editAction({ kind: "selectSheet", scope: "sheet" }),
                label: "grid.sheet",
                enabledWhen: whenReady,
            },
        ],
        label: "table.select",
        icon: ICON_TOOL_POINTER,
        enabledWhen: whenReady,
        separatorBefore: true,
    },
    {
        submenu: [
            sheetTrackRow(
                { family: "worksheet", kind: "createRows", before: true },
                "table.rowAbove",
                ICON_INSERT_ROW_ABOVE,
            ),
            sheetTrackRow(
                { family: "worksheet", kind: "createRows", before: false },
                "table.rowBelow",
                ICON_INSERT_ROW_BELOW,
            ),
            {
                ...sheetTrackRow(
                    { family: "worksheet", kind: "createColumns", before: true },
                    "table.columnLeft",
                    ICON_INSERT_COLUMN_LEFT,
                ),
                separatorBefore: true,
            },
            sheetTrackRow(
                { family: "worksheet", kind: "createColumns", before: false },
                "table.columnRight",
                ICON_INSERT_COLUMN_RIGHT,
            ),
        ],
        label: "table.insert",
        icon: ICON_INSERT_ROW_BELOW,
        enabledWhen: (c) => allowsEdit(c.selection, "worksheet.createRows", "worksheet.createColumns"),
    },
    {
        submenu: [
            sheetTrackRow({ family: "worksheet", kind: "deleteRows" }, "table.rows", ICON_DELETE_ROWS),
            sheetTrackRow({ family: "worksheet", kind: "deleteColumns" }, "table.columns", ICON_DELETE_COLUMNS),
        ],
        label: "table.delete",
        icon: ICON_DELETE_ROWS,
        enabledWhen: (c) => allowsEdit(c.selection, "worksheet.deleteRows", "worksheet.deleteColumns"),
    },
];

/**
 * The context menu as it reads over a **table** — the rows above plus the
 * Select fly-out that widens the pick to every cell of its rows, its columns,
 * or the table.
 *
 * A separate list rather than a conditional row, because the condition is not a
 * property of the selection: it is *where the right-click landed*, which the
 * canvas knows from the hit it already ran and nothing in the editor state
 * records. So the menu is handed its list at open (see `ContextMenu.open`), and
 * the Select rows simply do not exist anywhere but over a table — which is also
 * how Office shows them. Their own `enabledWhen` is therefore just "a document
 * is open": the right-click that produced this list already placed a selection
 * inside the table, so all three have something to widen.
 */
export const TABLE_CONTEXT_MENU: readonly MenuItem<MessageKey>[] = [
    ...CONTEXT_MENU,
    {
        submenu: TABLE_SELECT_MENU,
        label: "table.select",
        icon: ICON_TOOL_POINTER,
        enabledWhen: whenReady,
        separatorBefore: true,
    },
    { submenu: TABLE_INSERT_MENU, label: "table.insert", icon: ICON_INSERT_ROW_BELOW, enabledWhen: whenReady },
    { submenu: TABLE_DELETE_MENU, label: "table.delete", icon: ICON_DELETE_ROWS, enabledWhen: whenReady },
    // Merge / unmerge are one gesture each, not a family, so they sit flat
    // rather than behind a third fly-out — and each greys on its own gate: a
    // caret in one cell has no block to merge, an unmerged block none to split.
    {
        action: editAction({ kind: "tableEdit", edit: "mergeCells" }),
        label: "table.mergeCells",
        icon: ICON_MERGE_CELLS,
        enabledWhen: whenTableEdit("mergeCells"),
        separatorBefore: true,
    },
    {
        action: editAction({ kind: "tableEdit", edit: "unmergeCells" }),
        label: "table.unmergeCells",
        icon: ICON_UNMERGE_CELLS,
        enabledWhen: whenTableEdit("unmergeCells"),
    },
    // The dialog holding the measures — the rows' height, the columns' width,
    // the cells' margins — as the Table tab's last button opens it.
    {
        action: editAction({ kind: "tableProperties" }),
        label: "table.properties",
        icon: ICON_TABLE_PROPERTIES,
        enabledWhen: whenReady,
        separatorBefore: true,
    },
];
