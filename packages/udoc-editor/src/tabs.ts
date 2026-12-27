// Edit mode's tab strips, by doc type. A tab names its commands by id — udoc-ui's
// catalog's, or the editor's own (see `commands.ts`); the order is the render
// order. A strip opens folded, a PDF's on its Page tab, a deck's on its Slide tab,
// an image's on its Image tab, a word document's on its Text tab and a workbook's on
// its Cell tab, and a selection opens the tab it is for — but a deck's Animation
// and Automation tabs, which no selection opens and none closes.
import type { UDocType } from "@docmentis/udoc-ui";
import {
    allowsEdit,
    allowsTableEdit,
    allowsTextEdit,
    ANNOTATE_TAB,
    presentTab,
    REVIEW_TAB,
    viewTab,
} from "@docmentis/udoc-ui/internal";
import type { CommandId, SelectionCapabilities, ToolbarTab } from "@docmentis/udoc-ui/internal";
import type { MessageKey } from "./i18n/index.js";
import {
    ICON_TAB_ANIMATION,
    ICON_TAB_AUTOMATION,
    ICON_TAB_CELL,
    ICON_TAB_IMAGE,
    ICON_TAB_OBJECT,
    ICON_TAB_PAGE,
    ICON_TAB_SHAPE,
    ICON_TAB_SLIDE,
    ICON_TAB_TABLE,
    ICON_TAB_TEXT,
} from "./icons.js";
import { RULED } from "./ruler.js";

/** A command edit mode's tabs name: udoc-ui's, or the editor's own. */
export type EditCommandId =
    | CommandId
    | "paragraphStyle"
    | "fontFamily"
    | "fontSize"
    | "fontSizeUp"
    | "fontSizeDown"
    | "bold"
    | "italic"
    | "underline"
    | "strikethrough"
    | "superscript"
    | "subscript"
    | "widthScale"
    | "textFill"
    | "textHighlight"
    | "paragraphAlign"
    | "lineSpacing"
    | "bulletList"
    | "numberList"
    | "changeShape"
    | "shapeFillColor"
    | "shapeStrokeColor"
    | "shapeEffects"
    | "formatPanel"
    | "shapeOrder"
    | "shapeAlign"
    | "shapeRotate"
    | "shapeGroup"
    | "shapeUngroup"
    | "objectFillColor"
    | "objectStrokeColor"
    | "objectOpacity"
    | "objectOrder"
    | "objectAlign"
    | "objectRotate"
    | "objectGroup"
    | "objectUngroup"
    | "tableSelect"
    | "tableInsert"
    | "tableDelete"
    | "tableCells"
    | "tableDistribute"
    | "tableShading"
    | "tableBorderColor"
    | "tableBorder"
    | "tableAlign"
    | "tableStyle"
    | "tableProperties"
    | "cellFill"
    | "cellBorderColor"
    | "cellBorder"
    | "cellAlignAcross"
    | "cellAlignDown"
    | "cellOrientation"
    | "cellIndentDown"
    | "cellIndentUp"
    | "cellWrap"
    | "cellMerge"
    | "cellNumberFormat"
    | "cellDecimalsUp"
    | "cellDecimalsDown"
    | "cellClearFormats"
    | "ruler"
    | "createSlide"
    | "deleteSlide"
    | "changeLayout"
    | "slideBackground"
    | "transition"
    | "transitionOptions"
    | "animation"
    | "addAnimation"
    | "animationOptions"
    | "animationStart"
    | "animationDuration"
    | "animationDelay"
    | "animationPane"
    | "insertImage"
    | "insertTable"
    | "insertEquation"
    | "insertLink"
    | "insertBreak"
    | "pageSetup"
    | "insertHeader"
    | "insertFooter"
    | "insertPageNumber"
    | "insertFootnote"
    | "insertEndnote"
    | "noteOptions"
    | "removeHeader"
    | "removeFooter"
    | "linkToPrevious"
    | "closeHeaderFooter"
    | "insertPageImage"
    | "insertShape"
    | "insertGalleryShape"
    | "insertTextBox"
    | "pageCreate"
    | "pageDelete"
    | "pageRotateLeft"
    | "pageRotateRight"
    | "pageResize"
    | "rotatePageLeft"
    | "rotatePageRight"
    | "flipPageHorizontal"
    | "flipPageVertical"
    | "cropPage"
    | "resizePage"
    | "cropAspect"
    | "cropReset"
    | "cropCancel"
    | "cropApply"
    | "acceptRevisions"
    | "rejectRevisions"
    | "template"
    | "insertVariable"
    | "insertRepeat"
    | "insertCondition"
    | "insertChoice"
    | "dataPanel"
    | "preview"
    | "generate"
    | "bindingMarkup"
    | "refresh";

