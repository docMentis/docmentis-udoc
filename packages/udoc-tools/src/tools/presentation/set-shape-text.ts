import type {
    ShapeCommand,
    ShapeNode,
    TextBlock,
    TextCharacterProperties,
    TextCommand,
    TextFragment,
    TextParagraph,
    TextStory,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "../../error.ts";
import { storyEnd } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { slideNamed } from "./slides.ts";

/** A shape's text, set: what it said replaced whole, each paragraph in the format of the one it takes the place of. */
export const presentationSetShapeText = defineTool({
    name: "set_shape_text",
    description:
        "Sets a shape's text: all it says replaced by `text`, a paragraph per line, as one step to undo. Each " +
        "paragraph keeps the format of the one in its place, in order, the last taking the last's: its bullet, " +
        "level and alignment, and its first character's font, size and color. A shape without text, such as a " +
        "drawn rectangle, gets it. read_slides gives the slide's and the shape's ids. Text longer than what it " +
        "replaces can overflow its shape: render_slides shows whether it fits.",
    input: z.strictObject({
        slide: z.string().describe("The id of the slide the shape is on."),
        shape: z.string().describe("The shape's id."),
        text: z.string().describe("Its new text, a line per paragraph. Empty clears it."),
    }),
    output: z.object({}),
    errors: ["no_slide", "no_shape", "no_text"],
    readOnly: false,
    docTypes: ["presentation"],
    run: async (session, { slide, shape, text }) => {
        slideNamed(session, slide);
        const tree = session.presentation.model.shapeTree({ slide }).dump();
        const node = tree && "group" in tree.root ? find(tree.root.group.children, shape) : undefined;
        if (!node) throw new ToolError("no_shape", `Slide ${slide} has no shape with the id ${shape}.`);
        if (!("shape" in node)) throw new ToolError("no_text", `Shape ${shape} ${textless(node)}`);
        const lines = text.replace(/\r\n?/gu, "\n").split("\n");
        const story = node.shape.textBody?.story;
        if (!story && text === "") return {};
        const command: ShapeCommand = story
            ? { editShapeText: { id: shape, command: replacing(story, lines) } }
            : { addShapeText: { id: shape, command: replacing(undefined, lines) } };
        session.execute({ presentation: { editShape: { container: { slide }, command } } });
        return {};
    },
});

/** Replacing all of `story`'s text, or a new story's none, with `lines`, each a paragraph. */
function replacing(story: TextStory | undefined, lines: readonly string[]): TextCommand {
    const end = story ? storyEnd(story) : 0;
    const fragment: TextFragment =
        lines.length === 1 && lines[0] === "" ? { blocks: [] } : { blocks: paragraphs(story, lines) };
    return { replaceText: { range: { start: { offset: 0 }, end: { offset: end } }, fragment } };
}

/**
 * `lines` as paragraphs, each in the format of `story`'s paragraph in its
 * place, the last in its last's: as the engine keeps the paragraph at each end
 * of what's replaced, whose format the first and the last take, and a
 * paragraph past those there were takes the last's.
 */
function paragraphs(story: TextStory | undefined, lines: readonly string[]): TextBlock[] {
    const old = story ? paragraphsIn(story.blocks) : [];
    return lines.map((line, index) => {
        const was = index === lines.length - 1 ? old.at(-1) : (old[index] ?? old.at(-1));
        const mark = was?.end !== undefined && was.end !== "none" ? was.end.mark.properties : undefined;
        const first = was?.spans.find((span) => "regular" in span);
        const characters: TextCharacterProperties =
            (first && "regular" in first ? first.regular.properties : mark) ?? EMPTY;
        const paragraph: TextParagraph = {
            properties: was?.properties ?? { props: [] },
            end: { mark: { properties: mark ?? characters } },
            spans: line ? [{ regular: { properties: characters, text: line } }] : [],
        };
        return { paragraph };
    });
}

const EMPTY: TextCharacterProperties = { props: [] };

/** The paragraphs in `blocks`, in order, those in a content control or custom XML too. */
function paragraphsIn(blocks: readonly TextBlock[]): TextParagraph[] {
    return blocks.flatMap((block) => {
        if ("paragraph" in block) return [block.paragraph];
        if ("control" in block) return paragraphsIn(block.control.blocks ?? []);
        if ("customXml" in block) return paragraphsIn(block.customXml.blocks ?? []);
        return [];
    });
}

/** The shape `id` among `nodes` and the groups' in them. */
function find(nodes: readonly ShapeNode[], id: string): ShapeNode | undefined {
    for (const node of nodes) {
        if (idOf(node) === id) return node;
        if ("group" in node) {
            const found = find(node.group.children, id);
            if (found) return found;
        }
    }
    return undefined;
}

function idOf(node: ShapeNode): string {
    if ("shape" in node) return node.shape.id;
    if ("group" in node) return node.group.id;
    if ("picture" in node) return node.picture.id;
    if ("connector" in node) return node.connector.id;
    return node.graphicFrame.id;
}

/** Why `node`, which has no text body, has no text, after its name. */
function textless(node: Exclude<ShapeNode, { shape: unknown }>): string {
    if ("group" in node) return "is a group, which has no text: each shape in it has its own.";
    if ("picture" in node) return "is a picture, which has no text.";
    if ("connector" in node) return "is a connector, which has no text.";
    if ("table" in node.graphicFrame.graphic) return "is a table, whose text is in its cells.";
    return "is a chart, a diagram or another graphic, which has no text of its own.";
}
