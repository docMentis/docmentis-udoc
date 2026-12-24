import type { WasmSession } from "@docmentis/udoc-wasm";

import type { Size } from "../../picture.ts";
import { type PathText, type TextStep, shapeNodeIn, stepFrom, tableInText, treeInText } from "../../steps.ts";
import { cellTextWidth } from "../../table.ts";
import { blocksOf, drawingsOf } from "../../text.ts";
import { DELETING_TABLE, type EditTextPath, editTextAt, sectionAt, sectionNaming } from "./address.ts";

/** Word's page where a section gives none: US Letter, with 1" margins. */
const PAGE = { width: 612, height: 792, margin: 72 };

/** A cell's left and right margins where neither it nor its table gives them, in points: Word's Normal Table's. */
const CELL_MARGIN = 5.4;

/** A text box's insets where it gives none, in points: DrawingML's, across its sides and down its ends. */
const INSET = { side: 7.2, end: 3.6 };

/**
 * How wide section `section`'s text runs, counting from 0, in points: its
 * page's width less its left, right and binding margins, Word's US Letter and
 * 1" margins where it gives none, and one column's width where it sets its
 * text in more.
 */
export function textWidth(session: WasmSession, section: number): number {
    return Math.max(sectionRoom(session, section).width, 1);
}

/** One column of section `section`'s text on one page: how wide, and how high. */
function sectionRoom(session: WasmSession, section: number): Size {
    const { pageSize, pageMargins, columns } = session.wordprocessing.model.root.section(section).properties() ?? {};
    const across =
        (pageSize?.width ?? PAGE.width) -
        (pageMargins?.left ?? PAGE.margin) -
        (pageMargins?.right ?? PAGE.margin) -
        (pageMargins?.gutter ?? 0);
    const height =
        (pageSize?.height ?? PAGE.height) -
        Math.abs(pageMargins?.top ?? PAGE.margin) -
        Math.abs(pageMargins?.bottom ?? PAGE.margin);
    const width =
        !columns || columns.count <= 1 ? across : (across - columns.spacing * (columns.count - 1)) / columns.count;
    return { width, height };
}

/**
 * The room a picture at `offset` in the text `at` reaches has, in points: as
 * wide as its lines run, and as high as its page's text, or its box where the
 * box keeps its height. The body's text takes the room of the section it's
 * in there, and a cell or a shape's text that of the section its table or
 * drawing is in. A cell is as wide as the columns it spans, and a shape's text
 * as its box, each less its margins; one that says no width takes the room of
 * the text it's in. A header or a footer takes that of the first section
 * showing it, and a note that of the section its reference's paragraph is in.
 * Rejects as `editTextAt` does.
 */
export function roomAt(session: WasmSession, at: EditTextPath, offset: number): Size {
    const [first, ...steps] = at;
    const section =
        "body" in first
            ? sectionAt(session, slotOf(session, steps[0]) ?? offset)
            : "header" in first
              ? sectionNaming(session, "headers", first.header)
              : "footer" in first
                ? sectionNaming(session, "footers", first.footer)
                : referencing(session, "footnote" in first ? first.footnote : first.endnote);
    let text = editTextAt(session, [first]);
    let room: Size = section === undefined ? { width: 468, height: 648 } : sectionRoom(session, section);
    for (const step of steps) {
        room = roomIn(text, step, room);
        text = stepFrom(text, step, DELETING_TABLE);
    }
    return { width: Math.max(room.width, 1), height: Math.max(room.height, 1) };
}

/**
 * The section of the body paragraph referencing note `note` is in, counting
 * from 0. Undefined for a note no paragraph of the body references, as one a
 * table's cell does.
 */
function referencing(session: WasmSession, note: string): number | undefined {
    const body = session.wordprocessing.model.root.body();
    const paragraph = blocksOf(body).find(
        ({ block }) =>
            "paragraph" in block &&
            block.paragraph.spans.some((span) => "noteRef" in span && span.noteRef.note === note),
    );
    return paragraph && sectionAt(session, paragraph.start.offset);
}

/** Where in the body the table or drawing `step` reaches into stands. Undefined for no step, or one not there. */
function slotOf(session: WasmSession, step: TextStep | undefined): number | undefined {
    if (step === undefined) return undefined;
    const body = session.wordprocessing.model.root.body();
    if ("table" in step) {
        return blocksOf(body).find(({ block }) => "table" in block && block.table.table.id === step.table)?.start
            .offset;
    }
    return drawingsOf(body).find(({ drawing }) => drawing.id === step.drawing)?.offset;
}

/** The room in the text `step` reaches from `text`, whose own is `room`. */
function roomIn(text: PathText, step: TextStep, room: Size): Size {
    if ("table" in step) {
        const table = tableInText(text, step.table, DELETING_TABLE);
        const width = cellTextWidth(table, step.row, step.column, CELL_MARGIN);
        return width > 0 ? { width, height: room.height } : room;
    }
    const node = shapeNodeIn(treeInText(text, step.drawing), step.shape);
    if (!("shape" in node)) return room;
    const { extents } = node.shape.properties.transform ?? {};
    const body = node.shape.textBody?.properties ?? {};
    if (!extents) return room;
    const width = extents.width - (body.insetLeft ?? INSET.side) - (body.insetRight ?? INSET.side);
    const height = extents.height - (body.insetTop ?? INSET.end) - (body.insetBottom ?? INSET.end);
    // A box that grows with its text is as high as what's in it.
    const keeps = body.autoFit !== "shape" && height > 0;
    return { width: width > 0 ? width : room.width, height: keeps ? height : room.height };
}
