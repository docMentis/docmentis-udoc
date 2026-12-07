import type { TextBlock, TextSelection, TextSpan, TextStory } from "@docmentis/udoc-wasm";

/**
 * `story`'s text as the engine counts it, one entry for each of its offsets:
 * what a reader sees there. A character is itself; a paragraph's end and a
 * line break are a line's end; a field is its last result; and everything
 * else the engine counts one, a bookmark or a drawing, say, shows nothing.
 * A selection's offsets index it.
 */
export function storyUnits(story: TextStory): string[] {
    const units: string[] = [];
    countBlocks(story.blocks, units);
    return units;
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

/** Whether the last of `blocks` is a paragraph that ends with its mark. */
function endsWithMark(blocks: readonly TextBlock[]): boolean {
    const last = blocks.at(-1);
    if (last === undefined) return false;
    if ("paragraph" in last) return last.paragraph.end !== "none";
    if ("control" in last) return endsWithMark(last.control.blocks ?? []);
    if ("customXml" in last) return endsWithMark(last.customXml.blocks ?? []);
    return false;
}

function countBlocks(blocks: readonly TextBlock[], units: string[]): void {
    for (const block of blocks) {
        if ("paragraph" in block) {
            const { spans, end } = block.paragraph;
            countSpans(spans, units);
            // A paragraph ends with its mark unless it says it has none.
            if (end !== "none") units.push("\n");
        } else if ("table" in block) units.push("");
        else if ("control" in block) countBlocks(block.control.blocks ?? [], units);
        else if ("customXml" in block) countBlocks(block.customXml.blocks ?? [], units);
        else {
            const binding = block.binding;
            if ("choice" in binding) {
                const { options = [], otherwise } = binding.choice;
                for (const option of options) countBlocks(option.blocks ?? [], units);
                countBlocks(otherwise?.blocks ?? [], units);
            } else {
                countBlocks(("repeat" in binding ? binding.repeat : binding.condition).blocks ?? [], units);
            }
        }
    }
}

function countSpans(spans: readonly TextSpan[], units: string[]): void {
    for (const span of spans) {
        if ("regular" in span) units.push(...span.regular.text);
        else if ("break" in span) units.push("\n");
        else if ("tab" in span) units.push("\t");
        else if ("simpleField" in span) units.push(span.simpleField.result ?? "");
        else if ("control" in span) countSpans(span.control.spans ?? [], units);
        else if ("customXml" in span) countSpans(span.customXml.spans ?? [], units);
        else if ("smartTag" in span) countSpans(span.smartTag.spans ?? [], units);
        else if ("revision" in span) countSpans(span.revision.spans ?? [], units);
        else if ("binding" in span) {
            const binding = span.binding;
            if ("choice" in binding) {
                const { options = [], otherwise } = binding.choice;
                for (const option of options) countSpans(option.spans ?? [], units);
                countSpans(otherwise?.spans ?? [], units);
            } else {
                const inner =
                    "variable" in binding ? binding.variable : "repeat" in binding ? binding.repeat : binding.condition;
                countSpans(inner.spans ?? [], units);
            }
        } else units.push("");
    }
}
