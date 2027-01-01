// The menu rows edit mode adds carry an intent of its own, which the shell hands
// back to edit mode (`UIExtension.menuAction`).
import type {
    AnimationCommand,
    AnimationPatch,
    AnimationPreset,
    SectionStart,
    TableLook,
    TableSelectionEdit,
    TextBreakKind,
    TransitionPatch,
} from "@docmentis/udoc-wasm";
import { tableEdit } from "@docmentis/udoc-ui/internal";
import type { AlignEdge, EditAxis, MenuAction, TextParagraphAlign, ZOrder } from "@docmentis/udoc-ui/internal";
import type { AnimationChange, AnimationTextEdit, GalleryMenu } from "./animation-edits.js";
import {
    buildAnimationText,
    changeAnimations,
    deleteAnimations,
    moveAnimations,
    patchAnimations,
    pickAnimation,
    pickAnimationOption,
    playAnimations,
    setAnimationTrigger,
} from "./animation.js";
import { alignCellsAcross, alignCellsDown, turnCellText } from "./cell-format.js";
import type { CellAcross, CellDown } from "./cell-format.js";
import type { ClipboardOp } from "./context-menu.js";
import type { FormatSection } from "./components/FormatPanel.js";
import type { CropAspect } from "./crop-box.js";
import type { EffectPart } from "./effects-edit.js";
import { pickEffect, pickThreeD } from "./format.js";
import { insertBreak, insertSectionBreak } from "./insert.js";
import { copyLink, openLink, removeLink } from "./link.js";
import { convertNote } from "./note-options.js";
import type { DrawnKind } from "./path-drawing.js";
import { settleRevisions } from "./review.js";
import type { RevisionScope } from "./review.js";
import { editState, updateEditState } from "./state.js";
import type { TableSelectScope } from "./table.js";
import { deleteTable, toggleTableLook } from "./table-format.js";
import type { ParagraphSpaceEdge } from "./text-format.js";
import type { ThreeDPart } from "./three-d-edit.js";
import type { EditTools } from "./tools.js";
import { patchTransition } from "./transition.js";

/**
 * What activating one of edit mode's menu rows does. Each variant carries its
 * full payload, so the handler is a switch on `kind` with no side lookup
 * tables. `reorder` is the Order dropdown's z-order; `align` / `distribute`
 * / `flip` / `rotate` the Align and Rotate dropdowns; `alignToPage` the Align
 * dropdown's reference toggle (a UI flag, not a document edit). `clipboard` /
 * `delete` are the context menu's acts on the selection, and `selectTable` /
 * `tableEdit` its rows over a table, as the Table tab's are, with `deleteTable`
 * the table itself and `toggleTableLook` one of its Style Options;
 * `tableProperties` opens the Table Properties dialog, which edit mode holds,
 * `editEquation` the Equation dialog on the equation selected, `editLink`
 * the Link dialog, and `formatParagraph` the Paragraph dialog on the
 * paragraphs the selection touches; `openLink`, `copyLink` and `removeLink` act on the link the
 * selection is in, and `convertNote` on the footnote or endnote the caret is in.
 * `cellAlignAcross` / `cellAlignDown` are the Cell tab's Alignment rows and
 * `cellTurn` its Orientation rows, which read the active cell when run, as a
 * second press of one of Excel's buttons takes it back; `formatCellAlignment`
 * opens the Format Cell Alignment dialog, which edit mode holds.
 * `cropAspect` is crop mode's Aspect Ratio dropdown. `settleRevisions` is the
 * Review tab's Accept and Reject menus' rows, and `insertBreak` and
 * `insertSectionBreak` a word document's Breaks menu's. `patchTransition` is the
 * Animation tab's Transition and Transition Options menus' rows: a patch of the
 * transition of the slides acted on, played once where `play` says.
 * `pickAnimation` is a row of the gallery of animations, in Animation or in Add
 * Animation, and `drawMotionPath` draws a path on the slide for either;
 * `pickAnimationOption` an option of the animations picked, the edits giving
 * it them, and `changeAnimations` changes the value their effect is set to, from
 * what it is; `buildAnimationText` how a text plays them; `patchAnimations` their
 * start and how often they play; `setAnimationTrigger` the shape whose click plays
 * them, or null for none; `playAnimations` plays them, `moveAnimations` moves them
 * that many places on in the order, and `deleteAnimations` takes them away.
 * `pickEffect` and `pickThreeD` are rows of the Shape tab's Effects menu, and
 * `openFormat` opens the Format panel.
 *
 * The first six are the paragraph menus' rows. `indent` carries a *step*, not
 * a measure: an indent is relative per paragraph — a selection spanning two
 * levels keeps their offset instead of flattening to one — so the engine owns
 * what one step means (the list level of a listed paragraph, the left indent of
 * any other), and the menu only says which way.
 */
