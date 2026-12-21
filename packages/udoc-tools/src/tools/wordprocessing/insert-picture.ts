import type { TextBlock, TextDrawing, TextFragment, TextStory } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { range, rangeIn } from "../../address.ts";
import { execute, inOneStep, written } from "../../edit.ts";
import {
    OFFICE_PICTURES,
    PICTURE_ERRORS,
    alt,
    picture,
    pictureFile,
    pictureShape,
    pictureSides,
    pictureSize,
    staged,
} from "../../picture.ts";
import { changedNow, substitutionsOutput } from "../../settle.ts";
import { blocksOf, indexAt, spansIn } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { WORD_TRACKING, recording, replacedIn, trackedBy } from "../../track.ts";
import { minting } from "../drawing/table/office.ts";
import { RANGE_ERRORS, rangeGivenIn, storyOf } from "../drawing/text/office.ts";
import { EDIT_TEXT_ERRORS, editTextAt, editTextPath } from "./address.ts";
import { type DrawingRead, wordDrawing, wordDrawingsRead } from "./read-text.ts";
import { roomAt } from "./room.ts";

/** The widest and the tallest Word makes a picture, in points: 22 inches, its page. */
const MOST = 1584;

/** A picture in a Word document's text, as Word's Insert Picture puts one: in its line, as a character. */
export const wordprocessingInsertPicture = defineTool({
    name: "insert_picture",
    description:
        `Inserts a picture into a text, as one step to undo, as Word's Insert Picture does: ${OFFICE_PICTURES}, ` +
        "from its file or its bytes. It stands in the line, as a character: at the end of the text between " +
        "`start` and `end`, or that `quote` says in it, as read_text or find_text gives it, or at its start with " +
        "`before`, in the text `at` reaches, a header's, a table cell's or a text box's too. With `ownParagraph` " +
        "it goes in a paragraph of its own after that, as a figure does. It goes in at its own size, scaled down " +
        "to fit the width of the text's lines and the height of its page, unless `width` or `height` say " +
        "otherwise. Returns it as read_text gives it, and where it is in the text: insert_text writes a caption " +
        "after it, patch_paragraph_properties centres its paragraph, set_drawing_placement floats it with the " +
        "text wrapped around it, and set_drawing_extents sizes it.",
    input: z.strictObject({
        at: editTextPath,
        ...range,
        before: z.boolean().default(false).describe("At the start of the text meant, rather than at its end."),
        ownParagraph: z
            .boolean()
            .default(false)
            .describe(
                "In a new paragraph of its own, in the document's default style, after the paragraph it would go " +
                    "in, or with `before`, before it. Where that paragraph is empty, the picture goes in it.",
            ),
        picture,
        ...pictureSides(MOST),
        alt,
        ...WORD_TRACKING.input,
    }),
    output: z.object({
        drawing: (wordDrawing as z.ZodType<DrawingRead>).describe(
            "The picture, as read_text gives it among its paragraph's drawings, laid out: the page it stands on and " +
                "where, and how big it is.",
        ),
        start: written.shape.start.describe("Where the picture is in the text `at` reaches: it takes one offset."),
        end: written.shape.end.describe("Where it ends, which text goes after it at."),
        substitutions: substitutionsOutput,
        ...WORD_TRACKING.output,
    }),
    errors: [...EDIT_TEXT_ERRORS, ...RANGE_ERRORS, ...PICTURE_ERRORS, "layout_not_ready"],
    readOnly: false,
    docTypes: ["wordprocessing"],
    run: async (session, input, context) => {
        const { at: path, before, ownParagraph, picture: given, width, height, alt: says, track } = input;
        const file = await pictureFile(context, given);
        const revision = recording(session, context, track);
        const at = editTextAt(session, path);
        const story = storyOf(at, "insert_text gives it text first.");
        const found = rangeIn(story, at.name, rangeGivenIn(input));
        const place = before ? found.start : found.end;
        const image = staged(session, file);
        const mint = minting(session);
        const [id, shape] = [mint(), mint()];
        const extents = pictureSize(image.size, roomAt(session, path, place.offset), { width, height });
        const drawing: TextDrawing = {
            id,
            extents,
            locks: { noChangeAspect: true },
            placement: "inline",
            tree: { root: { picture: pictureShape(shape, image.id, { x: 0, y: 0, ...extents }, says) } },
        };
        const own = ownParagraph ? ownPlace(story, place.offset, before) : undefined;
        const where = own ? { offset: own.offset } : place;
        const fragment: TextFragment = own?.paragraph
            ? { blocks: own.paragraph === "before" ? [holding(drawing), holding()] : [holding(), holding(drawing)] }
            : spansIn(story, where.offset, (properties) => [{ drawing: { ...drawing, properties } }]);
        const offset = inOneStep(session, () => {
            const replace = at.edit({ replaceText: { range: { start: where, end: where }, fragment } });
            const inserted = replacedIn(execute(session, replace, revision))?.inserted.start ?? where.offset;
            // A paragraph's end before it, where the new paragraph comes after the last.
            const offset = own?.paragraph === "after" ? inserted + 1 : inserted;
            // The new paragraph takes the format of the one it's split from: the default style's instead.
            if (own?.paragraph) {
                const paragraph = { start: offset, end: offset + 1 };
                execute(session, at.edit({ applyParagraphStyle: { range: paragraph, style: null } }), revision);
            }
            return offset;
        });
        return {
            ...(await changedNow(session, context, "read_text", () => ({
                drawing: wordDrawingsRead(session, path, [id])[0]!,
            }))),
            start: { offset },
            end: { offset: offset + 1 },
            ...trackedBy(WORD_TRACKING, revision),
        };
    },
});

/**
 * Where in `story` a picture in a paragraph of its own goes, by the block
 * `offset` is in, after it or `before` it: in that block where it's an empty
 * paragraph; else in a new `paragraph`, split off `before` the block that
 * comes after it, or `after` the story's last.
 */
function ownPlace(
    story: TextStory,
    offset: number,
    before: boolean,
): { readonly offset: number; readonly paragraph?: "before" | "after" } {
    const blocks = blocksOf(story);
    const index = indexAt(blocks, offset);
    const here = blocks[index];
    if (!here) return { offset };
    if ("paragraph" in here.block && here.start.offset === here.end.offset) return { offset: here.start.offset };
    if (before) return { offset: here.start.offset, paragraph: "before" };
    const next = blocks[index + 1];
    return next ? { offset: next.start.offset, paragraph: "before" } : { offset: here.end.offset, paragraph: "after" };
}

/** An unformatted paragraph holding `drawing`, or nothing. */
function holding(drawing?: TextDrawing): TextBlock {
    return {
        paragraph: {
            properties: { props: [] },
            end: { mark: { properties: { props: [] } } },
            spans: drawing ? [{ drawing }] : [],
        },
    };
}
