import type {
    SectionProperties,
    TextBlock,
    TextDrawing,
    WasmSession,
    WordprocessingOutlineItem,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { type PointerGiven, pointer } from "../../address.ts";
import { automationRead, automationSaid } from "../../automation.ts";
import { VIEWER } from "../../search.ts";
import { settled, substitutionsOf, substitutionsOutput } from "../../settle.ts";
import { kindOf as shapeKindOf } from "../../shapes.ts";
import { bodyStep } from "../../steps.ts";
import { cellStoriesOf } from "../../table.ts";
import { drawingsIn, flowOf } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { sectionEnds } from "./address.ts";
import { type BodyParagraph, bodyParagraphs } from "./order.ts";
import { WHOLE } from "./pages.ts";

/** The headers or footers a section names of its own, by slot. */
const references = (which: string) =>
    z
        .object({
            default: z.string().optional().describe(`The ${which} on its pages but those the two below take.`),
            first: z
                .string()
                .optional()
                .describe(`The ${which} on its first page, where \`differentFirstPage\` gives that page its own.`),
            even: z
                .string()
                .optional()
                .describe(`The ${which} on its even pages, where \`differentOddAndEvenPages\` gives them their own.`),
        })
        .optional()
        .describe(
            `The ${which}s it names of its own, by id, as the file gives them. A slot it names none for shows ` +
                `the section before's, as Word's Link to Previous has it, and the first section's shows none: ` +
                `sections showing one ${which} share it, and a change to it shows on all their pages. Absent ` +
                `where it names none of its own.`,
        );

/** A heading, and those under it, as get_structure gives it in a Word document. */
export interface Heading {
    title: string;
    page?: number | undefined;
    part?: Part | undefined;
    headings?: Heading[] | undefined;
}

/** A part of the body: a heading's, from it to the next heading as high or higher, or a section's. */
interface Part {
    at: [{ body: true }];
    start: PointerGiven;
    end?: PointerGiven | undefined;
}

const part = z
    .object({
        at: z.tuple([bodyStep]).describe("The path to the body."),
        start: pointer.describe("Where it starts: the heading's, or the table's it's in."),
        end: pointer
            .optional()
            .describe(
                "Where it ends: where the next heading as high or higher starts, or the table it's in. Absent for " +
                    "the body's end.",
            ),
    })
    .describe(
        "Its part, from it to the next heading as high or higher: what's under it, as read_text takes a range, " +
            "its `at`, `start` and `end` as they are. Absent where its paragraph isn't found.",
    );

const heading: z.ZodType<Heading> = z.lazy(() =>
    z.object({
        title: z.string().describe("Its number and its text, as the Navigation pane lists it."),
        page: z
            .int()
            .min(1)
            .optional()
            .describe(
                "The page it starts on, counting from 1 as the pages stand, whatever a page number field " +
                    "shows. Absent where it's on none: hidden.",
            ),
        part: part.optional(),
        headings: z.array(heading).optional().describe("The headings under it. Absent for none."),
    }),
);

/** How many tables and drawings of each kind a Word document's body holds. */
interface BodyCounts {
    tables: number;
    pictures: number;
    charts: number;
    shapes: number;
}

/**
 * A Word document's structure: its pages, its sections' page setup and the
 * headers and footers they name, its headings with their pages, how many
 * tables, drawings, comments and tracked changes it holds, and whether it's a
 * template.
 */
export const wordprocessingGetStructure = defineTool({
    name: "get_structure",
    description:
        "Gives the document's structure without its content: how many pages it has; every section of its body " +
        "in order, by number, with its part of the body, how it starts, its pages' size, margins and columns, " +
        "and the headers and footers it names, by id; its headings as the Navigation pane lists them, as a tree, each with its " +
        "page and its part, the range of what's under it, which read_text reads; how many tables, pictures, charts, other drawings, comments and revisions, its tracked changes, it holds; and " +
        "whether it's a template, or an instance made from one. Call it first, to find your way around and " +
        'decide what to read. People say "section 3.2" for a heading and what\'s under it, not for a Word ' +
        "section, which is a stretch of pages with one page setup. It lays the whole document out, so on a " +
        "long one it takes a moment.",
    input: z.strictObject({}),
    output: z.object({
        pages: z
            .int()
            .min(0)
            .describe(
                "How many pages it has in the view it shows in, 1 in Pageless view, laid out in the fonts " +
                    "`substitutions` names where it names any.",
            ),
        automation: automationSaid("document"),
        differentOddAndEvenPages: z
            .literal(true)
            .optional()
            .describe("Present where even pages have a header and footer of their own: Different Odd & Even Pages."),
        sections: z.array(
            z.object({
                n: z
                    .int()
                    .min(1)
                    .describe(
                        "Its number, counting from 1, as set_section_page_margins, create_header and create_footer " +
                            "take it.",
                    ),
                part: z
                    .object({
                        at: z.tuple([bodyStep]).describe("The path to the body."),
                        start: pointer.describe("Where it starts."),
                        end: pointer
                            .optional()
                            .describe("Where it ends: past the paragraph mark ending it. Absent for the body's end."),
                    })
                    .describe(
                        "Its part of the body, as read_text takes a range, its `at`, `start` and `end` as they are.",
                    ),
                start: z
                    .enum(["nextPage", "continuous", "evenPage", "oddPage", "nextColumn"])
                    .describe(
                        "Where it starts after the section before: on the next page, on the same page, on the next " +
                            "even or odd page, or in the next column.",
                    ),
                page: z
                    .object({ width: z.number(), height: z.number() })
                    .optional()
                    .describe("Its pages' size, in points, 72 to the inch. Absent where the file gives none."),
                margins: z
                    .object({ top: z.number(), right: z.number(), bottom: z.number(), left: z.number() })
                    .optional()
                    .describe("Its pages' margins, in points. Absent where the file gives none."),
                columns: z.int().min(2).optional().describe("How many columns its text is in. Absent for one."),
                differentFirstPage: z
                    .literal(true)
                    .optional()
                    .describe("Present where its first page has a header and footer of its own: Different First Page."),
                headers: references("header"),
                footers: references("footer"),
            }),
        ),
        headings: z
            .array(heading)
            .describe("The headings at the top of the tree, each with those under it. Empty for a document without."),
        counts: z
            .object({
                tables: z.int().min(0).describe("Its body's tables, those in other tables' cells too."),
                pictures: z.int().min(0).describe("Its body's pictures."),
                charts: z.int().min(0).describe("Its body's charts."),
                shapes: z
                    .int()
                    .min(0)
                    .describe("Its body's other drawings: shapes and text boxes, groups, diagrams and the rest."),
                comments: z.int().min(0).describe("Its comment threads, as list_comments lists them."),
                revisions: z
                    .int()
                    .min(0)
                    .describe(
                        "Its revisions, its tracked changes, as list_revisions and the Reviewing pane list them: a " +
                            "word replaced is one.",
                    ),
            })
            .describe(
                "How many of each it holds. The body's don't count what's in a header, a footer or a text box, " +
                    "or a drawing a tracked change deletes.",
            ),
        substitutions: substitutionsOutput,
    }),
    errors: ["layout_not_ready"],
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session, _input, context) => {
        const { wordprocessing } = session;
        const { model } = wordprocessing;
        // Laid out whole, as the view it shows in lays it out, once every font it asks for is in.
        const pages = await settled(context, () => {
            const plane = wordprocessing.layout.plane(session.currentPlane(VIEWER));
            plane.update(WHOLE);
            return plane.pageCount() ?? 0;
        });
        const sections = [];
        const body: BodyCounts = { tables: 0, pictures: 0, charts: 0, shapes: 0 };
        const ends = sectionEnds(session);
        for (const [index, end] of ends.entries()) {
            const properties = model.root.section(index).properties();
            if (!properties) continue;
            const start = { offset: index === 0 ? 0 : ends[index - 1]! };
            const last = index === ends.length - 1;
            const part = { at: [{ body: true }] as [{ body: true }], start, ...(last ? {} : { end: { offset: end } }) };
            sections.push({ n: index + 1, part, ...told(properties) });
        }
        countIn(model.root.body().blocks, body);
        const comments = model.comments.dump()?.comments ?? [];
        return {
            pages,
            ...automationRead(model.automation.dump()),
            ...(model.settings.evenAndOddHeaders() ? { differentOddAndEvenPages: true as const } : {}),
            sections,
            headings: headingsOf(session, wordprocessing.outline().items, bodyParagraphs(session)),
            counts: {
                ...body,
                comments: comments.filter((comment) => comment.replyTo === undefined).length,
                revisions: wordprocessing.revisions().length,
            },
            ...substitutionsOf(session),
        };
    },
});

