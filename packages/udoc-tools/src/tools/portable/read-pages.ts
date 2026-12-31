import type { Annotation, AnnotationMarkup, Color, LinkAnnotation, Page, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { sourceUri } from "../../source.ts";
import { storyText } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { box, boxOn, hexOf, kindOf, pageOf } from "./pages.ts";

/** The most characters of pages one call gives back, as JSON: some 15,000 tokens. */
const LIMIT = 60_000;

/** A comment's reply, as read. */
const reply = z.object({
    id: z.string().describe("Its id, to name it by in an edit."),
    author: z.string().optional().describe("Who wrote it, as the file names them. Absent where it doesn't."),
    text: z.string().optional().describe("What it says. Absent for nothing."),
});

/** A page, as read. */
interface PageRead {
    n: number;
    text?: string;
    source?: string;
    noText?: true;
    links?: z.output<typeof link>[];
    annotations?: z.output<typeof annotation>[];
}

const link = z.object({
    box,
    page: z.int().min(1).optional().describe("The page it goes to."),
    uri: z.string().optional().describe("The web address it opens."),
    file: z.string().optional().describe("The file it opens, another PDF or not."),
});

export const annotation = z.object({
    id: z.string().describe("Its id, to name it by in an edit."),
    kind: z
        .string()
        .describe(
            "What it is, as the PDF names it: `text` for a sticky note, `freeText` for text typed on the page, " +
                "`highlight`, `underline`, `strikeOut`, `square`, `ink`, `stamp`, ….",
        ),
    box,
    author: z.string().optional().describe("Who made it, as the file names them. Absent where it doesn't."),
    text: z.string().optional().describe("What it says: a note's, a comment's. Absent for nothing."),
    replies: z.array(reply).optional().describe("The replies to it, in order. Absent for none."),
    color: z
        .string()
        .optional()
        .describe(
            "The color it's drawn in, `#RRGGBB`: a highlight's, a line's, a note's. Absent for none, or for one " +
                "in a color space of the file's own.",
        ),
    fill: z
        .string()
        .optional()
        .describe("What a box, an ellipse or a polygon is filled with, `#RRGGBB`. Absent for none."),
    opacity: z.number().optional().describe("How opaque it is, from 0 to 1. Absent for opaque."),
    lineWidth: z.number().optional().describe("How wide its line is, in points. Absent where it gives none."),
    locked: z
        .literal(true)
        .optional()
        .describe("Present where it's locked: it can't be moved, resized or deleted, as a PDF editor won't."),
});

/** What PDF pages hold: their text, their links and their annotations. */
export const portableReadPages = defineTool({
    name: "read_pages",
    description:
        "Reads pages `from` to `to`, all of them by default: each page's text in reading order, a line at a time " +
        "as search reads it; or, for a page with none to read, a scan's, that it has none. " +
        "With it each page's links, with the page or the web address each goes to, and its annotations, the " +
        "comments, highlights and marks people made on it, with who made each and what it says. Boxes are in " +
        "points from the page's top left as it shows. A form's fields aren't among the annotations. On a long " +
        "document it stops short to keep its answer short, and `next` says where to go on. It lays out each page " +
        "it reads, so reading a large document whole takes a while: get_structure and find_text find the pages " +
        "you need.",
    input: z.strictObject({
        from: z.int().min(1).default(1).describe("The number of the first page to read."),
        to: z.int().min(1).optional().describe("The number of the last page to read. Absent for the last of all."),
    }),
    output: z.object({
        pages: z.array(
            z.object({
                n: z.int().min(1).describe("Its number, counting from 1, as people see it."),
                text: z
                    .string()
                    .optional()
                    .describe("Its text in reading order, a line at a time. Absent for a page with none to read."),
                source: z.string().optional().describe("Where its text is, to cite it by. Absent with `text`."),
                noText: z
                    .literal(true)
                    .optional()
                    .describe(
                        "Present for a page with no text to read, which find_text can't find either: a scan's, one " +
                            "only drawn, or one whose fonts don't say which characters they draw.",
                    ),
                links: z
                    .array(link)
                    .optional()
                    .describe(
                        "Its links, where a click goes: a page, a web address or a file, none of them where it " +
                            "goes elsewhere, runs a script, say, or to a page the document no longer has. Absent for none.",
                    ),
                annotations: z
                    .array(annotation)
                    .optional()
                    .describe("Its annotations as they show, back to front, its links aside. Absent for none."),
            }),
        ),
        next: z
            .int()
            .min(1)
            .optional()
            .describe(
                "The number of the next page to read, where this stopped short of `to` to keep its answer short: " +
                    "read again from it. Absent where it read through `to`.",
            ),
    }),
    readOnly: true,
    docTypes: ["portable"],
    run: async (session, { from, to }) => {
        const { portable } = session;
        const ids = portable.model.root.pageIds();
        const last = Math.min(to ?? ids.length, ids.length);
        const pages: PageRead[] = [];
        let size = 0;
        for (let n = from; n <= last; n++) {
            const page = pageRead(session, ids[n - 1]!, n);
            size += JSON.stringify(page).length;
            // Always at least one page, however much it holds.
            if (size > LIMIT && pages.length > 0) return { pages, next: n };
            pages.push(page);
        }
        return { pages };
    },
});

/** Page `n`, by its id, read: its text, its links and its annotations. */
function pageRead(session: WasmSession, id: string, n: number): PageRead {
    const { portable } = session;
    const text = portable.pageText(n - 1) ?? "";
    const read: PageRead = text.trim() ? { n, text, source: sourceUri({ page: n }) } : { n, noText: true };
    const page = portable.model.page(id).dump();
    if (!page) return read;
    const shown = shownOn(session, id);
    const links = shown.flatMap(({ kind, rect }) =>
        typeof kind === "object" && "link" in kind ? [linkRead(session, page, rect, kind.link)] : [],
    );
    const annotations = annotationsRead(page, shown);
    return {
        ...read,
        ...(links.length > 0 ? { links } : {}),
        ...(annotations.length > 0 ? { annotations } : {}),
    };
}

/** The annotations of the page `id` that show on screen, back to front. */
function shownOn(session: WasmSession, id: string): Annotation[] {
    const { portable } = session;
    return (portable.model.page(id).annotations.dump()?.annotations ?? []).flatMap((annotationId) => {
        const found = portable.model.page(id).annotation(annotationId).dump();
        return found && shows(found) ? [found] : [];
    });
}

/** The annotations of the page `id`, as read_pages reads them: none for a page there isn't. */
export function pageAnnotations(session: WasmSession, id: string): z.output<typeof annotation>[] {
    const page = session.portable.model.page(id).dump();
    return page ? annotationsRead(page, shownOn(session, id)) : [];
}

/**
 * Whether `annotation` shows on screen as a reader shows it: not hidden, not
 * set to print alone, not a kind the reader doesn't know set to stay unseen,
 * and not a host's own passing mark.
 */
function shows({ flags, kind, ephemeral }: Annotation): boolean {
    if (flags.hidden || flags.noView || ephemeral) return false;
    return !(flags.invisible && typeof kind === "object" && "unknown" in kind);
}

/** A link on `page` at `rect`, read: its box and where it goes. */
function linkRead(
    session: WasmSession,
    page: Page,
    rect: Annotation["rect"],
    { action, destination }: LinkAnnotation,
): z.output<typeof link> {
    const goes = pageOf(session, { action, destination });
    const kind = action?.kind;
    const uri = typeof kind === "object" && "uri" in kind ? kind.uri.uri : null;
    const opens =
        typeof kind === "object"
            ? "goToR" in kind
                ? kind.goToR.file
                : "launch" in kind
                  ? kind.launch.file
                  : null
            : null;
    const file = opens?.unicodeFile ?? opens?.file;
    return {
        box: boxOn(page, rect),
        ...(goes !== undefined ? { page: goes + 1 } : {}),
        ...(uri ? { uri } : {}),
        ...(file ? { file } : {}),
    };
}

/**
 * The annotations of `page` among `shown` but its links, read, back to front:
 * a reply under the annotation it replies to where that's shown, by itself
 * where it isn't. Neither a popup, the window a comment's text opens in, nor a
 * form field's widget, which aren't marks people made on the page.
 */
function annotationsRead(page: Page, shown: readonly Annotation[]): z.output<typeof annotation>[] {
    const marks = shown.filter(({ kind }) => {
        if (typeof kind !== "object") return true;
        return !("link" in kind || "popup" in kind || "widget" in kind);
    });
    const ids = new Set(marks.flatMap(({ id }) => id ?? []));
    const replies = new Map<string, z.output<typeof reply>[]>();
    const tops: Annotation[] = [];
    for (const mark of marks) {
        const to = markupOf(mark)?.inReplyTo;
        if (to && ids.has(to)) {
            replies.set(to, [...(replies.get(to) ?? []), said(mark)]);
        } else {
            tops.push(mark);
        }
    }
    return tops.map((mark) => {
        const answers = mark.id !== undefined ? (replies.get(mark.id) ?? []) : [];
        return {
            kind: kindOf(mark),
            box: boxOn(page, mark.rect),
            ...said(mark),
            ...(answers.length > 0 ? { replies: answers } : {}),
            ...styleOf(mark),
        };
    });
}

/**
 * Who made `annotation` and what it says, each where it's given, with its id:
 * a text box's text, which its shape holds, else its `/Contents`.
 */
function said(annotation: Annotation): z.output<typeof reply> {
    const author = markupOf(annotation)?.author?.trim();
    const { kind } = annotation;
    const shape = typeof kind === "object" && "freeText" in kind ? kind.freeText.shape?.root : undefined;
    const body = shape && "shape" in shape ? shape.shape.textBody : undefined;
    const text = (body && "story" in body.content ? storyText(body.content.story) : annotation.contents)?.trim();
    return { id: annotation.id ?? "", ...(author ? { author } : {}), ...(text ? { text } : {}) };
}

/** How `mark` is drawn, each where it's given: its color, its fill, its opacity and its line; and whether it's locked. */
function styleOf(
    mark: Annotation,
): Pick<z.output<typeof annotation>, "color" | "fill" | "opacity" | "lineWidth" | "locked"> {
    const color = mark.color ? hexOf(mark.color) : undefined;
    const entries = typeof mark.kind === "object" ? (Object.values(mark.kind)[0] as object | undefined) : undefined;
    const interior = entries && "interiorColor" in entries ? (entries.interiorColor as Color | null) : null;
    const fill = interior ? hexOf(interior) : undefined;
    const opacity = markupOf(mark)?.opacity;
    const lineWidth = mark.borderStyle?.width ?? mark.border?.width;
    return {
        ...(color ? { color } : {}),
        ...(fill ? { fill } : {}),
        ...(opacity !== null && opacity !== undefined && opacity < 1 ? { opacity } : {}),
        ...(lineWidth !== undefined ? { lineWidth } : {}),
        ...(mark.flags.locked ? { locked: true as const } : {}),
    };
}

/** What a markup annotation, a comment, a highlight, a stamp, holds besides: its author and the one it replies to. */
export function markupOf({ kind }: Annotation): AnnotationMarkup | undefined {
    if (typeof kind !== "object") return undefined;
    const entries = Object.values(kind)[0] as { markup?: AnnotationMarkup } | undefined;
    return entries?.markup;
}