/** A tab of edit mode's. */
type EditTab = ToolbarTab<MessageKey>;

/** Whether `caps` is a selection in text: a caret or a range — in a shape's
 *  text too, which a selection reports with the shape's own edits, and in a
 *  table's cell, which reports the cell's text edits. */
function inText(caps: SelectionCapabilities): boolean {
    return allowsTextEdit(caps, "insertText");
}

/** Whether `caps` is in a table: a caret in a cell, or a block of cells. */
function inTable(caps: SelectionCapabilities): boolean {
    return allowsTableEdit(caps, "createRows");
}

/** Whether `caps` holds a workbook's cells: a block of them, whole rows or
 *  columns, or the whole sheet. */
function sheetCells(caps: SelectionCapabilities): boolean {
    return allowsEdit(caps, "worksheet.patchCellFont");
}

/** Whether `caps` holds picked shapes: a slide's, a word document's drawings,
 *  those drawn over an image. */
function pickedShapes(caps: SelectionCapabilities): boolean {
    return allowsEdit(caps, "shape.setShapeFill");
}

/** Whether `caps` holds a PDF's page objects, or a caret in one's text. */
function pageObjects(caps: SelectionCapabilities): boolean {
    return allowsEdit(caps, "object.translateObjects");
}

/** Whether `caps` holds a PDF's annotations, or a caret in a free text's. */
function annotations(caps: SelectionCapabilities): boolean {
    return allowsEdit(
        caps,
        "annotation.deleteAnnotations",
        "annotation.translateAnnotations",
        "annotation.resizeAnnotations",
        "annotation.reorderAnnotations",
    );
}

/** Whether `caps` holds a PDF's or an image's pages, picked in the thumbnails, or
 *  nothing. */
function pagesOrNothing(caps: SelectionCapabilities): boolean {
    return caps.count === 0 || allowsEdit(caps, "page.rotatePages");
}

/** Whether `caps` holds a deck's slides or sections, picked in the thumbnails, or
 *  nothing. */
function slidesOrNothing(caps: SelectionCapabilities): boolean {
    return caps.count === 0 || allowsEdit(caps, "slide.deleteSlides", "slideSection.deleteSlideSections");
}

/** Whether `caps` is a selection one of a deck's own tabs opens for: its slides,
 *  sections or nothing, text, a table's cells, or picked shapes. */
function onDeck(caps: SelectionCapabilities): boolean {
    return slidesOrNothing(caps) || inText(caps) || inTable(caps) || pickedShapes(caps);
}

/** Whether `caps` is a selection one of a word document's own tabs opens for:
 *  text, a table's cells, or picked drawings. */
function onWordDocument(caps: SelectionCapabilities): boolean {
    return inText(caps) || inTable(caps) || pickedShapes(caps);
}

/**
 * The Text tab — the paragraph style picker first, the broadest control and the
 * one the rest refine; then the character half (the font family / size fields
 * and the Increase / Decrease Font Size steps, the Bold / Italic / Underline / Strikethrough / Superscript / Subscript
 * toggles, the Scale dropdown, the Text Color / Highlight pickers), then the
 * paragraph half (the Align + Indent dropdown, the Line & Paragraph Spacing
 * dropdown, and the two list split buttons), then Link, which links the text
 * selected or edits the link it is in, and Equation, which puts one in the
 * text or opens the one selected. For the doc types whose text edits
 * through the shared text engine — a deck's, a word document's, the shapes'
 * over an image; a PDF's text and a spreadsheet's cells don't carry it. A
 * selection in text opens it.
 *
 * The paragraph controls stay a **short** band on purpose: four entries, each
 * dropping its long tail into its own menu. The exact measures — indents and
 * spacing in points, first-line vs hanging, the pagination keeps — are the
 * Paragraph dialog's, which the spacing menu's Line Spacing Options opens, not
 * toolbar width's.
 */
