import type { Automation } from "@docmentis/udoc-wasm";
import * as z from "zod";

/**
 * What a structure tool says of the automation of a document, a `noun` such
 * as `presentation`: whether it's a template or an instance, and of which.
 */
export function automationSaid(noun: string) {
    return z
        .object({
            role: z
                .enum(["template", "instance"])
                .describe(
                    `\`template\` for a ${noun} that makes other ${noun}s, its bindings filled in from data; ` +
                        `\`instance\` for a ${noun} made from one.`,
                ),
            template: z
                .string()
                .describe("The template's id: a template's own, or that of the one an instance was made from."),
            data: z
                .literal(true)
                .optional()
                .describe(
                    "Present where it holds data: a template's sample data, or the data an instance was filled with.",
                ),
        })
        .optional()
        .describe(`What makes it a template or an instance. Absent for a plain ${noun}.`);
}

/** What `automation`, a document's automation part, says of it; nothing for a plain document, which has none. */
export function automationRead(
    automation: Automation | undefined,
): { automation: NonNullable<z.output<ReturnType<typeof automationSaid>>> } | Record<string, never> {
    if (automation === undefined) return {};
    const { role } = automation;
    const said =
        "template" in role
            ? { role: "template" as const, template: role.template.id, data: role.template.sampleData }
            : { role: "instance" as const, template: role.instance.template, data: role.instance.data };
    return {
        automation: {
            role: said.role,
            template: said.template,
            ...(said.data !== undefined ? { data: true as const } : {}),
        },
    };
}
