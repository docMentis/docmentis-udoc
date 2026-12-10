import type {
    TextBlock,
    TextBody,
    TextCharacterProperties,
    TextCommand,
    TextDrawing,
    TextFragment,
    TextParagraph,
    TextRegular,
    TextRevision,
    TextSelection,
    TextSpan,
    TextStory,
    TextStoryPointer,
} from "@docmentis/udoc-wasm";

/**
 * The story `body` holds: `undefined` for a box continuing a chain of linked
 * text boxes, which holds none, its text the chain's first box's story, and
 * for no body.
 */
export function bodyStory(body: TextBody | null | undefined): TextStory | undefined {
    if (!body) return undefined;
    const { content } = body;
    if ("story" in content) return content.story;
    if ("chainStart" in content) return content.chainStart;
    return undefined;
}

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

/**
 * `story`'s text as a document's reader reads it, one entry for each of its
 * offsets, as {@link storyUnits} counts them: with its tracked changes made,
 * what a change deletes or moves away reading as nothing, and a page break a
 * form feed, `\f`, not a line's end. A tool's quote is matched against it.
 */
export function readUnits(story: TextStory): string[] {
    return walk(story, true).units;
}

/**
 * `story`'s text as {@link readUnits} reads it, short of its last paragraph's
 * end, as {@link storyText} is.
 */
export function readText(story: TextStory): string {
    const units = readUnits(story);
    return (endsWithMark(story.blocks) ? units.slice(0, -1) : units).join("");
}

/** `paragraph`'s text, short of its end, as {@link readText} reads a story's. */
export function paragraphText(paragraph: TextParagraph): string {
    const walked = walking(true);
    countSpans(paragraph.spans, walked);
    return walked.units.join("");
}

/** The drawings in `spans`, in order, a picture or a shape in the text, short of those a tracked change deletes. */
export function drawingsIn(spans: readonly TextSpan[]): TextDrawing[] {
    const drawings = [];
    for (const [span, gone] of leavesOf(spans)) if ("drawing" in span && !gone) drawings.push(span.drawing);
    return drawings;
}

/** A paragraph or a table of a story's flow. */
export type FlowBlock = Extract<TextBlock, { paragraph: unknown }> | Extract<TextBlock, { table: unknown }>;

/**
 * The paragraphs and tables of `blocks`, in reading order: those in a content
 * control, custom XML or a data binding too, in place of what holds them.
 */
export function* flowOf(blocks: readonly TextBlock[]): Generator<FlowBlock> {
    for (const [block] of marked(blocks, undefined)) yield block;
}

/**
 * A block of a story's flow, where it is: a paragraph from its first offset
 * to its end, short of its mark, or a table, the one offset it takes; and the
 * innermost markup it's in, a content control, say, which a pointer at its
 * edge names to be inside it.
 */
export interface PlacedBlock {
    readonly block: FlowBlock;
    readonly start: TextStoryPointer;
    readonly end: TextStoryPointer;
}

/**
 * The runs of text in `story`'s flow, in reading order, each with the
 * stretch of offsets it takes: what a run's own properties are read from.
 */
export function regularsOf(story: TextStory): Regular[] {
    return walk(story).regulars;
}

/** A run of text in a story, where it is, and the run itself, which holds the character properties set on it. */
export interface Regular {
    readonly start: number;
    readonly end: number;
    readonly run: TextRegular;
}

/** The drawings in `story`'s flow, in reading order, each with the offset it takes: a picture or a shape in the text. */
export function drawingsOf(story: TextStory): { drawing: TextDrawing; offset: number }[] {
    return walk(story).drawings;
}

/** The blocks of `story`'s flow, in reading order, each where it is. */
export function blocksOf(story: TextStory): PlacedBlock[] {
    return walk(story).blocks;
}

/** The block of `story`'s flow `offset` is in, or at the end of: its last for an offset past them all. */
export function blockAt(story: TextStory, offset: number): PlacedBlock | undefined {
    const blocks = blocksOf(story);
    return blocks[indexAt(blocks, offset)];
}

/**
 * The index of the block of `blocks`, a flow's, `offset` is in: a paragraph
 * through its end, a table short of the block after it; their last for an
 * offset past them all, and -1 for none.
 */
export function indexAt(blocks: readonly PlacedBlock[], offset: number): number {
    const index = blocks.findIndex(({ block, end }) => ("table" in block ? offset < end.offset : offset <= end.offset));
    return index < 0 ? blocks.length - 1 : index;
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
    const range = commentedRange(story, comment);
    return range && readUnits(story).slice(range.start, range.end).join("");
}