export type EditMenuAction =
    | { kind: "widthScale"; scale: number }
    | { kind: "paragraphAlign"; align: TextParagraphAlign }
    | { kind: "indent"; delta: number }
    | { kind: "lineSpacing"; lines: number }
    | { kind: "paragraphSpace"; edge: ParagraphSpaceEdge }
    | { kind: "formatParagraph" }
    | { kind: "reorder"; order: ZOrder }
    | { kind: "align"; edge: AlignEdge }
    | { kind: "alignToPage" }
    | { kind: "distribute"; axis: EditAxis }
    | { kind: "flip"; axis: EditAxis }
    | { kind: "rotate"; angle: number }
    | { kind: "clipboard"; op: ClipboardOp }
    | { kind: "delete" }
    | { kind: "selectTable"; scope: TableSelectScope }
    | { kind: "selectSheet"; scope: "rows" | "columns" | "sheet" }
    | { kind: "tableEdit"; edit: TableSelectionEdit }
    | { kind: "deleteTable" }
    | { kind: "toggleTableLook"; flag: keyof TableLook }
    | { kind: "tableProperties" }
    | { kind: "editEquation" }
    | { kind: "editLink" }
    | { kind: "openLink" }
    | { kind: "copyLink" }
    | { kind: "removeLink" }
    | { kind: "convertNote" }
    | { kind: "cellAlignAcross"; across: CellAcross }
    | { kind: "cellAlignDown"; down: CellDown }
    | { kind: "cellTurn"; rotation: number }
    | { kind: "formatCellAlignment" }
    | { kind: "cropAspect"; aspect: CropAspect }
    | { kind: "settleRevisions"; accept: boolean; scope: RevisionScope }
    | { kind: "insertBreak"; breakKind: TextBreakKind }
    | { kind: "insertSectionBreak"; start: SectionStart }
    | { kind: "patchTransition"; patch: TransitionPatch; play: boolean }
    | { kind: "pickAnimation"; menu: GalleryMenu; preset: AnimationPreset }
    | { kind: "drawMotionPath"; menu: GalleryMenu; draw: DrawnKind }
    | { kind: "pickAnimationOption"; commands: readonly AnimationCommand[] }
    | { kind: "changeAnimations"; change: AnimationChange }
    | { kind: "buildAnimationText"; edit: AnimationTextEdit }
    | { kind: "patchAnimations"; patch: AnimationPatch }
    | { kind: "setAnimationTrigger"; trigger: string | null }
    | { kind: "playAnimations" }
    | { kind: "moveAnimations"; step: number }
    | { kind: "deleteAnimations" }
    | { kind: "pickEffect"; part: EffectPart; value: string }
    | { kind: "pickThreeD"; part: ThreeDPart; value: string }
    | { kind: "openFormat"; section: FormatSection };

/** `action` as a shell {@link MenuAction}: carried as the extension's own. */
export function editAction(action: EditMenuAction): MenuAction {
    return { kind: "extension", action };
}

