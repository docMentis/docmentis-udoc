// Builders for the doc-type-tagged `UDocCommand` the `execute` seam takes — the
// single edit path that replaced the per-verb wall. They return the typed
// command object; serialization to JSON happens once, at the wasm boundary
// (`session.execute(JSON.stringify(cmd))`). The command shapes are typed against
// the types tsify declares from the Rust source in the wasm's `udoc.d.ts`, so a
// command that drifts from the Rust serde — a
// renamed field, a new required field, a changed variant — fails to compile here
// instead of erroring at the wasm boundary at runtime.

import type {
    AcroFormField,
    AcroFormFieldFill,
    Annotation,
    CommentCommand,
    CommentDraft,
    PortableCommand,
    PresentationCommand,
    GridColor,
    SheetId,
    SheetState,
    SlideCommentPlace,
    SpreadsheetCommand,
    StandardFont,
    UDocCommand,
    WordprocessingCommand,
    WorkbookCommand,
    WorksheetCommand,
} from "@docmentis/udoc-wasm";

/** A large insert index that clamps to "append on top" in the engine (kept well
 *  inside the safe-integer range so it serializes as a plain `usize`). */
const APPEND_INDEX = 0x7fff_ffff;

/** Wrap a portable command in the doc-type-tagged `UDocCommand`. */
function portable(command: PortableCommand): UDocCommand {
    return { portable: command };
}

/** Wrap a presentation command in the doc-type-tagged `UDocCommand`. */
function presentation(command: PresentationCommand): UDocCommand {
    return { presentation: command };
}

/** Wrap a wordprocessing command in the doc-type-tagged `UDocCommand`. */
function wordprocessing(command: WordprocessingCommand): UDocCommand {
    return { wordprocessing: command };
}

/** Wrap a spreadsheet command in the doc-type-tagged `UDocCommand`. */
function spreadsheet(command: SpreadsheetCommand): UDocCommand {
    return { spreadsheet: command };
}

/** Wrap a command on the workbook's sheets in its spreadsheet's `UDocCommand`. */
function workbook(command: WorkbookCommand): UDocCommand {
    return spreadsheet({ editWorkbook: { command } });
}

/** Wrap a command on the worksheet `sheet` in its spreadsheet's `UDocCommand`. */
function worksheet(sheet: SheetId, command: WorksheetCommand): UDocCommand {
    return spreadsheet({ editWorksheet: { sheet, command } });
}

/** Command builders for the document-structure edits the host issues by index —
 *  annotation insert, update and text, form fill-in, a deck's section names,
 *  a workbook's sheets, and a spreadsheet's column / row sizes.
 *
 *  Selection-relative object/shape edits (move, delete, align, group, flip, …)
 *  are **not** here: the caller emits those format-blind, the worker tags them
 *  with the open doc type into a `UDocSelectionEdit` for `session.executeOnSelection`,
 *  and the open document's engine binds them to the right command in Rust (the id
 *  resolution the worker's old `runOnSelection` did). */
