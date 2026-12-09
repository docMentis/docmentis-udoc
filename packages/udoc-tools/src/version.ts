import * as z from "zod";

/** What every answer carries beside a tool's own output. */
const versioned = {
    version: z
        .string()
        .describe(
            "The state of the document this answer reflects, a token that changes with every edit, the agent's " +
                "and others'.",
        ),
};

/** The `version` every answer carries. */
export interface Versioned {
    version: string;
}

/** `output`, a tool's own output schema, with the `version` every answer carries. */
export function withVersion<Output extends z.ZodObject>(output: Output) {
    return output.extend(versioned);
}