/** The offsets comment `comment`'s marks in `story` bracket, between them. Undefined for a comment without marks in it. */
export function commentedRange(story: TextStory, comment: string): { start: number; end: number } | undefined {
    return commentedRanges(story).get(comment);
}

/** The offsets each comment's marks in `story` bracket, between them, by the comment's id. */
export function commentedRanges(story: TextStory): Map<string, { start: number; end: number }> {
    const { starts, ends } = walk(story);
    const ranges = new Map<string, { start: number; end: number }>();
    for (const [comment, start] of starts) {
        const end = ends.get(comment);
        if (end !== undefined) ranges.set(comment, { start: start + 1, end });
    }
    return ranges;
}

/**
 * Each place `text` occurs in `story`, as {@link readUnits} reads it, a
 * paragraph's end a line's, between offsets `within` where it's given: the
 * offsets it runs between, in order, none overlapping. Matched as written.
 */
export function occurrences(
    story: TextStory,
    text: string,
    within?: { start: number; end: number },
): { start: number; end: number }[] {
    if (text === "") return [];
    const all = readUnits(story);
    const from = within?.start ?? 0;
    const units = within ? all.slice(from, within.end) : all;
    // The offset each character of the text read is at.
    const owner: number[] = [];
    units.forEach((unit, offset) => {
        for (let i = 0; i < unit.length; i++) owner.push(offset);
    });
    const read = units.join("");
    const found = [];
    for (let at = read.indexOf(text); at >= 0; at = read.indexOf(text, at + text.length)) {
        found.push({ start: from + owner[at]!, end: from + owner[at + text.length - 1]! + 1 });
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

/**
 * The format at `offset` of `story`: its paragraph's, and its character's,
 * else the one's before it in the paragraph, else its paragraph mark's.
 */
export function formatAt(
    story: TextStory,
    offset: number,
): { paragraph: TextParagraph | undefined; characters: TextCharacterProperties } {
    const placed = blockAt(story, offset);
    if (!placed || !("paragraph" in placed.block)) return { paragraph: undefined, characters: UNFORMATTED };
    const { paragraph } = placed.block;
    let at = placed.start.offset;
    let before: TextCharacterProperties | undefined;
    for (const [span] of leavesOf(paragraph.spans)) {
        const length = "regular" in span ? Array.from(span.regular.text).length : 1;
        if ("regular" in span) {
            if (offset >= at && offset < at + length) return { paragraph, characters: span.regular.properties };
            if (at < offset) before = span.regular.properties;
            else if (before === undefined) return { paragraph, characters: span.regular.properties };
        }
        at += length;
    }
    const mark = paragraph.end !== undefined && paragraph.end !== "none" ? paragraph.end.mark.properties : undefined;
    return { paragraph, characters: before ?? mark ?? UNFORMATTED };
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
export function paragraphsIn(blocks: readonly TextBlock[]): TextParagraph[] {
    return blocks.flatMap((block) => {
        if ("paragraph" in block) return [block.paragraph];
        if ("control" in block) return paragraphsIn(block.control.blocks ?? []);
        if ("customXml" in block) return paragraphsIn(block.customXml.blocks ?? []);
        return [];
    });
}

/**
 * What a walk through a story gathers: its units, as the engine counts them
 * or, `reading`, as a reader reads them; the unit each comment's marks are, by
 * its id; and the blocks of its flow, each where it is.
 */
interface Walk {
    readonly units: string[];
    readonly starts: Map<string, number>;
    readonly ends: Map<string, number>;
    readonly blocks: PlacedBlock[];
    readonly drawings: { drawing: TextDrawing; offset: number }[];
    readonly regulars: Regular[];
    readonly reading: boolean;
}

function walking(reading: boolean): Walk {
    return { units: [], starts: new Map(), ends: new Map(), blocks: [], drawings: [], regulars: [], reading };
}

function walk(story: TextStory, reading = false): Walk {
    const walked = walking(reading);
    for (const [block, markup] of marked(story.blocks, undefined)) {
        const at = (offset: number): TextStoryPointer => (markup !== undefined ? { offset, markup } : { offset });
        const start = walked.units.length;
        if ("table" in block) {
            walked.units.push("");
            walked.blocks.push({ block, start: at(start), end: at(start + 1) });
            continue;
        }
        const { spans, end } = block.paragraph;
        countSpans(spans, walked);
        walked.blocks.push({ block, start: at(start), end: at(walked.units.length) });
        // A paragraph ends with its mark unless it says it has none.
        if (end !== "none") walked.units.push("\n");
    }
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

/**
 * The paragraphs and tables of `blocks`, in reading order, each with the
 * innermost markup it's in, `markup` where it's in none of `blocks`' own: a
 * content control, custom XML, or a data binding's place.
 */
function* marked(blocks: readonly TextBlock[], markup: string | undefined): Generator<[FlowBlock, string | undefined]> {
    for (const block of blocks) {
        if ("paragraph" in block || "table" in block) yield [block, markup];
        else if ("control" in block) yield* marked(block.control.blocks ?? [], block.control.control.id);
        else if ("customXml" in block) yield* marked(block.customXml.blocks ?? [], block.customXml.customXml.id);
        else {
            const binding = block.binding;
            if ("choice" in binding) {
                const { options = [], otherwise } = binding.choice;
                for (const option of options) yield* marked(option.blocks ?? [], option.binding.id);
                if (otherwise) yield* marked(otherwise.blocks ?? [], otherwise.binding.id);
            } else {
                const place = "repeat" in binding ? binding.repeat : binding.condition;
                yield* marked(place.blocks ?? [], place.binding.id);
            }
        }
    }
}

function countSpans(spans: readonly TextSpan[], walked: Walk): void {
    const { units, reading } = walked;
    for (const [span, gone] of leavesOf(spans)) {
        // What a tracked change takes away reads as nothing, its count kept.
        const blank = reading && gone;
        if ("regular" in span) {
            const start = units.length;
            for (const character of span.regular.text) units.push(blank ? "" : character);
            walked.regulars.push({ start, end: units.length, run: span.regular });
        } else if ("break" in span) units.push(blank ? "" : reading && span.break.kind === "page" ? "\f" : "\n");
        else if ("tab" in span) units.push(blank ? "" : "\t");
        else if ("simpleField" in span) units.push(blank ? "" : (span.simpleField.result ?? ""));
        else if ("commentRangeStart" in span) {
            walked.starts.set(span.commentRangeStart.comment, units.length);
            units.push("");
        } else if ("commentRangeEnd" in span) {
            walked.ends.set(span.commentRangeEnd.comment, units.length);
            units.push("");
        } else {
            if ("drawing" in span) walked.drawings.push({ drawing: span.drawing, offset: units.length });
            units.push("");
        }
    }
}

/**
 * The spans of `spans` that hold no others, in order, each with whether a
 * tracked change takes it away, deleting it or moving it from where it is:
 * those in a content control, custom XML, a smart tag, a tracked change or a
 * data binding too, in place of what holds them.
 */
function* leavesOf(spans: readonly TextSpan[]): Generator<[TextSpan, boolean]> {
    for (const [span, revisions] of revisedLeavesOf(spans)) yield [span, revisions.some(removes)];
}

/**
 * The spans of `spans` that hold no others, in order, as `leavesOf` gives
 * them, each with the tracked changes it's in, outermost first.
 */
export function* revisedLeavesOf(
    spans: readonly TextSpan[],
    revisions: readonly TextRevision[] = [],
): Generator<[TextSpan, readonly TextRevision[]]> {
    for (const span of spans) {
        if ("control" in span) yield* revisedLeavesOf(span.control.spans ?? [], revisions);
        else if ("customXml" in span) yield* revisedLeavesOf(span.customXml.spans ?? [], revisions);
        else if ("smartTag" in span) yield* revisedLeavesOf(span.smartTag.spans ?? [], revisions);
        else if ("revision" in span) {
            yield* revisedLeavesOf(span.revision.spans ?? [], [...revisions, span.revision.revision]);
        } else if ("binding" in span) {
            const binding = span.binding;
            if ("choice" in binding) {
                const { options = [], otherwise } = binding.choice;
                for (const option of options) yield* revisedLeavesOf(option.spans ?? [], revisions);
                yield* revisedLeavesOf(otherwise?.spans ?? [], revisions);
            } else {
                const inner =
                    "variable" in binding ? binding.variable : "repeat" in binding ? binding.repeat : binding.condition;
                yield* revisedLeavesOf(inner.spans ?? [], revisions);
            }
        } else yield [span, revisions];
    }
}

/** Whether `revision` takes its text away from where it is: a deletion, or a move's source. */
function removes(revision: TextRevision): boolean {
    return "deletion" in revision || "moveFrom" in revision;
}