export const Command = {
    /** Edit comment `id` of slide `slide` with `command`. */
    editSlideComment: (slide: string, id: string, command: CommentCommand): UDocCommand =>
        presentation({ editComment: { slide, id, command } }),

    /** Open a thread on slide `slide` at `place` with `comment`. */
    insertSlideComment: (slide: string, place: SlideCommentPlace, comment: CommentDraft): UDocCommand =>
        presentation({ insertComment: { slide, place, comment } }),

    /** Reply with `comment` in the thread `thread` opens on slide `slide`. */
    insertSlideCommentReply: (slide: string, thread: string, comment: CommentDraft): UDocCommand =>
        presentation({ insertCommentReply: { slide, thread, comment } }),

    /** Delete each comment of `ids` on slide `slide`, and every reply to it. */
    deleteSlideComments: (slide: string, ids: string[]): UDocCommand =>
        presentation({ deleteComments: { slide, ids } }),

    /** Edit the document's comment `id` with `command`. */
    editDocumentComment: (id: string, command: CommentCommand): UDocCommand =>
        wordprocessing({ editComment: { id, command } }),

    /** Reply with `comment` in the thread `thread` opens in the document. */
    insertDocumentCommentReply: (thread: string, comment: CommentDraft): UDocCommand =>
        wordprocessing({ insertCommentReply: { thread, comment } }),

    /** Delete each of the document's comments `ids`, and every reply to it. */
    deleteDocumentComments: (ids: string[]): UDocCommand => wordprocessing({ deleteComments: { ids } }),

    /** Edit comment `id` of worksheet `sheet` with `command`. */
    editSheetComment: (sheet: SheetId, id: string, command: CommentCommand): UDocCommand =>
        spreadsheet({ editComment: { sheet, id, command } }),

    /** Reply with `comment` in the thread `thread` opens on worksheet `sheet`. */
    insertSheetCommentReply: (sheet: SheetId, thread: string, comment: CommentDraft): UDocCommand =>
        spreadsheet({ insertCommentReply: { sheet, thread, comment } }),

    /** Delete each comment of `ids` on worksheet `sheet`, and every reply to it. */
    deleteSheetComments: (sheet: SheetId, ids: string[]): UDocCommand =>
        spreadsheet({ deleteComments: { sheet, ids } }),

    /** Insert host-built `annotations` on top of `pageId`'s — each with no id and
     *  no appearance, which the engine mints and generates. */
    insertAnnotations: (pageId: string, annotations: Annotation[]): UDocCommand =>
        portable({
            editAnnotation: {
                page: pageId,
                command: { insertAnnotations: { index: APPEND_INDEX, annotations } },
            },
        }),

    /** Replace the annotations on `pageId` that `annotations` name by id with
     *  those values — one sent without an appearance gets one generated. */
    updateAnnotations: (pageId: string, annotations: Annotation[]): UDocCommand =>
        portable({ editAnnotation: { page: pageId, command: { updateAnnotations: { annotations } } } }),

    /** Delete the annotations on `pageId` that `ids` name, with what answers
     *  them — their replies, state notes and group members, and theirs in turn.
     *  A locked one is skipped. */
    deleteAnnotations: (pageId: string, ids: string[]): UDocCommand =>
        portable({ editAnnotation: { page: pageId, command: { deleteAnnotations: { ids } } } }),

    /** Add the standard font `font` to the document's font list as the font
     *  `id`, which the host minted — before a free text names it in its `/DA`. */
    insertStandardFont: (id: string, font: StandardFont): UDocCommand => portable({ insertStandardFont: { id, font } }),

    /** Set the text of annotation `id` on `pageId` from `richContents` (XHTML):
     *  its `/RC` and `/Contents` together, modified at `modified` (a `DateTime`).
     *  Its appearance is generated afresh where it shows the text. */
    setAnnotationRichContents: (pageId: string, id: string, richContents: string, modified: string): UDocCommand =>
        portable({
            editAnnotation: {
                page: pageId,
                command: { setAnnotationRichContents: { id, richContents: richContents, modified } },
            },
        }),

    /** Fill in each of `fields` — the form's field its id names takes the
     *  value given — and show it on its widgets. A read-only field and a value
     *  of another type than its field's are skipped. */
    fillAcroFormFields: (fields: AcroFormFieldFill[]): UDocCommand => portable({ fillAcroFormFields: { fields } }),

    /** Replace each of `fields` — the form's field its id names — with the
     *  field given, whole, and show it on its widgets. A read-only field and a
     *  signature field are skipped. */
    updateAcroFormFields: (fields: AcroFormField[]): UDocCommand => portable({ updateAcroFormFields: { fields } }),

    /** Rename the deck's section `id` to `name`. */
    renameSlideSection: (id: string, name: string): UDocCommand =>
        presentation({ editSlideSection: { command: { renameSlideSection: { id, name } } } }),

    /** Delete the deck's sections `ids`, and with them their slides where
     *  `withSlides` is set; kept, each section's slides join the one before
     *  it. Every section, keeping the slides, is Remove All Sections. */
    deleteSlideSections: (ids: string[], withSlides: boolean): UDocCommand =>
        presentation({ editSlideSection: { command: { deleteSlideSections: { ids, withSlides } } } }),

    /** Insert an empty worksheet at `index` (0-based, clamped to the sheet
     *  count), named the next `SheetN`. */
    createWorksheet: (index: number): UDocCommand => workbook({ createWorksheet: { index } }),

    /** Delete the sheets `ids`; the engine refuses one that would leave no
     *  sheet visible. */
    deleteSheets: (ids: SheetId[]): UDocCommand => workbook({ deleteSheets: { ids } }),

    /** Move the sheets `ids` to `to` (0-based), as one run: the first at index
     *  `to` of the resulting order. */
    reorderSheets: (ids: SheetId[], to: number): UDocCommand => workbook({ reorderSheets: { ids, to } }),

    /** Name sheet `id` `name`; the engine refuses a name Excel takes for no
     *  sheet, saying why. */
    renameSheet: (id: SheetId, name: string): UDocCommand => workbook({ renameSheet: { id, name } }),

    /** Give the sheets `ids` the visibility `state` — Hide and Unhide. */
    setSheetsState: (ids: SheetId[], state: SheetState): UDocCommand => workbook({ setSheetsState: { ids, state } }),

    /** Colour the tabs of the sheets `ids` `color`, or with `null` take their
     *  colour away. */
    setSheetsTabColor: (ids: SheetId[], color: GridColor | null): UDocCommand =>
        workbook({ setSheetsTabColor: { ids, color } }),

    /** Resize columns `first..=last` (0-based inclusive) on sheet `sheetId` to
     *  `points` document points (PostScript points, 1/72 inch — *not* pixels): a
     *  header-boundary drag, the pixel drag divided by the viewport's
     *  CSS-px-per-point scale. The engine converts to the model's stored character
     *  units. */
    resizeColumns: (sheetId: string, first: number, last: number, points: number): UDocCommand =>
        worksheet(sheetId, { resizeColumns: { first, last, width: { points } } }),

    /** Resize rows `first..=last` (0-based inclusive) on sheet `sheetId` to
     *  `points` document points (1/72 inch) — the row twin of
     *  {@link resizeColumns}. Row heights are already points, stored as an exact
     *  (custom) height. */
    resizeRows: (sheetId: string, first: number, last: number, points: number): UDocCommand =>
        worksheet(sheetId, { resizeRows: { first, last, height: { exact: points } } }),
};