const TEXT_TAB: EditTab = {
    id: "text",
    label: "ribbon.text",
    icon: ICON_TAB_TEXT,
    commands: [
        "paragraphStyle",
        "fontFamily",
        "fontSize",
        "fontSizeUp",
        "fontSizeDown",
        "bold",
        "italic",
        "underline",
        "strikethrough",
        "superscript",
        "subscript",
        "widthScale",
        "textFill",
        "textHighlight",
        "paragraphAlign",
        "lineSpacing",
        "bulletList",
        "numberList",
        "insertLink",
        "insertEquation",
    ] satisfies EditCommandId[],
    opensFor: inText,
};

/** The wordprocessing Text tab — {@link TEXT_TAB}, which its strip opens on: a word
 *  document is edited as text. Image goes before Link, a picture in the line at
 *  the caret, as Word's Insert tab has Pictures before Link, and Breaks after
 *  Equation, a page or column break at the caret, then Page Setup, the caret's
 *  section's, which Word's Layout tab has beside its Breaks, and last Header,
 *  Footer and Page Number, the current page's, as Word's Insert tab has them,
 *  Footnote and Endnote and their dialog, as Word's References tab has
 *  them, with Remove Header or Remove Footer, Link to Previous and Close
 *  Header and Footer showing while the caret is in one, as Word's Header &
 *  Footer tab has them. */
const WORDPROCESSING_TEXT_TAB: EditTab = {
    ...TEXT_TAB,
    commands: TEXT_TAB.commands.flatMap((id) =>
        id === "insertLink"
            ? ["insertImage" as const, id]
            : id === "insertEquation"
              ? [
                    id,
                    "insertBreak" as const,
                    "pageSetup" as const,
                    "insertHeader" as const,
                    "insertFooter" as const,
                    "insertPageNumber" as const,
                    "insertFootnote" as const,
                    "insertEndnote" as const,
                    "noteOptions" as const,
                    "removeHeader" as const,
                    "removeFooter" as const,
                    "linkToPrevious" as const,
                    "closeHeaderFooter" as const,
                ]
              : [id],
    ),
    opensOnEntry: true,
};

/** The presentation Text tab — {@link TEXT_TAB} without the controls a deck has
 *  no use for: the style picker (a slide's paragraphs inherit by outline level,
 *  naming no style) and Scale (`w:w` is docx's, and DrawingML has no horizontal
 *  glyph scale). The tab drops them rather than greying them for good. */
const PRESENTATION_TEXT_TAB: EditTab = {
    ...TEXT_TAB,
    commands: TEXT_TAB.commands.filter((id) => id !== "paragraphStyle" && id !== "widthScale"),
};

/** The image Text tab — the deck's, for the shapes drawn over an image, without
 *  Link and Equation: an image's file holds neither. */
const IMAGE_TEXT_TAB: EditTab = {
    ...PRESENTATION_TEXT_TAB,
    commands: PRESENTATION_TEXT_TAB.commands.filter((id) => id !== "insertLink" && id !== "insertEquation"),
};

/**
 * The Shape tab — new shapes, then outline + appearance + arrangement for
 * graphics objects. Text Box and the gallery's shapes first, dragged out as the
 * Slide and Image tabs' are, as PowerPoint's Shape Format starts with its Insert
 * Shapes; then Change Shape's gallery, then Fill / Line split buttons (color per
 * channel) and Effects, then a button group of the arrangement dropdowns — Order (z-order),
 * Align (align / distribute to the selection or the page) and Rotate
 * (quarter-turn rotations + flips) — and one of Group and Ungroup, then the Format
 * Panel, named beside its icon, which has the paint in full. Picked shapes open it.
 */
