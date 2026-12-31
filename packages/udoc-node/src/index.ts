export { UDocNode } from "./node.js";
export type { OpenOptions, OpenRemoteOptions, UDocNodeOptions } from "./node.js";
// The session is a type only: `UDocNode.open` is the way to get one.
export type {
    RemoteCheckpointResponse,
    SaveImpactOptions,
    SaveOptions,
    SavePackageOptions,
    UDocSession,
} from "./session.js";
// The error every failure is reported as.
export { UDocError } from "@docmentis/udoc-wasm/error";
export type { UDocErrorCode, UDocErrorDetail } from "@docmentis/udoc-wasm/error";
// A tool's own failure, which `UDocSession.callTool` rejects with.
export { ToolError } from "@docmentis/udoc-tools/error";
// What a tool returned, as content for a model: its text, its pictures, and
// the document's text it read, as sources a model cites and a host finds again.
export { parseSource, textRangeOf, toolContent } from "@docmentis/udoc-tools/content";
export type { TextSource, ToolContent, ToolContentOptions, ToolImage, ToolSource } from "@docmentis/udoc-tools/content";
// What a model is to know with the tools, and the guides to doing a task well
// with them, for a host to give it.
export { agentBriefing } from "@docmentis/udoc-tools/briefing";
export type { BriefingOptions } from "@docmentis/udoc-tools/briefing";
export { listGuides, readGuide } from "@docmentis/udoc-tools/guide";
export type { Guide } from "@docmentis/udoc-tools/guide";
// A document in and out: what it opened as, and the formats it saves and
// exports to.
export type {
    ExportFormat,
    FileFormat,
    PageExportFormat,
    SaveImpact,
    SaveSignature,
    SaveStrategy,
    UDocType,
} from "@docmentis/udoc-wasm";
// What of a document an export prints, and how it goes on paper.
export type { ExportOptions, PrintView } from "./paper.js";
export type { ProjectPaper, ProjectView } from "@docmentis/udoc-wasm";
// The views a session shows a document in.
export type { PresentationView, ProjectLayout, SheetView, WordprocessingView } from "./view.js";
// A watermark, for `UDocSession.setWatermarks`.
export type {
    Watermark,
    WatermarkAnchor,
    WatermarkContent,
    WatermarkImage,
    WatermarkPlacement,
    WatermarkShape,
    WatermarkTarget,
    WatermarkText,
} from "@docmentis/udoc-wasm";
// What `UDocSession.cutLog` answers.
export type { LogCut } from "@docmentis/udoc-wasm";
// What a session is entitled to, and the features a call can need.
export type { Entitlements, Feature } from "@docmentis/udoc-wasm";
// A command `UDocSession.execute` runs and what it did, and a deck's or a
// Word document's automation and bindings, which `UDocSession.automation` and
// `UDocSession.bindings` read.
export type {
    Automation,
    AutomationCommand,
    AutomationRole,
    Binding,
    BindingData,
    BindingReport,
    BindingSchema,
    BindingValue,
    PresentationBindingEntry,
    PresentationBindingPlaceRef,
    TextBindingLevel,
    UDocCommand,
    UDocOutcome,
    WordprocessingBindingEntry,
    WordprocessingBindingPlaceRef,
} from "@docmentis/udoc-wasm";
export { isFileFormat } from "./format.js";
