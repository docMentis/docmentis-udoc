import type * as z from "zod";

import type { Tool } from "./tool.ts";
import { findText } from "./tools/find-text.ts";
import { findAndReplaceText } from "./tools/find-and-replace-text.ts";
import { getEditorState } from "./tools/get-editor-state.ts";
import { imageGetStructure } from "./tools/image/get-structure.ts";
import { portableGetStructure } from "./tools/portable/get-structure.ts";
import { presentationAddCommentReply } from "./tools/presentation/add-comment-reply.ts";
import { presentationAddComment } from "./tools/presentation/add-comment.ts";
import { presentationAddSlide } from "./tools/presentation/add-slide.ts";
import { presentationAddTableColumns } from "./tools/presentation/add-table-columns.ts";
import { presentationAddTableRows } from "./tools/presentation/add-table-rows.ts";
import { presentationDeleteComments } from "./tools/presentation/delete-comments.ts";
import { presentationDeleteShapes } from "./tools/presentation/delete-shapes.ts";
import { presentationDeleteSlides } from "./tools/presentation/delete-slides.ts";
import { presentationDeleteTableColumns } from "./tools/presentation/delete-table-columns.ts";
import { presentationDeleteTableRows } from "./tools/presentation/delete-table-rows.ts";
import { presentationDuplicateSlides } from "./tools/presentation/duplicate-slides.ts";
import { presentationFindText } from "./tools/presentation/find-text.ts";
import { presentationGetEditorState } from "./tools/presentation/get-editor-state.ts";
import { presentationGetStructure } from "./tools/presentation/get-structure.ts";
import { presentationListComments } from "./tools/presentation/list-comments.ts";
import { presentationListSlides } from "./tools/presentation/list-slides.ts";
import { presentationMoveSlides } from "./tools/presentation/move-slides.ts";
import { presentationReadSlides } from "./tools/presentation/read-slides.ts";
import { presentationRenderSlides } from "./tools/presentation/render-slides.ts";
import { presentationSetCommentResolved } from "./tools/presentation/set-comment-resolved.ts";
import { presentationSetShapeBox } from "./tools/presentation/set-shape-box.ts";
import { presentationSetText } from "./tools/presentation/set-text.ts";
import { presentationSetShapesHidden } from "./tools/presentation/set-shapes-hidden.ts";
import { presentationSetSlidesHidden } from "./tools/presentation/set-slides-hidden.ts";
import { presentationSetSlidesLayout } from "./tools/presentation/set-slides-layout.ts";
import { presentationSetTableCells } from "./tools/presentation/set-table-cells.ts";
import { presentationSetTextFormat } from "./tools/presentation/set-text-format.ts";
import { redo } from "./tools/redo.ts";
import { spreadsheetFindText } from "./tools/spreadsheet/find-text.ts";
import { spreadsheetGetEditorState } from "./tools/spreadsheet/get-editor-state.ts";
import { spreadsheetGetStructure } from "./tools/spreadsheet/get-structure.ts";
import { undo } from "./tools/undo.ts";
import { wordprocessingAddCommentReply } from "./tools/wordprocessing/add-comment-reply.ts";
import { wordprocessingAddComment } from "./tools/wordprocessing/add-comment.ts";
import { wordprocessingAddParagraphs } from "./tools/wordprocessing/add-paragraphs.ts";
import { wordprocessingDeleteComments } from "./tools/wordprocessing/delete-comments.ts";
import { wordprocessingDeleteParagraphs } from "./tools/wordprocessing/delete-paragraphs.ts";
import { wordprocessingFindText } from "./tools/wordprocessing/find-text.ts";
import { wordprocessingGetEditorState } from "./tools/wordprocessing/get-editor-state.ts";
import { wordprocessingGetStructure } from "./tools/wordprocessing/get-structure.ts";
import { wordprocessingListComments } from "./tools/wordprocessing/list-comments.ts";
import { wordprocessingReadDocument } from "./tools/wordprocessing/read-document.ts";
import { wordprocessingSetCommentResolved } from "./tools/wordprocessing/set-comment-resolved.ts";
import { wordprocessingSetParagraphStyle } from "./tools/wordprocessing/set-paragraph-style.ts";
import { wordprocessingSetTextFormat } from "./tools/wordprocessing/set-text-format.ts";
import { wordprocessingSetText } from "./tools/wordprocessing/set-text.ts";

/** Every tool, in the order a model is given them: what's open, then what's in it, then the rest. */
const CATALOG = [
    getEditorState,
    presentationGetEditorState,
    wordprocessingGetEditorState,
    spreadsheetGetEditorState,
    portableGetStructure,
    presentationGetStructure,
    wordprocessingGetStructure,
    spreadsheetGetStructure,
    imageGetStructure,
    presentationListSlides,
    presentationReadSlides,
    presentationRenderSlides,
    wordprocessingReadDocument,
    findText,
    presentationFindText,
    wordprocessingFindText,
    spreadsheetFindText,
    presentationListComments,
    wordprocessingListComments,
    findAndReplaceText,
    presentationSetText,
    wordprocessingSetText,
    wordprocessingAddParagraphs,
    wordprocessingDeleteParagraphs,
    presentationSetTextFormat,
    wordprocessingSetTextFormat,
    wordprocessingSetParagraphStyle,
    presentationSetTableCells,
    presentationAddTableRows,
    presentationAddTableColumns,
    presentationDeleteTableRows,
    presentationDeleteTableColumns,
    presentationSetShapeBox,
    presentationDeleteShapes,
    presentationSetShapesHidden,
    presentationAddSlide,
    presentationDuplicateSlides,
    presentationMoveSlides,
    presentationDeleteSlides,
    presentationSetSlidesHidden,
    presentationSetSlidesLayout,
    presentationAddComment,
    presentationAddCommentReply,
    presentationSetCommentResolved,
    presentationDeleteComments,
    wordprocessingAddComment,
    wordprocessingAddCommentReply,
    wordprocessingSetCommentResolved,
    wordprocessingDeleteComments,
    undo,
    redo,
] as const;

/**
 * Every tool, for every doc type. A name may recur across doc types, each with
 * its own description and schema, but never within one.
 */
export const TOOLS: readonly Tool[] = CATALOG;

/** A tool's name. */
export type ToolName = (typeof CATALOG)[number]["name"];

type ToolNamed<Name extends ToolName> = Extract<(typeof CATALOG)[number], { name: Name }>;

/**
 * What the tool `Name` takes: `unknown` for a name known only at run time, as a
 * model's call names its tool, and `never` for a name no tool has.
 */
export type ToolInput<Name extends string> = string extends Name
    ? unknown
    : Name extends ToolName
      ? z.input<ToolNamed<Name>["input"]>
      : never;

/** What the tool `Name` returns: `unknown` for a name known only at run time. */
export type ToolOutput<Name extends string> = string extends Name
    ? unknown
    : Name extends ToolName
      ? z.output<ToolNamed<Name>["output"]>
      : never;

/** The codes of the `ToolError`s the tool `Name` rejects with: `string` for a name known only at run time. */
export type ToolErrorCode<Name extends string> = string extends Name
    ? string
    : Name extends ToolName
      ? NonNullable<ToolNamed<Name>["errors"]>[number]
      : never;
