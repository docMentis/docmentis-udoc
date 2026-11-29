// Public API — the common surface every docMentis document UI shares, and the
// editor's own: its class, its options and events, its modes and its words.
export * from "@docmentis/udoc-ui";
export { UDocEditor } from "./editor.js";
export type { GenerateOptions, UDocEditorEvents, UDocEditorOptions } from "./editor.js";
// The data a template is filled with, as `generateToBytes` takes it.
export type { BindingData, BindingValue } from "@docmentis/udoc-wasm";
export type { EditorMode } from "./mode.js";
// The chrome's words: `Messages` keys the `translations` option.
export type { Messages } from "./i18n/index.js";