const SHAPE_TAB: EditTab = {
    id: "shape",
    label: "ribbon.shape",
    icon: ICON_TAB_SHAPE,
    commands: [
        "insertTextBox",
        "insertGalleryShape",
        "changeShape",
        "shapeFillColor",
        "shapeStrokeColor",
        "shapeEffects",
        "shapeOrder",
        "shapeAlign",
        "shapeRotate",
        "shapeGroup",
        "shapeUngroup",
        "formatPanel",
    ] satisfies EditCommandId[],
    labeled: ["formatPanel"],
    opensFor: pickedShapes,
};

/** The wordprocessing Shape tab — {@link SHAPE_TAB} without Text Box and the
 *  gallery's shapes: nothing places a drawn shape in a word document's flow
 *  yet, only a picture, from its Text tab, and the tab drops them rather than
 *  greying them for good. */
const WORDPROCESSING_SHAPE_TAB: EditTab = {
    ...SHAPE_TAB,
    commands: SHAPE_TAB.commands.filter((id) => id !== "insertTextBox" && id !== "insertGalleryShape"),
};

/**
 * The Table tab — a new table, then the edits and the format of the table the
 * selection is in, on one short band, as an embedded editor has room for: Insert
 * Table — on a deck's slide or over an image's page, as their Slide and Image
 * tabs have it too, or at a caret in a word document's body, not a cell's; then
 * the Select, Insert, Delete and Cells dropdowns and Distribute Columns; Shading,
 * Border Color and Border; the Align and Style dropdowns; and Properties, the
 * dialog holding the measures. A block of cells opens it, a selection with no
 * text of its own to format. A caret in a cell opens the Text tab ahead of it, as
 * a caret in a shape's text does ahead of Shape, but leaves this tab open if it
 * is: selecting a row, deleting it and clicking a cell goes from a block to a
 * caret and back, all of it this tab's work.
 */
const TABLE_TAB: EditTab = {
    id: "table",
    label: "ribbon.table",
    icon: ICON_TAB_TABLE,
    commands: [
        "insertTable",
        "tableSelect",
        "tableInsert",
        "tableDelete",
        "tableCells",
        "tableDistribute",
        "tableShading",
        "tableBorderColor",
        "tableBorder",
        "tableAlign",
        "tableStyle",
        "tableProperties",
    ] satisfies EditCommandId[],
    opensFor: inTable,
    staysOpen: true,
};

/**
 * The Object tab — the portable (PDF) counterpart of {@link SHAPE_TAB}: the Page
 * tab's Text Box and Shapes first, then its own Line, Fill, Opacity and
 * arrangement, gated on the object edits, over the page's content objects
 * (paths, text, images) rather than DrawingML shapes. Picked objects open it, as
 * does a caret in one's text.
 */
const OBJECT_TAB: EditTab = {
    id: "object",
    label: "ribbon.object",
    icon: ICON_TAB_OBJECT,
    commands: [
        "insertTextBox",
        "insertShape",
        "objectStrokeColor",
        "objectFillColor",
        "objectOpacity",
        "objectOrder",
        "objectAlign",
        "objectRotate",
        "objectGroup",
        "objectUngroup",
    ] satisfies EditCommandId[],
    opensFor: pageObjects,
};

/** The Annotate tab, as view mode has it, opened by picked annotations — its
 *  Format group styles them. */
const PORTABLE_ANNOTATE_TAB: EditTab = { ...ANNOTATE_TAB, opensFor: annotations };

/**
 * The image Image tab — the current page's Rotate Left / Right, Flip
 * Horizontal / Vertical, Crop and Image Size, the turns and flips the pages picked
 * in the thumbnails instead, then what is drawn over the page: a text box and the
 * gallery's shapes, dragged out on it, and a table sized on a grid. All icons,
 * named by their tooltips. An image's strip opens on it, and pages picked or
 * nothing selected open it. **Contextual** (see {@link ToolbarTab.contextual}):
 * while a page is cropped, crop mode's own controls show in their place — the
 * aspect the box keeps, Reset, Cancel and Apply — and a page that takes no markup
 * leaves out the text box, the shapes and the table.
 */