/** What a section's properties tell of its pages, and the headers and footers it names. */
function told(properties: SectionProperties) {
    const { start, pageSize, pageMargins, columns, titlePage } = properties;
    const headers = bySlot(properties.headers);
    const footers = bySlot(properties.footers);
    return {
        start,
        ...(pageSize ? { page: { width: pageSize.width, height: pageSize.height } } : {}),
        ...(pageMargins
            ? {
                  margins: {
                      top: pageMargins.top,
                      right: pageMargins.right,
                      bottom: pageMargins.bottom,
                      left: pageMargins.left,
                  },
              }
            : {}),
        ...(columns && columns.count > 1 ? { columns: columns.count } : {}),
        ...(titlePage ? { differentFirstPage: true as const } : {}),
        ...(headers ? { headers } : {}),
        ...(footers ? { footers } : {}),
    };
}

/** `refs` by the slot each fills: none for no refs. */
function bySlot(refs: readonly { kind: "default" | "first" | "even"; id: string }[]) {
    if (refs.length === 0) return undefined;
    return Object.fromEntries(refs.map(({ kind, id }) => [kind, id])) as Partial<
        Record<"default" | "first" | "even", string>
    >;
}

/**
 * `items` of the outline, each with the page it starts on in the view shown,
 * its part, and those under it: `paragraphs`, the body's, in the order the
 * engine names them by, and `next` the paragraph of the heading after them
 * all, as high as their parent or higher, none for the body's end.
 */
