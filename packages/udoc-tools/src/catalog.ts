import * as z from "zod";

import { defineTool } from "./tool.ts";
import type { Tool } from "./tool.ts";

/** A placeholder until the first real tools: says back the text it's given. */
const echo = defineTool({
    name: "echo",
    description: "Says back the text it's given. It reads and changes nothing.",
    input: z.strictObject({ text: z.string().describe("The text to say back.") }),
    readOnly: true,
    docTypes: ["image", "portable", "presentation", "spreadsheet", "wordprocessing"],
    run: (_session, { text }) => ({ text }),
});

/**
 * Every tool, for every doc type. A name may recur across doc types, each with
 * its own description and schema, but never within one.
 */
export const TOOLS: readonly Tool[] = [echo];