const IMAGE_TAB: EditTab = {
    id: "image",
    label: "ribbon.image",
    icon: ICON_TAB_IMAGE,
    commands: [
        "rotatePageLeft",
        "rotatePageRight",
        "flipPageHorizontal",
        "flipPageVertical",
        "cropPage",
        "resizePage",
        "insertTextBox",
        "insertGalleryShape",
        "insertTable",
        "cropAspect",
        "cropReset",
        "cropCancel",
        "cropApply",
    ] satisfies EditCommandId[],
    contextual: true,
    opensOnEntry: true,
    opensFor: pagesOrNothing,
};

/**
 * The portable Page tab: the pages' edits — New Page, a blank page after the
 * current one, and Delete, the two turns and Resize of the current page, or of
 * those picked in the thumbnails — then what goes on a page as its own objects: a
 * text box, shapes and an image. New Page is named beside its icon, the rest by
 * their tooltips. A PDF's strip opens on it, the tools a PDF is usually edited
 * with, and pages picked or nothing selected open it.
 */
const PORTABLE_PAGE_TAB: EditTab = {
    id: "page",
    label: "ribbon.page",
    icon: ICON_TAB_PAGE,
    commands: [
        "pageCreate",
        "pageDelete",
        "pageRotateLeft",
        "pageRotateRight",
        "pageResize",
        "insertTextBox",
        "insertShape",
        "insertPageImage",
    ] satisfies EditCommandId[],
    labeled: ["pageCreate"],
    opensOnEntry: true,
    opensFor: pagesOrNothing,
};

/**
 * The presentation Slide tab: the slides' edits — New Slide, after the current
 * slide, then Delete Slide, Layout and Background, of the current slide or those
 * picked in the thumbnails — then what goes on a slide: a text box and the
 * gallery's shapes, dragged out on it, a picture, and a table sized on a grid —
 * then New Comment, on what is selected or else the slide. New Slide, Layout and
 * Background are named beside their icons, as PowerPoint's are, the rest by
 * their tooltips. A deck's strip opens on it, and slides or sections picked or
 * nothing selected open it.
 */
const PRESENTATION_SLIDE_TAB: EditTab = {
    id: "slide",
    label: "ribbon.slide",
    icon: ICON_TAB_SLIDE,
    commands: [
        "createSlide",
        "deleteSlide",
        "changeLayout",
        "slideBackground",
        "insertTextBox",
        "insertGalleryShape",
        "insertImage",
        "insertTable",
        "newComment",
    ] satisfies EditCommandId[],
    labeled: ["createSlide", "changeLayout", "slideBackground"],
    opensOnEntry: true,
    opensFor: slidesOrNothing,
};

/**
 * The presentation Animation tab: how a slide show arrives at the current slide
 * or those picked in the thumbnails — Transition, the gallery of effects, then
 * Transition Options, how the one picked plays and what moves the show on — then
 * how its shapes are animated — Animation, the gallery of what they play, Effect
 * Options, Start, Duration and Delay, on the animations picked or the selected
 * shapes', and Add Animation, one more on the shapes selected — then the Animation
 * Pane, which lists them, and Preview, which plays the slide shown. Each is named beside its icon. Picked, it
 * stays open over every selection the deck's own tabs open for; a tab ahead of
 * it holds for each of those, so no selection opens it.
 */
const PRESENTATION_ANIMATION_TAB: EditTab = {
    id: "animation",
    label: "ribbon.animation",
    icon: ICON_TAB_ANIMATION,
    commands: [
        "transition",
        "transitionOptions",
        "animation",
        "animationOptions",
        "addAnimation",
        "animationStart",
        "animationDuration",
        "animationDelay",
        "animationPane",
        "previewSlide",
    ] satisfies EditCommandId[],
    labeled: [
        "transition",
        "transitionOptions",
        "animation",
        "animationOptions",
        "addAnimation",
        "animationStart",
        "animationPane",
    ],
    opensFor: onDeck,
    staysOpen: true,
};

/** The Automation tab's commands, a deck's and a word document's alike. */
const AUTOMATION_COMMANDS = [
    "template",
    "insertVariable",
    "insertRepeat",
    "insertCondition",
    "insertChoice",
    "bindingMarkup",
    "dataPanel",
    "preview",
    "generate",
    "refresh",
] satisfies EditCommandId[];

