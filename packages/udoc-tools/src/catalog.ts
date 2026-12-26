import type * as z from "zod";

import type { Tool } from "./tool.ts";
import type { Versioned } from "./version.ts";
import { applyData, listBindings, makePlain, makeTemplate, setSampleData } from "./tools/drawing/automation/index.ts";
import { presentationSetShapeBinding } from "./tools/presentation/set-shape-binding.ts";
import { presentationBindSlides } from "./tools/presentation/bind-slides.ts";
import { presentationCreateSlideBindingOption } from "./tools/presentation/create-slide-binding-option.ts";
import { presentationCreateSlideBindingOtherwise } from "./tools/presentation/create-slide-binding-otherwise.ts";
import { presentationDeleteSlideBindingOption } from "./tools/presentation/delete-slide-binding-option.ts";
import { presentationDeleteSlideBindingOtherwise } from "./tools/presentation/delete-slide-binding-otherwise.ts";
import { presentationRebindSlides } from "./tools/presentation/rebind-slides.ts";
import { presentationUnbindSlides } from "./tools/presentation/unbind-slides.ts";
import { commentTools, listComments } from "./tools/drawing/comment/index.ts";
import { arrangeTools, readShapeProperties, renderShapes, shapeTools } from "./tools/drawing/shape/index.ts";
import { rowBindingTools, tableTools } from "./tools/drawing/table/index.ts";
import { insertTable } from "./tools/drawing/table/insert-table.ts";
import { readTextProperties, renderText, textBindingTools, textTools } from "./tools/drawing/text/index.ts";
import { findText } from "./tools/find-text.ts";
import { imageCopy, imagePaste } from "./tools/image/clipboard.ts";
import { imageGetEditorState } from "./tools/image/get-editor-state.ts";
import { imageGetStructure } from "./tools/image/get-structure.ts";
import {
    imageCropPage,
    imageDeletePages,
    imageDuplicatePages,
    imageFlipPages,
    imageReorderPages,
    imageResizePage,
    imageRotatePages,
} from "./tools/image/page-edits.ts";
import { imageRenderImage } from "./tools/image/render-image.ts";
import { imageRenderRect } from "./tools/image/render-rect.ts";
import {
    portableInsertStandardFont,
    portableDeleteAnnotations,
    portableInsertAnnotations,
    portableReorderAnnotations,
    portableResizeAnnotations,
    portableSetAnnotationRichContents,
    portableTranslateAnnotations,
    portableUpdateAnnotations,
} from "./tools/portable/annotations.ts";
import { portableCopy, portablePaste } from "./tools/portable/clipboard.ts";
import { portableGetEditorState } from "./tools/portable/get-editor-state.ts";
import {
    portableReplaceText,
    portableResizeTextBox,
    portableSplitTextBlock,
    portableTransformTextBox,
} from "./tools/portable/object-text.ts";
import {
    portableAlignObjects,
    portableDeleteObjects,
    portableDistributeObjects,
    portableGroupObjects,
    portableInsertObjects,
    portableListObjects,
    portableReorderObjects,
    portableRotateObjects,
    portableScaleObjects,
    portableSetObjectNonstrokingStyle,
    portableSetObjectStrokingStyle,
    portableTransformObjects,
    portableTranslateObjects,
    portableUngroupObjects,
} from "./tools/portable/objects.ts";
import {
    portableFillAcroFormFields,
    portableListFormFields,
    portableUpdateAcroFormFields,
} from "./tools/portable/forms.ts";
import { portableGetStructure } from "./tools/portable/get-structure.ts";
import {
    portableCreatePage,
    portableDeletePages,
    portableDuplicatePages,
    portableReorderPages,
    portableResizePage,
    portableRotatePages,
} from "./tools/portable/page-edits.ts";
import { portableReadPages } from "./tools/portable/read-pages.ts";
import { portableRenderPages } from "./tools/portable/render-pages.ts";
import { portableRenderRect } from "./tools/portable/render-rect.ts";
import { presentationInsertLine, presentationInsertShape } from "./tools/presentation/insert-shape.ts";
import { presentationCreateAnimations } from "./tools/presentation/create-animations.ts";
import { presentationDeleteAnimations } from "./tools/presentation/delete-animations.ts";
import { presentationListAnimationPresets } from "./tools/presentation/list-animation-presets.ts";
import { presentationPatchAnimations } from "./tools/presentation/patch-animations.ts";
import { presentationPatchSlideShow } from "./tools/presentation/patch-slide-show.ts";
import { presentationPatchSlideTransition } from "./tools/presentation/patch-slide-transition.ts";
import { presentationReadAnimations } from "./tools/presentation/read-animations.ts";
import { presentationReorderAnimations } from "./tools/presentation/reorder-animations.ts";
import { presentationReplaceAnimations } from "./tools/presentation/replace-animations.ts";
import { presentationSetAnimationPreset } from "./tools/presentation/set-animation-preset.ts";
import { presentationSetAnimationTextBuild } from "./tools/presentation/set-animation-text-build.ts";
import { presentationSetAnimationTrigger } from "./tools/presentation/set-animation-trigger.ts";
import { presentationCreateSlide } from "./tools/presentation/create-slide.ts";
import { presentationInsertPicture } from "./tools/presentation/insert-picture.ts";
import { presentationInsertTextBox } from "./tools/presentation/insert-text-box.ts";
import { presentationBindings } from "./tools/presentation/bindings.ts";
import { presentationCopy, presentationPaste } from "./tools/presentation/clipboard.ts";
import { presentationComments } from "./tools/presentation/comments.ts";
import { presentationDeleteSlides } from "./tools/presentation/delete-slides.ts";
import { presentationDuplicateSlides } from "./tools/presentation/duplicate-slides.ts";
import { presentationFindText } from "./tools/presentation/find-text.ts";
import { presentationGetEditorState } from "./tools/presentation/get-editor-state.ts";
import { presentationGetStructure } from "./tools/presentation/get-structure.ts";
import { presentationListSlideLayouts } from "./tools/presentation/list-slide-layouts.ts";
import { presentationReorderSlides } from "./tools/presentation/reorder-slides.ts";
import { presentationReadSlides } from "./tools/presentation/read-slides.ts";
import { presentationRenderRect } from "./tools/presentation/render-rect.ts";
import { presentationRenderSlides } from "./tools/presentation/render-slides.ts";
import { presentationSetShapePlaceholder } from "./tools/presentation/set-shape-placeholder.ts";
import { presentationSetSlideBackground } from "./tools/presentation/set-slide-background.ts";
import { presentationSetSlideHidden } from "./tools/presentation/set-slide-hidden.ts";
import { presentationSetSlideLayout } from "./tools/presentation/set-slide-layout.ts";
import {
    presentationCreateSlideSection,
    presentationDeleteSlideSections,
    presentationRenameSlideSection,
    presentationReorderSlideSections,
} from "./tools/presentation/slide-sections.ts";
import { presentationShapes } from "./tools/presentation/shapes.ts";
import { presentationTable, presentationTableInserting } from "./tools/presentation/table.ts";
import { presentationText } from "./tools/presentation/text.ts";
import {
    wordprocessingCreateFooter,
    wordprocessingCreateHeader,
    wordprocessingSetSectionPageMargins,
    wordprocessingSetTrackRevisions,
} from "./tools/wordprocessing/section-settings.ts";
import { redo } from "./tools/redo.ts";
import { spreadsheetCopy, spreadsheetPaste } from "./tools/spreadsheet/clipboard.ts";
import {
    spreadsheetClearSheetCellProperties,
    spreadsheetPatchSheetCellProperties,
} from "./tools/spreadsheet/cell-formats.ts";
import { spreadsheetComments } from "./tools/spreadsheet/comments.ts";
import { spreadsheetMergeSheetCells, spreadsheetUnmergeSheetCells } from "./tools/spreadsheet/merges.ts";
import { spreadsheetFindText } from "./tools/spreadsheet/find-text.ts";
import { spreadsheetGetEditorState } from "./tools/spreadsheet/get-editor-state.ts";
import { spreadsheetGetStructure } from "./tools/spreadsheet/get-structure.ts";
import { spreadsheetReadSheetCellProperties } from "./tools/spreadsheet/read-sheet-cell-properties.ts";
import { spreadsheetReadSheetCells } from "./tools/spreadsheet/read-sheet-cells.ts";
import { spreadsheetRenderRange } from "./tools/spreadsheet/render-range.ts";
import { spreadsheetSetSheetCellContent } from "./tools/spreadsheet/set-sheet-cell-content.ts";
import {
    spreadsheetCreateWorksheet,
    spreadsheetDeleteSheets,
    spreadsheetReorderSheets,
    spreadsheetRenameSheet,
    spreadsheetSetSheetState,
    spreadsheetSetSheetTabColor,
} from "./tools/spreadsheet/sheets.ts";
import {
    spreadsheetDeleteSheetColumns,
    spreadsheetDeleteSheetRows,
    spreadsheetCreateSheetColumns,
    spreadsheetCreateSheetRows,
    spreadsheetResizeSheetColumns,
    spreadsheetResizeSheetRows,
} from "./tools/spreadsheet/tracks.ts";
import { undo } from "./tools/undo.ts";
import { wordprocessingCopy, wordprocessingPaste } from "./tools/wordprocessing/clipboard.ts";
import { wordprocessingApplyParagraphStyle } from "./tools/wordprocessing/apply-paragraph-style.ts";
import { wordprocessingBindings } from "./tools/wordprocessing/bindings.ts";
import {
    wordprocessingDeleteCommentRange,
    wordprocessingInsertCommentRange,
    wordprocessingInsertCommentRangeEnd,
    wordprocessingInsertCommentRangeStart,
} from "./tools/wordprocessing/comment-ranges.ts";
import { wordprocessingComments } from "./tools/wordprocessing/comments.ts";
import {
    wordprocessingListContentControls,
    wordprocessingSetMarkup,
    wordprocessingUnwrap,
    wordprocessingWrapBlocks,
    wordprocessingWrapSpans,
} from "./tools/wordprocessing/content-controls.ts";
import { wordprocessingFindText } from "./tools/wordprocessing/find-text.ts";
import { wordprocessingGetEditorState } from "./tools/wordprocessing/get-editor-state.ts";
import { wordprocessingGetStructure } from "./tools/wordprocessing/get-structure.ts";
import { wordprocessingInsertPicture } from "./tools/wordprocessing/insert-picture.ts";
import { wordprocessingListStyles } from "./tools/wordprocessing/list-styles.ts";
import { wordprocessingReadText } from "./tools/wordprocessing/read-text.ts";
import { wordprocessingRenderPages } from "./tools/wordprocessing/render-pages.ts";
import { wordprocessingRenderRect } from "./tools/wordprocessing/render-rect.ts";
import {
    wordprocessingMoveDrawing,
    wordprocessingMoveDrawingAnchor,
    wordprocessingSetDrawingExtents,
    wordprocessingSetDrawingLocks,
    wordprocessingSetDrawingPlacement,
    wordprocessingSetDrawingWrapDistance,
} from "./tools/wordprocessing/drawings.ts";
import { wordprocessingShapes } from "./tools/wordprocessing/shapes.ts";
import { wordprocessingTable, wordprocessingTableInserting } from "./tools/wordprocessing/table.ts";
import { wordprocessingText } from "./tools/wordprocessing/text.ts";
import {
    wordprocessingAcceptAllRevisions,
    wordprocessingAcceptRevisions,
    wordprocessingListRevisions,
    wordprocessingRejectAllRevisions,
    wordprocessingRejectRevisions,
} from "./tools/wordprocessing/revisions.ts";

