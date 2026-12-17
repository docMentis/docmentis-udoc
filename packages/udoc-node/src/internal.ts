// Internal API — for the docMentis packages built on this one, not for
// embedders. udoc-server, udoc-cli and udoc-mcp name themselves here, so the engine
// reports them in place of udoc-node, and read the environment alike.
export { createAs } from "./node.js";
export type { Wrapper } from "./node.js";
export { engineOptionsFromEnvironment } from "./environment.js";
export type { EnvironmentOptions } from "./environment.js";
// The formats a path's extension names, which udoc-cli and udoc-mcp open and
// save files by.
export { savedFormat, signaturelessFormat } from "./format.js";
// What of a deck prints, and the sizes of paper and the views a schedule prints,
// which udoc-cli and udoc-server take one of by name.
export { PAPERS, PRINT_LAYOUTS, VIEWS } from "./paper.js";