/**
 * The presentation Automation tab — what fills the deck from data: Template,
 * the toggle that makes a plain deck a template and a template plain again;
 * Variable, Repeat, Condition and Choice, each a binding place made of the
 * selection; Binding Markup, its icon alone, which shows or hides the brackets
 * and bars of a template's or an instance's binding places, and Data, the
 * panel listing what the text binds; Preview and Generate — a template's
 * alone — then Refresh, an instance's, each but Binding Markup named beside
 * its icon. Picked, it stays open over every selection the deck's own tabs open
 * for, as a template is written by selecting text and shapes on it; a tab
 * ahead of it holds for each of those, so no selection opens it. Offered only
 * to a session entitled to `automation`, which making a template and filling
 * one need.
 */
const PRESENTATION_AUTOMATION_TAB: EditTab = {
    id: "automation",
    label: "ribbon.automation",
    icon: ICON_TAB_AUTOMATION,
    feature: "automation",
    commands: AUTOMATION_COMMANDS,
    opensFor: onDeck,
    staysOpen: true,
};

/** A word document's Automation tab — the deck's, its binding places made in
 *  the body's text, a table's cells and the text boxes in its flow. Picked, it
 *  stays open over every selection the document's own tabs open for, as the
 *  deck's does. */
const WORDPROCESSING_AUTOMATION_TAB: EditTab = {
    ...PRESENTATION_AUTOMATION_TAB,
    opensFor: onWordDocument,
};

/**
 * The spreadsheet Cell tab — the selected cells themselves as Excel's Home tab
 * formats them: Fill Color, Border Color and Border; Merge & Center; the Number
 * Format dropdown and the two decimal steps; Clear Formats; and New Comment, on
 * the active cell. A workbook's strip opens on it, and a selection of cells
 * opens it.
 */
const CELL_TAB: EditTab = {
    id: "cell",
    label: "ribbon.cell",
    icon: ICON_TAB_CELL,
    commands: [
        "cellFill",
        "cellBorderColor",
        "cellBorder",
        "cellMerge",
        "cellNumberFormat",
        "cellDecimalsUp",
        "cellDecimalsDown",
        "cellClearFormats",
        "newComment",
    ] satisfies EditCommandId[],
    opensOnEntry: true,
    opensFor: sheetCells,
};

/**
 * The spreadsheet Text tab — the selected cells' text as Excel's Home tab
 * formats it: the font fields and the two font size steps, Bold, Italic,
 * Underline and Strikethrough, and Text Color; then how it sits in the cell, as Excel's two alignment rows set
 * it: the Horizontal Alignment dropdown and the two indent steps, which go with
 * it, then the Vertical Alignment and Orientation dropdowns and Wrap Text, which
 * set how the text runs down the cell. A selection of cells opens the
 * Cell tab, ahead of it; picked, it stays open as the selection moves among the
 * cells and into one being typed in.
 */
const SPREADSHEET_TEXT_TAB: EditTab = {
    id: "text",
    label: "ribbon.text",
    icon: ICON_TAB_TEXT,
    commands: [
        "fontFamily",
        "fontSize",
        "fontSizeUp",
        "fontSizeDown",
        "bold",
        "italic",
        "underline",
        "strikethrough",
        "textFill",
        "cellAlignAcross",
        "cellIndentDown",
        "cellIndentUp",
        "cellAlignDown",
        "cellOrientation",
        "cellWrap",
    ] satisfies EditCommandId[],
    opensFor: sheetCells,
    staysOpen: true,
};

/** `docType`'s View tab, as edit mode has it: with the views edit mode alone
 *  offers, and the ruler among its guides where edit mode draws one — over a
 *  PDF's pages, a deck's slides and a word document's pages. */
function editViewTab(docType: UDocType): EditTab {
    return viewTab(docType, { guides: RULED.has(docType) ? ["ruler"] : [] });
}

/** The strip of a doc type with none of its own: no tabs. */
const DEFAULT_TABS: readonly EditTab[] = [];