/** Every tool, in the order a model is given them: what's open, then what's in it, then the rest. */
const CATALOG = [
    portableGetEditorState,
    presentationGetEditorState,
    wordprocessingGetEditorState,
    spreadsheetGetEditorState,
    imageGetEditorState,
    portableGetStructure,
    presentationGetStructure,
    wordprocessingGetStructure,
    spreadsheetGetStructure,
    imageGetStructure,
    presentationListSlideLayouts,
    presentationReadSlides,
    presentationReadAnimations,
    presentationListAnimationPresets,
    presentationRenderSlides,
    wordprocessingReadText,
    spreadsheetReadSheetCells,
    portableReadPages,
    portableListObjects,
    portableListFormFields,
    readTextProperties(presentationText),
    readTextProperties(wordprocessingText),
    readShapeProperties(presentationShapes),
    readShapeProperties(wordprocessingShapes),
    wordprocessingListStyles,
    spreadsheetReadSheetCellProperties,
    wordprocessingRenderPages,
    portableRenderPages,
    imageRenderImage,
    spreadsheetRenderRange,
    renderShapes(presentationShapes),
    renderShapes(wordprocessingShapes),
    renderText(presentationText),
    renderText(wordprocessingText),
    presentationRenderRect,
    wordprocessingRenderRect,
    portableRenderRect,
    imageRenderRect,
    findText,
    presentationFindText,
    wordprocessingFindText,
    spreadsheetFindText,
    listComments(presentationComments),
    listComments(wordprocessingComments),
    wordprocessingListContentControls,
    wordprocessingListRevisions,
    listComments(spreadsheetComments),
    listBindings(presentationBindings),
    listBindings(wordprocessingBindings),
    ...textTools(presentationText),
    ...textTools(wordprocessingText),
    wordprocessingApplyParagraphStyle,
    insertTable(presentationTable, presentationTableInserting),
    insertTable(wordprocessingTable, wordprocessingTableInserting),
    ...tableTools(presentationTable),
    ...tableTools(wordprocessingTable),
    presentationInsertPicture,
    wordprocessingInsertPicture,
    presentationInsertTextBox,
    presentationInsertShape,
    presentationInsertLine,
    ...arrangeTools(presentationShapes),
    ...arrangeTools(wordprocessingShapes),
    presentationSetShapePlaceholder,
    ...shapeTools(presentationShapes),
    ...shapeTools(wordprocessingShapes),
    wordprocessingSetDrawingPlacement,
    wordprocessingSetDrawingExtents,
    wordprocessingSetDrawingWrapDistance,
    wordprocessingSetDrawingLocks,
    wordprocessingMoveDrawing,
    wordprocessingMoveDrawingAnchor,
    presentationCreateSlide,
    presentationDuplicateSlides,
    presentationReorderSlides,
    presentationDeleteSlides,
    presentationSetSlideHidden,
    presentationSetSlideBackground,
    presentationSetSlideLayout,
    presentationPatchSlideTransition,
    presentationPatchSlideShow,
    presentationCreateAnimations,
    presentationReplaceAnimations,
    presentationSetAnimationPreset,
    presentationPatchAnimations,
    presentationSetAnimationTrigger,
    presentationSetAnimationTextBuild,
    presentationReorderAnimations,
    presentationDeleteAnimations,
    presentationCreateSlideSection,
    presentationRenameSlideSection,
    presentationReorderSlideSections,
    presentationDeleteSlideSections,
    wordprocessingSetSectionPageMargins,
    wordprocessingCreateHeader,
    wordprocessingCreateFooter,
    spreadsheetCreateWorksheet,
    spreadsheetRenameSheet,
    spreadsheetReorderSheets,
    spreadsheetDeleteSheets,
    spreadsheetSetSheetState,
    spreadsheetSetSheetTabColor,
    spreadsheetSetSheetCellContent,
    spreadsheetCreateSheetRows,
    spreadsheetCreateSheetColumns,
    spreadsheetDeleteSheetRows,
    spreadsheetDeleteSheetColumns,
    spreadsheetResizeSheetColumns,
    spreadsheetResizeSheetRows,
    spreadsheetPatchSheetCellProperties,
    spreadsheetClearSheetCellProperties,
    spreadsheetMergeSheetCells,
    spreadsheetUnmergeSheetCells,
    ...commentTools(presentationComments),
    ...commentTools(wordprocessingComments),
    wordprocessingInsertCommentRange,
    wordprocessingInsertCommentRangeStart,
    wordprocessingInsertCommentRangeEnd,
    wordprocessingDeleteCommentRange,
    wordprocessingWrapBlocks,
    wordprocessingWrapSpans,
    wordprocessingSetMarkup,
    wordprocessingUnwrap,
    ...commentTools(spreadsheetComments),
    wordprocessingSetTrackRevisions,
    wordprocessingAcceptRevisions,
    wordprocessingRejectRevisions,
    wordprocessingAcceptAllRevisions,
    wordprocessingRejectAllRevisions,
    makeTemplate(presentationBindings),
    makePlain(presentationBindings),
    ...textBindingTools(presentationBindings),
    ...rowBindingTools(presentationBindings, presentationTable),
    presentationBindSlides,
    presentationRebindSlides,
    presentationCreateSlideBindingOption,
    presentationCreateSlideBindingOtherwise,
    presentationDeleteSlideBindingOption,
    presentationDeleteSlideBindingOtherwise,
    presentationUnbindSlides,
    presentationSetShapeBinding,
    setSampleData(presentationBindings),
    applyData(presentationBindings),
    makeTemplate(wordprocessingBindings),
    makePlain(wordprocessingBindings),
    ...textBindingTools(wordprocessingBindings),
    ...rowBindingTools(wordprocessingBindings, wordprocessingTable),
    setSampleData(wordprocessingBindings),
    applyData(wordprocessingBindings),
    portableCreatePage,
    portableDuplicatePages,
    portableReorderPages,
    portableRotatePages,
    portableResizePage,
    portableDeletePages,
    portableReplaceText,
    portableSplitTextBlock,
    portableResizeTextBox,
    portableTransformTextBox,
    portableInsertObjects,
    portableTranslateObjects,
    portableRotateObjects,
    portableScaleObjects,
    portableTransformObjects,
    portableAlignObjects,
    portableDistributeObjects,
    portableReorderObjects,
    portableGroupObjects,
    portableUngroupObjects,
    portableSetObjectNonstrokingStyle,
    portableSetObjectStrokingStyle,
    portableDeleteObjects,
    portableInsertAnnotations,
    portableSetAnnotationRichContents,
    portableUpdateAnnotations,
    portableTranslateAnnotations,
    portableResizeAnnotations,
    portableReorderAnnotations,
    portableDeleteAnnotations,
    portableInsertStandardFont,
    portableFillAcroFormFields,
    portableUpdateAcroFormFields,
    imageDuplicatePages,
    imageReorderPages,
    imageRotatePages,
    imageFlipPages,
    imageCropPage,
    imageResizePage,
    imageDeletePages,
    presentationCopy,
    presentationPaste,
    wordprocessingCopy,
    wordprocessingPaste,
    spreadsheetCopy,
    spreadsheetPaste,
    portableCopy,
    portablePaste,
    imageCopy,
    imagePaste,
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

/**
 * What the tool `Name` returns, with the `version` of the document it
 * reflects: `unknown` for a name known only at run time.
 */
export type ToolOutput<Name extends string> = string extends Name
    ? unknown
    : Name extends ToolName
      ? z.output<ToolNamed<Name>["output"]> & Versioned
      : never;

/** The codes of the `ToolError`s the tool `Name` rejects with: `string` for a name known only at run time. */
export type ToolErrorCode<Name extends string> = string extends Name
    ? string
    : Name extends ToolName
      ? NonNullable<ToolNamed<Name>["errors"]>[number]
      : never;
