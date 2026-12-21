import type { WasmSession } from "@docmentis/udoc-wasm";

import { blocksOf } from "../../text.ts";
import type { WORD_TRACKING } from "../../track.ts";
import { type OfficeBindings, type Report, refId } from "../drawing/automation/office.ts";
import { BODY_TEXT_ERRORS, type BodyTextPath, bodyTextPath, textsInBody } from "./address.ts";
import type { WordTextRead } from "./read-text.ts";
import { wordprocessingTable } from "./table.ts";
import { wordprocessingText } from "./text.ts";

/**
 * How a Word document holds its bindings: binding places in its sections'
 * text, a table cell's and a text box's in it, and around a table's rows.
 * The engine binds no header, footer or note, and no drawing.
 */
export const wordprocessingBindings: OfficeBindings<{ at: typeof bodyTextPath }, typeof WORD_TRACKING, WordTextRead> = {
    docType: "wordprocessing",
    noun: "document",
    // The engine binds in the sections' text alone, no header's or footer's.
    text: { ...wordprocessingText, address: { at: bodyTextPath }, errors: BODY_TEXT_ERRORS },
    table: wordprocessingTable,
    at: bodyTextPath,
    automation: (session) => session.wordprocessing.model.automation.dump(),
    report: (session): Report => {
        const { schema, entries } = session.wordprocessing.model.automation.bindings();
        return {
            schema,
            entries: entries.map((entry) => {
                if ("tag" in entry) {
                    const { location, text, path, error } = entry.tag;
                    return {
                        tag: { selection: location && session.searchMatchSelection(location), text, path, error },
                    };
                }
                const { bindingPlace, binding, path, error, options = [], otherwise } = entry.place;
                return {
                    place: {
                        ref: bindingPlace,
                        binding,
                        path,
                        error,
                        options: [
                            ...options.map((option) => ({ id: refId(option.id), binding: { option: option.binding } })),
                            ...(otherwise ? [{ id: refId(otherwise), binding: { otherwise: {} } }] : []),
                        ],
                    },
                };
            }),
        };
    },
    texts: (session) => bodyTexts(session),
    *tables(session) {
        for (const { address, story } of bodyTexts(session)) {
            for (const { block } of blocksOf(story)) {
                if ("table" in block)
                    yield { address: { ...address, table: block.table.table.id }, table: block.table.table };
            }
        }
    },
};

/** Each text of the body, the body's own first, then each cell's and each text box's in it, with its address. */
function* bodyTexts(session: WasmSession) {
    for (const { at, story } of textsInBody(session)) yield { address: { at: at as BodyTextPath }, story };
}