/** The portable (PDF) strip: its own Page, then Object (the page's content
 *  objects) and Annotate, but no Text tab, then Present, and its View last. */
const PORTABLE_TABS: readonly EditTab[] = [
    PORTABLE_PAGE_TAB,
    OBJECT_TAB,
    PORTABLE_ANNOTATE_TAB,
    presentTab("portable"),
    editViewTab("portable"),
];

/** The presentation strip: its own Slide, then Text (character formatting),
 *  Table and Shape (free-floating graphics), then Animation and Automation,
 *  then Present, and its View last. Table goes ahead of Shape as Text does: a block of cells
 *  also reports the edits of the frame around them, and the first tab holding
 *  for it opens. Animation and Automation come after them all, so one of them
 *  always holds first. */
const PRESENTATION_TABS: readonly EditTab[] = [
    PRESENTATION_SLIDE_TAB,
    PRESENTATION_TEXT_TAB,
    TABLE_TAB,
    SHAPE_TAB,
    PRESENTATION_ANIMATION_TAB,
    PRESENTATION_AUTOMATION_TAB,
    presentTab("presentation"),
    editViewTab("presentation"),
];

/** A word document's Review tab in edit mode: view mode's, with Previous and
 *  Next, then Accept and Reject, after its markup controls, where Word's
 *  Changes group stands. A caret or a range in text keeps it open, ahead of
 *  Text, so stepping through the changes stays on it. */
const WORDPROCESSING_REVIEW_TAB: EditTab = {
    ...REVIEW_TAB,
    commands: [
        "revisions",
        "revisionDisplay",
        "markupOptions",
        "previousRevisionGroup",
        "nextRevisionGroup",
        "acceptRevisions",
        "rejectRevisions",
        "newComment",
    ],
    opensFor: inText,
    staysOpen: true,
};

/** The wordprocessing strip: Text, then Table, then Shape for the drawings in
 *  its flow, then Review, then Automation, and its View last. Automation comes
 *  after them all, so one of them always holds first. */
const WORDPROCESSING_TABS: readonly EditTab[] = [
    WORDPROCESSING_TEXT_TAB,
    TABLE_TAB,
    WORDPROCESSING_SHAPE_TAB,
    WORDPROCESSING_REVIEW_TAB,
    WORDPROCESSING_AUTOMATION_TAB,
    editViewTab("wordprocessing"),
];

/** The wordprocessing strip in review mode: edit mode's, opening on its Review
 *  tab, where the changes recorded are stepped through and settled, rather
 *  than on Text. */
const WORDPROCESSING_REVIEW_MODE_TABS: readonly EditTab[] = [
    TEXT_TAB,
    TABLE_TAB,
    WORDPROCESSING_SHAPE_TAB,
    { ...WORDPROCESSING_REVIEW_TAB, opensOnEntry: true },
    editViewTab("wordprocessing"),
];

/** The image strip: its own Image, then the Text, Table and Shape tabs of what
 *  is drawn over its pages — a deck's, as they are a slide's shapes and tables —
 *  and its View last. Table goes ahead of Shape, as on a deck. */
const IMAGE_TABS: readonly EditTab[] = [IMAGE_TAB, IMAGE_TEXT_TAB, TABLE_TAB, SHAPE_TAB, editViewTab("image")];

/** The spreadsheet strip: its Cell and Text tabs, and its View. */
const SPREADSHEET_TABS: readonly EditTab[] = [CELL_TAB, SPREADSHEET_TEXT_TAB, editViewTab("spreadsheet")];

/** The tab strip of a document of `docType` in `mode`, edit or review mode. */
export function editTabs(docType: UDocType | null, mode: string): readonly EditTab[] {
    if (mode === "review" && docType === "wordprocessing") return WORDPROCESSING_REVIEW_MODE_TABS;
    switch (docType) {
        case "portable":
            return PORTABLE_TABS;
        case "presentation":
            return PRESENTATION_TABS;
        case "wordprocessing":
            return WORDPROCESSING_TABS;
        case "image":
            return IMAGE_TABS;
        case "spreadsheet":
            return SPREADSHEET_TABS;
        default:
            return DEFAULT_TABS;
    }
}
