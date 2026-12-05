import type { Tool } from "./tool.ts";

/**
 * Every tool, for every doc type. A name may recur across doc types, each with
 * its own description and schema, but never within one.
 */
export const TOOLS: readonly Tool[] = [];
