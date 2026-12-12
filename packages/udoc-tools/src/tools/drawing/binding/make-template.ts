import type { WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { tagsIn } from "../../../binding.ts";
import { executeAll } from "../../../edit.ts";
import { ToolError } from "../../../error.ts";
import { engineText, recordsIn } from "../../../text.ts";
import { defineTool } from "../../../tool.ts";
import { bindingsNow, bindingsOf } from "./list-bindings.ts";
import { type OfficeBindings, automationEdit, inState } from "./office.ts";

/** The data a tool takes: an object, each name's value text, a number, a bool, a list, an object or null. */
export const bindingData = z.record(z.string(), z.unknown());

/** Makes a plain Word document or presentation a template, its tags its binding places. */
export function makeTemplate(office: OfficeBindings) {
    return defineTool({
        name: "make_template",
        description:
            `Makes the plain ${office.noun} a template, as the editor's Template does, as one step to undo: each ` +
            "tag written in its text, `{{client.name}}` say, becomes a binding place, which a fill writes from " +
            "data, and a tag that's wrong stays text. `sampleData`, where given, becomes its sample data, what " +
            "the tags replaced, as set_sample_data gives it. Make it only when the person asks: list_bindings " +
            "checks the tags first. Returns what list_bindings does, now it's a template." +
            (office.docType === "wordprocessing"
                ? " A tag in a tracked change, still to be accepted or rejected, refuses: making a template reads " +
                  "tracked text as if accepted."
                : ""),
        input: z.strictObject({
            sampleData: bindingData
                .optional()
                .describe(
                    "Its sample data: for each path the tags bind, the text it replaced, `{ client: { name: " +
                        '"Alice" } }`, a list for a repeat and `true` or `false` for a condition. Absent for none.',
                ),
        }),
        output: z.object(bindingsNow(office)),
        errors: ["not_plain", ...(office.docType === "wordprocessing" ? (["tracked_tags"] as const) : [])],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session, { sampleData }) => {
            inState(session, office, "plain", "only a plain one is made a template.");
            const tracked = trackedTags(session, office);
            if (tracked.length > 0) {
                throw new ToolError(
                    "tracked_tags",
                    `${tracked.map((tag) => `\`${tag}\``).join(", ")} ${tracked.length > 1 ? "are" : "is"} in a ` +
                        "tracked change, which making a template would read as if accepted. Accept or reject the " +
                        "change first, or ask the person to.",
                );
            }
            executeAll(session, [
                automationEdit("makeTemplate"),
                ...(sampleData ? [automationEdit({ setSampleData: { data: sampleData as never } })] : []),
            ]);
            return bindingsOf(session, office) as never;
        },
    });
}

/** The tags in `office`'s document's text that a tracked change adds or takes away, any of it, each once. */
function trackedTags(session: WasmSession, office: OfficeBindings): string[] {
    const tracked = new Set<string>();
    for (const { story } of office.texts(session)) {
        const changed = [...recordsIn(story).values()].flat().filter((place) => place.gone !== undefined);
        if (changed.length === 0) continue;
        for (const tag of tagsIn(engineText(story))) {
            if (tag.kind && "literal" in tag.kind) continue;
            const { start, end } = tag.range;
            if (changed.some((place) => place.start < end && start < place.end)) tracked.add(tag.text);
        }
    }
    return [...tracked];
}

/** Makes a template plain again, its binding places written back as their tags: the engine's `makePlain`. */
export function makePlain(office: OfficeBindings) {
    return defineTool({
        name: "make_plain",
        description:
            `Makes the template ${office.noun} plain again, as one step to undo: each binding place written back ` +
            "as its tags, `{{client.name}}` say, in the text they stand in, and its sample data gone, so it's an " +
            "ordinary document a person edits as text. make_template makes it a template again. Make it only when " +
            "the person asks. Returns what list_bindings does, now it's plain: its tags, as text.",
        input: z.strictObject({}),
        output: z.object(bindingsNow(office)),
        errors: ["not_template"],
        readOnly: false,
        docTypes: [office.docType],
        run: async (session) => {
            inState(session, office, "template", "only a template is made plain.");
            executeAll(session, [automationEdit("makePlain")]);
            return bindingsOf(session, office) as never;
        },
    });
}
