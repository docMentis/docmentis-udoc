// Internal API — for the docMentis packages built on this one, not for
// embedders. A package names itself here so the engine reports it, hands
// `createAs` its own class and its extension of the shell, and builds that
// extension from what the shell lends it.
export { createAs } from "./base.js";
export { automates, filledDataOf, sampleDataOf } from "./app/data-bindings.js";
export { deleteRemoteDocument, remoteCopy, remoteFill, remoteInstance } from "./app/remote.js";
export type { WorkerClient, Wrapper } from "./worker/WorkerClient.js";
export type { UIShell, UIShellOptions } from "./app/shell.js";
export type {
    DocumentStandIn,
    ExtensionMode,
    ExtensionPanel,
    ExtensionPanelView,
    PageSpacing,
    RevisionAction,
    SlideShowLoop,
    UIExtension,
    UIShellHost,
} from "./extension.js";
export { fragmentFromHtml, parseFragment, UDOC_FRAGMENT_FORMAT } from "./app/clipboard.js";
export { deleteTable, tableSlotSelection, wordTableSelection } from "./app/table-selection.js";
export type { ClipboardCopy } from "./app/clipboard.js";
export type { SlideBindingRun, UIState } from "./app/state.js";
export {
    BAR_H,
    BRACKET_TICK,
    bindingRings,
    bracketGap,
    coveringTick,
    holdsSlides,
    stackBars,
} from "./app/strip-bindings.js";
export type { Feature } from "@docmentis/udoc-wasm";
export { startLocalCollaborationService } from "./worker/LocalCollaborationService.js";
export { createMenuController, menuStep, on, optionStep, subscribeSelector } from "./framework/index.js";
export { setDisabled, setupRovingTabindex } from "./app/a11y.js";
export { createModalLayer } from "./app/modal-layer.js";
export { uniqueId } from "./app/unique-id.js";
export type { MenuController, MenuControllerOptions, Store } from "./framework/index.js";
export type { Action } from "./app/actions.js";
export {
    alignMenuToBounds,
    createButton,
    createDropdownButton,
    createMenuDivider,
    createMenuItem,
    createSegmentButton,
    createSplitButton,
    nameButton,
    scrollIntoList,
    setActiveOption,
    wireRadioGroup,
} from "./app/components/controls.js";
export type { DropdownButton, SegmentButton, SplitButton } from "./app/components/controls.js";
export { createSelect } from "./app/components/Select.js";
export type { Select, SelectOption } from "./app/components/Select.js";
export { createFormError } from "./app/components/FormError.js";
export type { FormError } from "./app/components/FormError.js";
export { createStepper, withStepper } from "./app/components/Stepper.js";
export type { Steps } from "./app/stepping.js";
export { applyPaintBar, displayToActivePaint, paintSwatch } from "./app/components/Ribbon.js";
export type { BandCanvas, BandColors, BandLayer, BandStrip, GuideBand } from "./app/components/GuideBands.js";
export { DRAG_THRESHOLD } from "./app/components/Canvas.js";
export type { CanvasGesture, CanvasGestureHost } from "./app/components/Canvas.js";
export type {
    ChromeBox,
    ChromeFrame,
    KeepOutRect,
    Preview,
    SelectionChrome,
    SelectionExtent,
    SelectionPlacement,
} from "./app/components/SelectionLayer.js";
export { pageViewportAffine } from "./app/components/SelectionLayer.js";
export { applyPoint, fromComponents, invert } from "./app/components/affine.js";
export type { Affine } from "./app/components/affine.js";
export { buildOpacityInput } from "./app/components/ColorPicker.js";
export {
    buildOpacityPanel,
    buildPaintPanel,
    DEFAULT_OFFICE_THEME,
    themeSwatches,
} from "./app/components/PaintPanel.js";
export type {
    LineDash,
    PaintPanelConfig,
    PaintSpec,
    PaintTransform,
    StrokeStyle,
    ThemeSwatch,
} from "./app/components/PaintPanel.js";
export {
    allowsEdit,
    allowsTableEdit,
    allowsTextEdit,
    drawingProperties,
    EMPTY_SELECTION_PAINT,
    EMPTY_SELECTION_TEXT_FORMAT,
    resolvedColorDisplay,
    selectionEditKind,
    selectionPaint,
    selectionStart,
    selectionTextFormat,
    sheetCellFormat,
    sheetCellMerged,
    tableEdit,
    tableShadingDisplay,
} from "./geometry.js";
export type { DocumentLayout, Size } from "./geometry.js";
export type {
    PaintDisplay,
    SelectionBox,
    SelectionCapabilities,
    SelectionEditKind,
    SelectionHandle,
    SelectionPaint,
    SelectionTextFormat,
    TableEditKind,
    TextFormatState,
    TextParagraphAlign,
    ThemePalette,
} from "./geometry.js";
export type {
    AlignEdge,
    BindingEntry,
    BindingOptionRef,
    BindingOtherwiseRef,
    BindingPlaceRef,
    EditAxis,
    SelectionEdit,
    SelectionEditFamily,
    TableEdit,
    ZOrder,
} from "./worker/protocol.js";
export { ANNOTATE_TAB, arrangementFor, presentTab, profileFor, REVIEW_TAB, viewTab } from "./app/profiles.js";
export { panelOpenable, showsPageless, VIEW_MODE } from "./app/state.js";
export type { CommandId, ShapeKind, ToolbarTab } from "./app/state.js";
export { segmentsFor, STROKE_WIDTH as SHAPE_STROKE_WIDTH } from "./app/shapes.js";
export type { ShapePoint } from "./app/shapes.js";
export { commandContext, COPY_MENU_ITEM } from "./app/commands.js";
export { textLinkFollows, textLinkUrl } from "./app/destinations.js";
export { buildMenuInto } from "./app/components/menuItems.js";
export type {
    CommandContext,
    CommandDef,
    EnabledWhen,
    MenuAction,
    MenuItem,
    PaintChannel,
    PickerOption,
    PickerSection,
    RibbonControl,
    RibbonControlEnv,
} from "./app/commands.js";
export { createI18n, MESSAGE_PACKS } from "./app/i18n/index.js";
export type { AnnouncementKey, I18n, Message } from "./app/i18n/index.js";
export * from "./app/icons.js";
// The transitions and the animations by the names an agent's tools call them,
// which the editor's Animation tab words, and a motion path changed as they change it.
export {
    animationName,
    animationOptionName,
    clickNumbers,
    comesHome,
    pathBounds,
    pathCloses,
    pathEnd,
    pathHandles,
    pathHeading,
    pathStart,
    pathThrough,
    reversedPath,
    steppedTo,
    stretchedPath,
    thinned,
    TRANSITION_SECTIONS,
    transitionOf,
    turnedPath,
} from "@docmentis/udoc-tools/internal";
export type { PathHandle, SlideTransitionEffect } from "@docmentis/udoc-tools/internal";