function headingsOf(
    session: WasmSession,
    items: readonly WordprocessingOutlineItem[],
    paragraphs: readonly BodyParagraph[],
    next?: number,
): Heading[] {
    return items.map(({ title, paragraph, children }, index) => {
        const page = session.wordprocessing.paragraphPage(session.currentPlane(VIEWER), paragraph);
        const following = items[index + 1]?.paragraph ?? next;
        const part = partOf(paragraphs, paragraph, following);
        return {
            title,
            ...(page !== undefined ? { page: page + 1 } : {}),
            ...(part !== undefined ? { part } : {}),
            ...(children.length > 0 ? { headings: headingsOf(session, children, paragraphs, following) } : {}),
        };
    });
}

/**
 * The part of the heading paragraph `heading` starts, to paragraph `next`'s
 * start or the body's end, each by its place in `paragraphs`: from the block
 * of the body each is in. Undefined for a heading not there.
 */
function partOf(paragraphs: readonly BodyParagraph[], heading: number, next: number | undefined): Part | undefined {
    const from = paragraphs[heading];
    if (!from) return undefined;
    const to = next === undefined ? undefined : paragraphs[next];
    return { at: [{ body: true }], start: from.top, ...(to ? { end: { ...to.top } } : {}) };
}

/** Add the tables and drawings `blocks` hold, those in their tables' cells too, to `counts`. */
function countIn(blocks: readonly TextBlock[], counts: BodyCounts): void {
    for (const block of flowOf(blocks)) {
        if ("paragraph" in block) {
            for (const drawing of drawingsIn(block.paragraph.spans)) counts[kindOf(drawing)] += 1;
            continue;
        }
        counts.tables += 1;
        for (const story of cellStoriesOf(block.table.table)) countIn(story.blocks, counts);
    }
}

/** What `drawing` counts as: a picture, a chart, or another shape. */
function kindOf({ tree: { root } }: TextDrawing): "pictures" | "charts" | "shapes" {
    const kind = shapeKindOf(root);
    if (kind === "picture" || kind === "media") return "pictures";
    return kind === "chart" ? "charts" : "shapes";
}
