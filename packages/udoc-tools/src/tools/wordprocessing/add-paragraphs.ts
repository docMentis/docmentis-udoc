import type { TextBlock, TextCommand, TextParagraph, TextParagraphPropertyKey } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { pointer, range, rangeIn } from "../../address.ts";
import { executeAll, partOf } from "../../edit.ts";
import { ToolError } from "../../error.ts";
import { blocksOf, indexAt } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { sectionEdit, sectionStory } from "./address.ts";
import { defaultStyle, paragraphStyle } from "./styles.ts";

/** Paragraphs added to a section's text, after a paragraph or before it. */
export const wordprocessingAddParagraphs = defineTool({
    name: "add_paragraphs",
    description:
        "Adds paragraphs to a section's text, as one step to undo: after the paragraph or table between " +
        "`start` and `end` or that `quote` says, as read_document or find_text gives it, or `before` it; after " +
        "the section's last paragraph, or before its first, where neither is given. Each is in the paragraph style " +
        "given, such as `heading 2` or `List Bullet`, else the document's default, body text. Returns where " +
        "each is, in order.",
    input: z.strictObject({
        section: z.string().describe("The id of the section, as read_document gives it."),
        ...range,
        before: z.boolean().default(false).describe("Before the paragraph, rather than after it."),
        paragraphs: z
            .array(
                z.strictObject({
                    text: z.string().describe("Its text. A line's end in it makes a paragraph of each line."),
                    style: z
                        .string()
                        .min(1)
                        .optional()
                        .describe("The name of its paragraph style, as read_document gives one. Absent for body text."),
                }),
            )
            .min(1)
            .max(500)
            .describe("The paragraphs to add, in order."),
    }),
    output: z.object({
        paragraphs: z
            .array(z.object({ start: pointer, end: pointer }))
            .describe("Where each paragraph added is in the section's text, in order."),
    }),
    errors: ["no_section", "no_paragraph", "no_style", "bad_range", "no_match", "ambiguous", "stale"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, { section, start, end, quote, before, paragraphs }) => {
        const body = sectionStory(session, section);
        const given = { start, end, quote };
        const blocks = blocksOf(body);
        let index = before ? 0 : blocks.length - 1;
        if (partOf(given)) {
            const found = rangeIn(body, `section ${section}'s text`, given);
            // After the block its last character is in, or before the one it starts in.
            const { start: from, end: to } = found;
            index = indexAt(blocks, before ? from.offset : Math.max(from.offset, to.offset - 1));
        }
        // Next to a table, they go next to the paragraph on that side of it.
        const placed = blocks[index];
        if (placed && "table" in placed.block) {
            index += before ? -1 : 1;
            before = !before;
        }
        const next = blocks[index];
        if (!next || !("paragraph" in next.block)) {
            throw new ToolError("no_paragraph", "There's no paragraph on that side of the table to add them next to.");
        }
        const lines = paragraphs.flatMap(({ text, style }) =>
            text
                .replace(/\r\n?/gu, "\n")
                .split("\n")
                .map((line) => ({ text: line, style })),
        );
        const fallback = defaultStyle(session);
        const styles = lines.map(({ style }) => (style !== undefined ? paragraphStyle(session, style) : fallback));
        const added: TextBlock[] = lines.map(({ text }, index) => ({
            paragraph: {
                properties: { props: styles[index] !== undefined ? [{ styleRef: styles[index] }] : [] },
                end: { mark: { properties: { props: [] } } },
                spans: text ? [{ regular: { properties: { props: [] }, text } }] : [],
            },
        }));
        const { paragraph } = next.block;
        // The paragraph it goes next to keeps its own end: an empty one, in its format, takes the place of the
        // end its text moves to, which the engine gives the paragraph added there.
        const kept: TextBlock = {
            paragraph: {
                properties: paragraph.properties,
                ...(paragraph.end !== undefined ? { end: paragraph.end } : {}),
                spans: [],
            },
        };
        const at = before ? next.start : next.end;
        const fragment = { blocks: before ? [...added, kept] : [kept, ...added] };
        // Where each added paragraph is: in order, each its text and its end long.
        let offset = before ? next.start.offset : next.end.offset + 1;
        const where = lines.map(({ text }) => {
            const length = Array.from(text).length;
            const range = { start: { offset }, end: { offset: offset + length } };
            offset += length + 1;
            return range;
        });
        const merged = before ? 0 : lines.length - 1;
        const commands: TextCommand[] = [
            { replaceText: { range: { start: at, end: at }, fragment } },
            // The one that took the end of the paragraph it goes next to took its format, set again.
            ...restyling(paragraph, where[merged]!, styles[merged]),
        ];
        executeAll(
            session,
            commands.map((command) => sectionEdit(body, command)),
        );
        return { paragraphs: where };
    },
});

/** The commands putting the paragraph at `range` in style `style`, clearing what it took of `from`'s format. */
function restyling(
    from: TextParagraph,
    { start, end }: { start: { offset: number }; end: { offset: number } },
    style: string | undefined,
): TextCommand[] {
    const keys = from.properties.props.map((property) => Object.keys(property)[0] as TextParagraphPropertyKey);
    const range = { start: start.offset, end: end.offset };
    return [
        ...(keys.length > 0 ? [{ clearParagraphProperties: { range, keys } }] : []),
        { applyParagraphStyle: { range, style: style ?? null } },
    ];
}
