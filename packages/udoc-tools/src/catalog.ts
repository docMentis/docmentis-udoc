import * as z from "zod";

import { defineTool } from "./tool.ts";
import type { Tool } from "./tool.ts";

/** A placeholder until the first real tools: says back the text it's given. */
const echo = defineTool({
    name: "echo",
    description: "Says back the text it's given. It reads and changes nothing.",
    input: z.strictObject({ text: z.string().describe("The text to say back.") }),
    output: z.object({ text: z.string().describe("The text it was given.") }),
    readOnly: true,
    docTypes: ["image", "portable", "presentation", "spreadsheet", "wordprocessing"],
    run: async (_session, { text }) => ({ text }),
});

const CATALOG = [echo] as const;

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
