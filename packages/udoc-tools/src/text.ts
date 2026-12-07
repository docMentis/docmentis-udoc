import type {
    TextBlock,
    TextCharacterProperties,
    TextCommand,
    TextFragment,
    TextParagraph,
    TextSelection,
    TextSpan,
    TextStory,
} from "@docmentis/udoc-wasm";

/**
 * `story`'s text as the engine counts it, one entry for each of its offsets:
 * what a reader sees there. A character is itself; a paragraph's end and a
 * line break are a line's end; a field is its last result; and everything
 * else the engine counts one, a bookmark or a drawing, say, shows nothing.
 * A selection's offsets index it.
 */
export function storyUnits(story: TextStory): string[] {
    return walk(story).units;
}

/** `story`'s text, as a reader reads it, and as the engine copies it: short of its last paragraph's end. */
export function storyText(story: TextStory): string {
    const units = storyUnits(story);
    return (endsWithMark(story.blocks) ? units.slice(0, -1) : units).join("");
}

/**
 * Where `story`'s text ends, as the engine counts it: short of its last
 * paragraph's end, which stays when all of its text is replaced, as it does
 * when all of it is selected and typed over.
 */
export function storyEnd(story: TextStory): number {
    const units = storyUnits(story);
    return endsWithMark(story.blocks) ? units.length - 1 : units.length;
}

/** `text` on one line: its words, between single spaces. */
export function oneLine(text: string): string {
    return text.split(/\s+/u).filter(Boolean).join(" ");
}

/**
 * The text `selection` selects in `story`, as the engine copies it: what's
 * between a range's ends, short of the story's last paragraph's end, and
 * nothing for a caret, or for a selection in a table or a drawing in the
 * text.
 */
export function selectedText(story: TextStory, selection: TextSelection): string {
    if (!("range" in selection)) return "";
    const { anchor, focus } = selection.range;
    const from = Math.min(anchor.offset, focus.offset);
    const to = Math.min(Math.max(anchor.offset, focus.offset), storyEnd(story));
    return storyUnits(story).slice(from, to).join("");
}

/**
 * The text comment `comment` is on in `story`, as a reader reads it: what its
 * marks bracket. Undefined for a comment without marks in it.
 */
export function commentedText(story: TextStory, comment: string): string | undefined {
    const { units, starts, ends } = walk(story);
    const [start, end] = [starts.get(comment), ends.get(comment)];
    return start !== undefined && end !== undefined ? units.slice(start + 1, end).join("") : undefined;
}

/**
 * Each place `text` occurs in `story`, as a reader reads it, a paragraph's end
 * a line's: the offsets it runs between, in order, none overlapping. Matched
 * as written.
 */
export function occurrences(story: TextStory, text: string): { start: number; end: number }[] {
    if (text === "") return [];
    const units = storyUnits(story);
    // The offset each character of the text read is at.
    const owner: number[] = [];
    units.forEach((unit, offset) => {
        for (let i = 0; i < unit.length; i++) owner.push(offset);
    });
    const read = units.join("");
    const found = [];
    for (let at = read.indexOf(text); at >= 0; at = read.indexOf(text, at + text.length)) {
        found.push({ start: owner[at]!, end: owner[at + text.length - 1]! + 1 });
    }
    return found;
}

/**
 * Replacing all of `story`'s text, or a new story's none, with `text`, a
 * paragraph per line: each in the format of `story`'s paragraph in its place,
 * the last in its last's, as the engine keeps the paragraph at each end of
 * what's replaced, whose format the first and the last take, and a paragraph
 * past those there were takes the last's. Empty `text` clears it.
 */
export function rewriting(story: TextStory | undefined, text: string): TextCommand {
    const lines = text.replace(/\r\n?/gu, "\n").split("\n");
    const end = story ? storyEnd(story) : 0;
    const fragment: TextFragment = text === "" ? { blocks: [] } : { blocks: paragraphs(story, lines) };
    return { replaceText: { range: { start: { offset: 0 }, end: { offset: end } }, fragment } };
}