/** Run one of edit mode's menu rows' intents on the current selection. */
export function runEditMenuAction(tools: EditTools, action: EditMenuAction): void {
    const { arrange, text, clipboard, crop, pathDrawing, host } = tools;
    // Whatever else is picked, a path being drawn is given up.
    pathDrawing.cancel();
    switch (action.kind) {
        case "reorder":
            void arrange.reorderSelection(action.order);
            break;
        case "align":
            void arrange.alignSelection(action.edge);
            break;
        case "distribute":
            void arrange.distributeSelection(action.axis);
            break;
        case "flip":
            void arrange.flipSelection(action.axis);
            break;
        case "rotate":
            void arrange.rotateSelectionEach(action.angle);
            break;
        case "alignToPage":
            updateEditState(host.store, { alignToPage: !editState(host.store.getState()).alignToPage });
            break;
        case "widthScale":
            void text.patchCharacterProperties([{ widthScale: action.scale }]);
            break;
        case "paragraphAlign":
            void text.patchParagraphProperties([{ align: action.align }]);
            break;
        case "lineSpacing":
            void text.patchParagraphProperties([{ lineSpacing: { percent: action.lines } }]);
            break;
        case "paragraphSpace":
            void text.toggleParagraphSpace(action.edge);
            break;
        case "indent":
            void text.indentSelection(action.delta);
            break;
        case "clipboard":
            switch (action.op) {
                case "cut":
                    clipboard.cut();
                    break;
                case "paste":
                    void clipboard.paste();
                    break;
            }
            break;
        case "delete":
            void host.deleteSelection();
            break;
        case "selectSheet":
            // Presence, as a table's Select: a workbook grid's selection widened
            // to whole rows or columns, or the whole sheet.
            if (action.scope === "sheet") host.client.selectSheet();
            else host.client.widenSheetSelection(action.scope);
            break;
        case "selectTable":
            // Presence, not an edit: the three widenings re-state what is
            // picked inside the table and report fresh geometry, so they go
            // straight to the client rather than through the edit path.
            switch (action.scope) {
                case "rows":
                    host.client.selectTableRows();
                    break;
                case "columns":
                    host.client.selectTableColumns();
                    break;
                case "table":
                    host.client.selectTable();
                    break;
            }
            break;
        case "tableEdit": {
            // A structural edit on the table the selection sits in — one
            // committing edit like any other. The engine binds it to the
            // innermost table the selection is in; its kind (`deleteRows`, not
            // `delete`) is what keeps it off the frame around that table.
            const edit = tableEdit(action.edit);
            void host.commit(
                () => host.client.executeOnSelection(edit),
                edit.kind === "deleteRows" || edit.kind === "deleteColumns" ? "announcement.deleted" : undefined,
            );
            break;
        }
        case "deleteTable":
            void deleteTable(host);
            break;
        case "toggleTableLook":
            void text.selectionLaidOut().then((proceed) => {
                if (proceed) void toggleTableLook(host, action.flag);
            });
            break;
        case "cellAlignAcross":
            void alignCellsAcross(host, action.across);
            break;
        case "cellAlignDown":
            void alignCellsDown(host, action.down);
            break;
        case "cellTurn":
            void turnCellText(host, action.rotation);
            break;
        case "openLink":
            openLink(host);
            break;
        case "copyLink":
            void copyLink(host);
            break;
        case "removeLink":
            void removeLink(host);
            break;
        case "convertNote":
            void convertNote(host);
            break;
        case "insertBreak":
            void insertBreak(host, action.breakKind);
            break;
        case "insertSectionBreak":
            void insertSectionBreak(host, action.start);
            break;
        case "tableProperties":
        case "editEquation":
        case "editLink":
        case "formatCellAlignment":
        case "formatParagraph":
            // The dialogs are edit mode's, which opens them before this is
            // reached.
            break;
        case "cropAspect":
            crop.setAspect(action.aspect);
            break;
        case "settleRevisions":
            void settleRevisions(host, action.accept, action.scope);
            break;
        case "patchTransition":
            void patchTransition(host, action.patch, action.play);
            break;
        case "pickAnimation":
            void pickAnimation(host, action.menu, action.preset);
            break;
        case "drawMotionPath":
            pathDrawing.start(action.draw, action.menu);
            break;
        case "pickAnimationOption":
            void pickAnimationOption(host, action.commands);
            break;
        case "changeAnimations":
            void changeAnimations(host, action.change);
            break;
        case "buildAnimationText":
            void buildAnimationText(host, action.edit);
            break;
        case "setAnimationTrigger":
            void setAnimationTrigger(host, action.trigger);
            break;
        case "patchAnimations":
            void patchAnimations(host, action.patch);
            break;
        case "playAnimations":
            playAnimations(host);
            break;
        case "moveAnimations":
            void moveAnimations(host, action.step);
            break;
        case "deleteAnimations":
            void deleteAnimations(host);
            break;
        case "pickEffect":
            void pickEffect(host, action.part, action.value);
            break;
        case "pickThreeD":
            void pickThreeD(host, action.part, action.value);
            break;
        case "openFormat":
            tools.format.open(action.section);
            break;
    }
}
