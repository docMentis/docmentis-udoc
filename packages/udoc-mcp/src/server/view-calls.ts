// What a view of a document asks of the server, call by call: the app's, which
// its client carries as tools (app.ts), and a browser tab's, over HTTP
// (links.ts).

import * as z from "zod";

import { VIEW_TOOLS } from "../protocol.ts";
import type { Views } from "./views.ts";

/** One call: what it's named, what it takes, and what it does. */
export interface ViewCall {
    readonly name: string;
    /** What it does, for a client to say. */
    readonly title: string;
    readonly input: z.ZodObject;
    /** Whether it changes nothing. */
    readonly readOnly: boolean;
    /** Run it on `input`, as {@link ViewCall.input} gives it: `signal` aborts once no one waits for the answer. */
    run(input: never, signal: AbortSignal): Promise<object> | object;
}

/** The calls a view makes on `views`. */
export function viewCalls(views: Views): ViewCall[] {
    const call = <Shape extends z.ZodRawShape>(
        name: string,
        title: string,
        shape: Shape,
        run: (input: z.output<z.ZodObject<Shape>>, signal: AbortSignal) => Promise<object> | object,
        readOnly = true,
    ): ViewCall => ({ name, title, input: z.strictObject(shape), readOnly, run });
    const of = { document: z.string(), view: z.int() };
    return [
        call(
            VIEW_TOOLS.open,
            "Give the document",
            { ...of, packed: z.boolean().default(false) },
            ({ document, view, packed }) => views.open(document, view, packed),
        ),
        call(
            VIEW_TOOLS.save,
            "Save the document to its file",
            { ...of, overwrite: z.boolean().default(false) },
            ({ document, view, overwrite }) => views.save(document, view, overwrite),
            false,
        ),
        call(
            VIEW_TOOLS.changes,
            "Wait for a change of the document",
            { ...of, change: z.int(), held: z.base64().optional() },
            ({ document, view, change, held }, signal) =>
                views.changes(
                    document,
                    view,
                    { change, ...(held !== undefined ? { held: Buffer.from(held, "base64") } : {}) },
                    signal,
                ),
        ),
        call(VIEW_TOOLS.page, "Give a page as a picture", { ...of, page: z.int().min(1) }, ({ document, view, page }) =>
            views.page(document, view, page),
        ),
        call(VIEW_TOOLS.bytes, "Give more of an answer", { id: z.string(), offset: z.int().min(0) }, ({ id, offset }) =>
            views.bytes(id, offset),
        ),
    ];
}