/** `lines` as paragraphs, each in the format of `story`'s paragraph in its place, the last in its last's. */
function paragraphs(story: TextStory | undefined, lines: readonly string[]): TextBlock[] {
    const old = story ? paragraphsIn(story.blocks) : [];
    return lines.map((line, index) => {
        const was = index === lines.length - 1 ? old.at(-1) : (old[index] ?? old.at(-1));
        const mark = was?.end !== undefined && was.end !== "none" ? was.end.mark.properties : undefined;
        const first = was?.spans.find((span) => "regular" in span);
        const characters: TextCharacterProperties =
            (first && "regular" in first ? first.regular.properties : mark) ?? UNFORMATTED;
        const paragraph: TextParagraph = {
            properties: was?.properties ?? { props: [] },
            end: { mark: { properties: mark ?? characters } },
            spans: line ? [{ regular: { properties: characters, text: line } }] : [],
        };
        return { paragraph };
    });
}

const UNFORMATTED: TextCharacterProperties = { props: [] };

/** The paragraphs in `blocks`, in order, those in a content control or custom XML too. */
function paragraphsIn(blocks: readonly TextBlock[]): TextParagraph[] {
    return blocks.flatMap((block) => {
        if ("paragraph" in block) return [block.paragraph];
        if ("control" in block) return paragraphsIn(block.control.blocks ?? []);
        if ("customXml" in block) return paragraphsIn(block.customXml.blocks ?? []);
        return [];
    });
}

/** What a walk through a story gathers: its units, and the unit each comment's marks are, by its id. */
interface Walk {
    readonly units: string[];
    readonly starts: Map<string, number>;
    readonly ends: Map<string, number>;
}

function walk(story: TextStory): Walk {
    const walked: Walk = { units: [], starts: new Map(), ends: new Map() };
    countBlocks(story.blocks, walked);
    return walked;
}

/** Whether the last of `blocks` is a paragraph that ends with its mark. */
function endsWithMark(blocks: readonly TextBlock[]): boolean {
    const last = blocks.at(-1);
    if (last === undefined) return false;
    if ("paragraph" in last) return last.paragraph.end !== "none";
    if ("control" in last) return endsWithMark(last.control.blocks ?? []);
    if ("customXml" in last) return endsWithMark(last.customXml.blocks ?? []);
    return false;
}

function countBlocks(blocks: readonly TextBlock[], walked: Walk): void {
    const { units } = walked;
    for (const block of blocks) {
        if ("paragraph" in block) {
            const { spans, end } = block.paragraph;
            countSpans(spans, walked);
            // A paragraph ends with its mark unless it says it has none.
            if (end !== "none") units.push("\n");
        } else if ("table" in block) units.push("");
        else if ("control" in block) countBlocks(block.control.blocks ?? [], walked);
        else if ("customXml" in block) countBlocks(block.customXml.blocks ?? [], walked);
        else {
            const binding = block.binding;
            if ("choice" in binding) {
                const { options = [], otherwise } = binding.choice;
                for (const option of options) countBlocks(option.blocks ?? [], walked);
                countBlocks(otherwise?.blocks ?? [], walked);
            } else {
                countBlocks(("repeat" in binding ? binding.repeat : binding.condition).blocks ?? [], walked);
            }
        }
    }
}

function countSpans(spans: readonly TextSpan[], walked: Walk): void {
    const { units } = walked;
    for (const span of spans) {
        if ("regular" in span) units.push(...span.regular.text);
        else if ("break" in span) units.push("\n");
        else if ("tab" in span) units.push("\t");
        else if ("simpleField" in span) units.push(span.simpleField.result ?? "");
        else if ("commentRangeStart" in span) {
            walked.starts.set(span.commentRangeStart.comment, units.length);
            units.push("");
        } else if ("commentRangeEnd" in span) {
            walked.ends.set(span.commentRangeEnd.comment, units.length);
            units.push("");
        } else if ("control" in span) countSpans(span.control.spans ?? [], walked);
        else if ("customXml" in span) countSpans(span.customXml.spans ?? [], walked);
        else if ("smartTag" in span) countSpans(span.smartTag.spans ?? [], walked);
        else if ("revision" in span) countSpans(span.revision.spans ?? [], walked);
        else if ("binding" in span) {
            const binding = span.binding;
            if ("choice" in binding) {
                const { options = [], otherwise } = binding.choice;
                for (const option of options) countSpans(option.spans ?? [], walked);
                countSpans(otherwise?.spans ?? [], walked);
            } else {
                const inner =
                    "variable" in binding ? binding.variable : "repeat" in binding ? binding.repeat : binding.condition;
                countSpans(inner.spans ?? [], walked);
            }
        } else units.push("");
    }
}
