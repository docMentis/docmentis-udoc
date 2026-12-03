// Internal API — for the docMentis packages built on this one, not for
// embedders. udoc-server and udoc-cli name themselves here, so the engine
// reports them in place of udoc-node, and read the environment alike.
export { createAs } from "./node.js";
export type { Wrapper } from "./node.js";
export { engineOptionsFromEnvironment } from "./environment.js";
export type { EnvironmentOptions } from "./environment.js";
