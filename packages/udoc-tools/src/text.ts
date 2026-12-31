import type {
    ContentControl,
    MathContent,
    Revision,
    TableRowRevision,
    TextBinding,
    TextBlock,
    TextBody,
    TextCharacterProperties,
    TextCommand,
    TextDrawing,
    TextFragment,
    TextParagraph,
    TextParagraphProperties,
    TextRegular,
    TextRevision,
    TextSelection,
    TextSpan,
    TextStory,
    TextStoryPointer,
} from "@docmentis/udoc-wasm";

import { type Change, type Token, changesBetween, tokensOf } from "./diff.ts";
import { equationOf, equationUnit, isEquation, standsWhole, textOfUnit, textUnits } from "./equation.ts";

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
 * line break are a line's end; a field is its last result; an equation is its
 * LaTeX, `\(…\)`; and everything else the engine counts one, a bookmark or a
 * drawing, say, shows nothing. A selection's offsets index it.
 */
export function storyUnits(story: TextStory): string[] {
    return walk(story).units;
}

/**
 * `story`'s own text as the engine's own reads give it, a character for each
 * of its offsets: a run's text as it is, what a tracked change deletes too; a
 * paragraph's end `\n`, a line break `\u000B`, a tab `\t`, and anything else
 * `\uFFFC`. What the engine reads tags in, so a tag's offsets in it are the
 * story's.
 */
export function engineText(story: TextStory): string {
    const walked = walk(story);
    const characters = walked.units.map((unit): string => (unit === "\t" ? "\t" : unit === "\n" ? "\u000B" : "\uFFFC"));
    for (const { start, run } of walked.regulars) {
        Array.from(run.text).forEach((character, i) => (characters[start + i] = character));
    }
    for (const { block, end } of walked.blocks) {
        if ("paragraph" in block && block.paragraph.end !== "none") characters[end.offset] = "\n";
    }
    return characters.join("");
}

/** `story`'s text, as a reader reads it: short of its last paragraph's end, as the engine copies it. */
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
 * what a change deletes or moves away reading as nothing, a page break a form
 * feed, `\f`, not a line's end, and a `\(` or a `\)` that opens or closes no
 * equation `\\(` or `\\)`. A tool's quote is matched against it.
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
    for (const [block] of marked(blocks, undefined, [])) yield block;
}

/**
 * A block of a story's flow, where it is: a paragraph from its first offset
 * to its end, short of its mark, or a table, the one offset it takes; and the
 * innermost markup it's in, a content control, say, which a pointer at its
 * edge names to be inside it. Beside it, the block binding places it's in,
 * outermost first: a choice's option after its choice.
 */
export interface PlacedBlock {
    readonly block: FlowBlock;
    readonly start: TextStoryPointer;
    readonly end: TextStoryPointer;
    readonly bindings: readonly TextBinding[];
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

/** The equation at `offset` of `story`. Undefined where there's something else. */
function equationAt(story: TextStory, offset: number): MathContent | undefined {
    return walk(story).equations.find((equation) => equation.offset === offset)?.content;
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
 * The text `selection` selects in `story`, as the engine copies it but for an
 * equation, which copies between dollar signs, not `\(…\)`: what's between a
 * range's ends, short of the story's last paragraph's end, and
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

/** The comments whose marks `story` holds: those whose range starts in it, and those whose range ends in it. */
export function commentMarksIn(story: TextStory): { starts: ReadonlySet<string>; ends: ReadonlySet<string> } {
    const { starts, ends } = walk(story);
    return { starts: new Set(starts.keys()), ends: new Set(ends.keys()) };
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
 * Where a tracked change's record is in a text, as read_text counts offsets,
 * and which way of settling it takes what it covers away: accepting a
 * deletion or a move's source, rejecting an insertion or a move's
 * destination. A format's record takes nothing away.
 */
export interface RecordPlace {
    readonly start: number;
    readonly end: number;
    readonly gone?: "accept" | "reject";
}

/**
 * Where each tracked change's record in `story`'s own text is, by the
 * record's id, a stretch for each block it's in: one on text, on a run's
 * format or on a paragraph's mark the offsets it covers; one on a
 * paragraph's format or its numbering the paragraph's, its end included;
 * one on a table's own format or its columns the table's; and a tag's, one
 * stretch from its range's start to its end, across blocks. A record in a
 * cell's text or a text box's is that text's, and a row's or a cell's isn't
 * a text's.
 */
export function recordsIn(story: TextStory): Map<string, RecordPlace[]> {
    const places = new Map<string, RecordPlace[]>();
    // The block each record's last stretch is in, which what follows it in the block extends.
    const lastIn = new Map<string, number>();
    let index = 0;
    const cover = (id: string, start: number, end: number, gone?: "accept" | "reject") => {
        const stretches = places.get(id) ?? [];
        const last = stretches.at(-1);
        if (last && lastIn.get(id) === index && last.end >= start) {
            stretches[stretches.length - 1] = {
                ...last,
                start: Math.min(last.start, start),
                end: Math.max(last.end, end),
            };
        } else stretches.push({ start, end, ...(gone ? { gone } : {}) });
        places.set(id, stretches);
        lastIn.set(id, index);
    };
    const revised = (revision: TextRevision, start: number, end: number) => {
        cover(recordOf(revision).id, start, end, removes(revision) ? "accept" : "reject");
    };
    // Where each tag's range open is, by its record: a tag's record is on what its range holds, from its start to
    // its end, across paragraphs too. Its text stays either way.
    const tags = new Map<string, number>();
    for (const [i, { block, start, end }] of blocksOf(story).entries()) {
        index = i;
        if ("table" in block) {
            const { table } = block.table;
            for (const change of [table.properties?.propertiesChange, table.columnsChange]) {
                if (change) cover(change.revision.id, start.offset, end.offset);
            }
            continue;
        }
        const { paragraph } = block;
        const { propertiesChange, numberingRevisions } = paragraph.properties ?? {};
        // A paragraph ends with its mark unless it says it has none.
        const mark = paragraph.end !== undefined && paragraph.end !== "none" ? paragraph.end.mark : undefined;
        const whole = paragraph.end !== "none" ? end.offset + 1 : end.offset;
        for (const change of [propertiesChange, numberingRevisions?.numberingChange]) {
            if (change) cover(change.revision.id, start.offset, whole);
        }
        if (numberingRevisions?.insertion) cover(numberingRevisions.insertion.id, start.offset, whole);
        let at = start.offset;
        for (const [span, revisions] of revisedLeavesOf(paragraph.spans)) {
            // As the walk counts: a run's characters, and one for anything else.
            const length = "regular" in span ? Array.from(span.regular.text).length : 1;
            if ("customXmlRevisionRangeStart" in span)
                tags.set(recordOf(span.customXmlRevisionRangeStart.revision).id, at);
            else if ("customXmlRevisionRangeEnd" in span) {
                const { id } = span.customXmlRevisionRangeEnd;
                const opened = tags.get(id);
                if (opened !== undefined) cover(id, opened, at + length);
                tags.delete(id);
            }
            for (const revision of revisions) revised(revision, at, at + length);
            const change = "regular" in span ? span.regular.properties?.propertiesChange : undefined;
            if (change) cover(change.revision.id, at, at + length);
            at += length;
        }
        for (const revision of mark?.revisions ?? []) revised(revision, at, at + 1);
        if (mark?.properties?.propertiesChange) cover(mark.properties.propertiesChange.revision.id, at, at + 1);
    }
    return places;
}

/** The record a tracked change of text is: its id, its author and its date. */
export function recordOf(revision: TextRevision | TableRowRevision): Revision {
    if ("insertion" in revision) return revision.insertion;
    if ("deletion" in revision) return revision.deletion;
    return "moveFrom" in revision ? revision.moveFrom : revision.moveTo;
}

/**
 * Each place `text` occurs in `story`, as {@link readUnits} reads it, a
 * paragraph's end a line's, between offsets `within` where it's given: the
 * offsets it runs between, in order, none overlapping. Matched as written, an
 * equation whole: what `text` says only a part of isn't a place it occurs.
 */
export function occurrences(
    story: TextStory,
    text: string,
    within?: { start: number; end: number },
): { start: number; end: number }[] {
    return placesOf(story, text, within).filter(({ equation }) => equation === undefined);
}

/**
 * The first equation of `story`, between offsets `within`, that `text` occurs
 * in a part of, as a read gives it. Undefined for none.
 */
export function equationSaying(
    story: TextStory,
    text: string,
    within: { start: number; end: number },
): string | undefined {
    return placesOf(story, text, within).find(({ equation }) => equation !== undefined)?.equation;
}

/** Each place {@link occurrences} looks at, with the equation there `text` says only a part of. */
function placesOf(
    story: TextStory,
    text: string,
    within?: { start: number; end: number },
): { start: number; end: number; equation?: string }[] {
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
    // The equation the character at `index` is in, where it isn't its first.
    const inside = (index: number): string | undefined => {
        const unit = owner[index];
        return unit !== undefined && owner[index - 1] === unit && isEquation(units[unit]!) ? units[unit] : undefined;
    };
    const found = [];
    for (let at = read.indexOf(text); at >= 0; at = read.indexOf(text, at + text.length)) {
        const to = at + text.length;
        const equation = inside(at) ?? inside(to);
        const place = { start: from + owner[at]!, end: from + owner[to - 1]! + 1 };
        found.push(equation === undefined ? place : { ...place, equation });
    }
    return found;
}

/**
 * Writing `units`, a paragraph per line, as the text of a story that has
 * none, such as a new cell's or a drawn rectangle's: unformatted, so what
 * holds it gives its format. No units write none.
 */
export function writing(units: readonly string[]): TextCommand {
    const blocks: TextBlock[] =
        units.length === 0
            ? []
            : linesIn(units).map((line) => ({
                  paragraph: {
                      properties: { props: [] },
                      end: { mark: { properties: UNFORMATTED } },
                      spans: spansOf(line),
                  },
              }));
    return { replaceText: { range: { start: { offset: 0 }, end: { offset: 0 } }, fragment: { blocks } } };
}

/** `units`, a text's, line by line, short of their ends. */
export function linesIn(units: readonly string[]): string[][] {
    const lines: string[][] = [[]];
    for (const unit of units) {
        if (unit === "\n") lines.push([]);
        else lines.at(-1)!.push(unit);
    }
    return lines;
}

/**
 * The spans of `units`, a line of what a tool writes: its text in the
 * character format `characters`, and its equations set as text in it, one that
 * is all it holds as `replaced`, where it's written in that one's place.
 */
export function spansOf(
    units: readonly string[],
    characters: TextCharacterProperties = UNFORMATTED,
    replaced?: MathContent,
): TextSpan[] {
    const place = replaced && units.length === 1 ? { equation: replaced } : { text: characters };
    const spans: TextSpan[] = [];
    let text = "";
    const written = () => {
        if (text) spans.push({ regular: { properties: characters, text } });
        text = "";
    };
    for (const unit of units) {
        if (isEquation(unit)) {
            written();
            spans.push({ math: { content: equationOf(unit, place) } });
        } else text += textOfUnit(unit);
    }
    written();
    return spans;
}

/** A stretch of a story a rewrite replaces, by offsets, the units it writes there, and the command writing them. */
export interface Rewrite {
    readonly range: { readonly start: number; readonly end: number };
    readonly units: readonly string[];
    readonly command: Extract<TextCommand, { replaceText: unknown }>;
}

/**
 * The edits writing `written`, the units of a text, a paragraph per line, in
 * place of what the stretch `range` of `story` reads, the last first, so each
 * before it stays where it was: a `replaceText` for each stretch of tokens
 * `written` doesn't keep, as {@link changesBetween} finds them, each in the
 * format where it lands, as typing there takes it. What `written` keeps stays
 * as it is, its runs and all they hold, a comment's range or a bookmark; a
 * table or a drawing goes where `written` writes around it, as typing over it
 * does; and a field's result and an equation change whole. None where
 * `written` reads as the range does.
 */
export function rewrites(
    story: TextStory,
    range: { start: number; end: number },
    written: readonly string[],
): Rewrite[] {
    const units = comparedUnits(story).slice(range.start, range.end);
    // The offset of the unit each character read is in.
    const owner = ownersIn(units).map((index) => range.start + index);
    const nextOwner = ownersIn(written);
    const old = unitTokens(units);
    const next = unitTokens(written);
    const changes = changesBetween(
        old.map((token) => token.text),
        next.map((token) => token.text),
    );
    // Whether old token `k` starts inside the unit the one before it ends in: a field's result, read as words.
    const inside = (k: number) => k > 0 && k < old.length && owner[old[k]!.start] === owner[old[k - 1]!.end - 1];
    const whole: Change[] = [];
    for (const change of changes) {
        let { from, to, nextFrom, nextTo } = change;
        // The tokens on each side kept, so each one is the one `next` keeps in its place.
        while (inside(from)) [from, nextFrom] = [from - 1, nextFrom - 1];
        while (inside(to)) [to, nextTo] = [to + 1, nextTo + 1];
        const before = whole.at(-1);
        if (before && from <= before.to) whole[whole.length - 1] = { ...before, to, nextTo };
        else whole.push({ from, to, nextFrom, nextTo });
    }
    return whole
        .map(({ from, to, nextFrom, nextTo }) => {
            const wrote =
                nextFrom < nextTo
                    ? written.slice(nextOwner[next[nextFrom]!.start], nextOwner[next[nextTo - 1]!.end - 1]! + 1)
                    : [];
            const start =
                from < to ? owner[old[from]!.start]! : from > 0 ? owner[old[from - 1]!.end - 1]! + 1 : range.start;
            const end = from < to ? owner[old[to - 1]!.end - 1]! + 1 : start;
            const command = {
                replaceText: {
                    range: { start: { offset: start }, end: { offset: end } },
                    fragment: fragmentIn(story, { start, end }, wrote),
                },
            };
            return { range: { start, end }, units: wrote, command };
        })
        .reverse();
}

/** The index of the unit of `units` each UTF-16 index of them, one after another, is in. */
function ownersIn(units: readonly string[]): number[] {
    return units.flatMap((unit, index) => Array.from({ length: unit.length }, () => index));
}

/** The tokens of `units`, as {@link tokensOf} finds them in the text between those that stand whole. */
function unitTokens(units: readonly string[]): Token[] {
    const tokens: Token[] = [];
    let [at, text] = [0, ""];
    const read = () => {
        for (const token of tokensOf(text)) {
            tokens.push({ text: token.text, start: at + token.start, end: at + token.end });
        }
        [at, text] = [at + text.length, ""];
    };
    for (const unit of units) {
        if (!standsWhole(unit)) {
            text += unit;
            continue;
        }
        read();
        tokens.push({ text: unit, start: at, end: at + unit.length });
        at += unit.length;
    }
    read();
    return tokens;
}

/** A rewrite as it ran: where its text landed, and how far what follows it moved. */
export interface Rewritten {
    readonly rewrite: Rewrite;
    /** Where its text landed, in the story as it was before the rewrites before it ran. */
    readonly inserted: { readonly start: number; readonly end: number };
    /** How far what follows it moved: what it wrote, less what went outright, which Track Changes strikes and keeps. */
    readonly moved: number;
}

/**
 * Where each character of a text is, once `rewritten`, in order, wrote its
 * units in place of the stretch `range` of `story`: the offset of each of its
 * UTF-16 indices, its units one after another, and one more for its end. What
 * the rewrites kept is where it was, moved by those before it.
 */
export function placesAfter(
    story: TextStory,
    range: { start: number; end: number },
    rewritten: readonly Rewritten[],
): number[] {
    const units = comparedUnits(story);
    const places: number[] = [];
    let moved = 0;
    let offset = range.start;
    const kept = (to: number) => {
        for (; offset < to; offset++) for (let i = 0; i < units[offset]!.length; i++) places.push(offset + moved);
    };
    for (const { rewrite, inserted, moved: by } of rewritten) {
        kept(rewrite.range.start);
        let at = inserted.start + moved;
        for (const unit of rewrite.units) {
            for (let i = 0; i < unit.length; i++) places.push(at);
            at++;
        }
        offset = rewrite.range.end;
        moved += by;
    }
    kept(range.end);
    places.push(range.end + moved);
    return places;
}

/**
 * `units`, a paragraph per line, as a fragment written in place of the
 * stretch `range` of `story`, each line in the format of the paragraph in its
 * place, as {@link formatAt} gives it: the first where the stretch starts, a
 * line after in that of the paragraph the stretch has in its place, and the
 * last in its last's, each its character's and its paragraph's. The engine
 * keeps the paragraph at each end of what's replaced, so the first joins the
 * text before and the last the text after. A format's tracked change,
 * someone's record of what it was, isn't the new text's. An equation written
 * in place of one is set as that was, as the editor replaces one.
 */
export function fragmentIn(
    story: TextStory,
    range: { start: number; end: number },
    units: readonly string[],
): TextFragment {
    if (units.length === 0) return { blocks: [] };
    const replaced = range.end === range.start + 1 ? equationAt(story, range.start) : undefined;
    const formats = [
        formatAt(story, range.start),
        ...blocksOf(story)
            .filter(
                ({ block, start }) => "paragraph" in block && start.offset > range.start && start.offset <= range.end,
            )
            .map(({ start }) => formatAt(story, start.offset)),
    ];
    const lines = linesIn(units);
    return {
        blocks: lines.map((line, index) => {
            const { paragraph, characters } =
                index === lines.length - 1 ? formats.at(-1)! : formats[Math.min(index, formats.length - 1)]!;
            const mark =
                paragraph?.end !== undefined && paragraph.end !== "none" ? paragraph.end.mark.properties : characters;
            return {
                paragraph: {
                    properties: unrecorded(paragraph?.properties) ?? { props: [] },
                    end: { mark: { properties: unrecorded(mark) ?? UNFORMATTED } },
                    spans: spansOf(line, unrecorded(characters), lines.length === 1 ? replaced : undefined),
                },
            };
        }),
    };
}

/**
 * The spans `spans` makes of the character format at `offset` of `story`,
 * as a fragment written there: in the paragraph format there, as
 * {@link fragmentIn} writes a line in place of nothing.
 */
export function spansIn(
    story: TextStory,
    offset: number,
    spans: (characters: TextCharacterProperties) => TextSpan[],
): TextFragment {
    const [block] = fragmentIn(story, { start: offset, end: offset }, [" "]).blocks;
    const { paragraph } = block as Extract<TextBlock, { paragraph: unknown }>;
    const [first] = paragraph.spans as [Extract<TextSpan, { regular: unknown }>];
    return { blocks: [{ paragraph: { ...paragraph, spans: spans(first.regular.properties) } }] };
}

/**
 * `properties` without the records Track Changes keeps beside them of what
 * they were before someone's change, which aren't the new text's.
 */
function unrecorded<Properties extends TextCharacterProperties | TextParagraphProperties | undefined>(
    properties: Properties,
): Properties {
    if (!properties) return properties;
    const { propertiesChange: _change, ...rest } = properties;
    if ("numberingRevisions" in rest) delete rest.numberingRevisions;
    return rest as Properties;
}

/**
 * `story`'s text as a rewrite compares it with what's written in its place,
 * one entry for each of its offsets: as {@link readUnits} reads it, but a
 * table or a drawing `\uFFFC`, which no text written keeps, and a line break
 * `\u2028`, which isn't a paragraph's end.
 */
function comparedUnits(story: TextStory): string[] {
    const walked = walk(story, true);
    const units = [...walked.units];
    const marks = new Set(walked.blocks.flatMap(({ block, end }) => ("paragraph" in block ? [end.offset] : [])));
    units.forEach((unit, offset) => {
        if (unit === "\n" && !marks.has(offset)) units[offset] = "\u2028";
    });
    for (const offset of walked.objects) units[offset] = "\uFFFC";
    return units;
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
    readonly equations: { content: MathContent; offset: number }[];
    /** The offsets of what a reader sees as more than text: a table, and a drawing no tracked change takes away. */
    readonly objects: number[];
    readonly regulars: Regular[];
    readonly reading: boolean;
}

function walking(reading: boolean): Walk {
    return {
        units: [],
        starts: new Map(),
        ends: new Map(),
        blocks: [],
        drawings: [],
        equations: [],
        objects: [],
        regulars: [],
        reading,
    };
}

function walk(story: TextStory, reading = false): Walk {
    const walked = walking(reading);
    for (const [block, markup, bindings] of marked(story.blocks, undefined, [])) {
        const at = (offset: number): TextStoryPointer => (markup !== undefined ? { offset, markup } : { offset });
        const start = walked.units.length;
        if ("table" in block) {
            walked.objects.push(start);
            walked.units.push("");
            walked.blocks.push({ block, start: at(start), end: at(start + 1), bindings });
            continue;
        }
        const { spans, end } = block.paragraph;
        countSpans(spans, walked);
        walked.blocks.push({ block, start: at(start), end: at(walked.units.length), bindings });
        // A paragraph ends with its mark unless it says it has none; read, a mark a
        // tracked change takes away is nothing, its paragraph joining the next.
        if (end !== "none") walked.units.push(reading && (end?.mark.revisions ?? []).some(removes) ? "" : "\n");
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
 * content control, custom XML, or a data binding's place; and the block
 * binding places it's in, `bindings` and those of `blocks`, outermost first.
 */
function* marked(
    blocks: readonly TextBlock[],
    markup: string | undefined,
    bindings: readonly TextBinding[],
): Generator<[FlowBlock, string | undefined, readonly TextBinding[]]> {
    for (const block of blocks) {
        if ("paragraph" in block || "table" in block) yield [block, markup, bindings];
        else if ("control" in block) yield* marked(block.control.blocks ?? [], block.control.control.id, bindings);
        else if ("customXml" in block) {
            yield* marked(block.customXml.blocks ?? [], block.customXml.customXml.id, bindings);
        } else {
            const binding = block.binding;
            if ("choice" in binding) {
                const { options = [], otherwise } = binding.choice;
                const choice = [...bindings, { choice: binding.choice.binding }];
                for (const option of options) {
                    yield* marked(option.blocks ?? [], option.binding.id, [...choice, { option: option.binding }]);
                }
                if (otherwise) {
                    const held = [...choice, { otherwise: otherwise.binding }];
                    yield* marked(otherwise.blocks ?? [], otherwise.binding.id, held);
                }
            } else {
                const [place, held]: [{ blocks?: TextBlock[] }, TextBinding] =
                    "repeat" in binding
                        ? [binding.repeat, { repeat: binding.repeat.binding }]
                        : [binding.condition, { condition: binding.condition.binding }];
                yield* marked(place.blocks ?? [], idOf(held), [...bindings, held]);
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
            const { text } = span.regular;
            for (const character of reading ? textUnits(text) : text) units.push(blank ? "" : character);
            walked.regulars.push({ start, end: units.length, run: span.regular });
        } else if ("break" in span) units.push(blank ? "" : reading && span.break.kind === "page" ? "\f" : "\n");
        else if ("tab" in span) units.push(blank ? "" : "\t");
        else if ("simpleField" in span) units.push(blank ? "" : (span.simpleField.result ?? ""));
        else if ("math" in span) {
            if (span.math.content) walked.equations.push({ content: span.math.content, offset: units.length });
            units.push(blank ? "" : equationUnit(span.math));
        } else if ("commentRangeStart" in span) {
            walked.starts.set(span.commentRangeStart.comment, units.length);
            units.push("");
        } else if ("commentRangeEnd" in span) {
            walked.ends.set(span.commentRangeEnd.comment, units.length);
            units.push("");
        } else {
            if ("drawing" in span) {
                walked.drawings.push({ drawing: span.drawing, offset: units.length });
                if (!gone) walked.objects.push(units.length);
            }
            units.push("");
        }
    }
}

/**
 * The spans of `spans` that hold no others, in order, each with whether a
 * tracked change takes it away, deleting it or moving it from where it is:
 * those in a content control, custom XML, a smart tag, a direction, a tracked
 * change or a data binding, and those under a phonetic guide, in place of what
 * holds them. The guide itself is no text of the story.
 */
function* leavesOf(spans: readonly TextSpan[]): Generator<[TextSpan, boolean]> {
    for (const [span, revisions] of revisedLeavesOf(spans)) yield [span, revisions.some(removes)];
}

/**
 * The spans of `spans` that hold no others, in order, as `leavesOf` gives
 * them, each with the tracked changes it's in, outermost first.
 */
export function* revisedLeavesOf(spans: readonly TextSpan[]): Generator<[TextSpan, readonly TextRevision[]]> {
    for (const [span, wraps] of wrappedLeavesOf(spans)) {
        yield [span, wraps.flatMap((wrap) => ("revision" in wrap ? [wrap.revision] : []))];
    }
}

/** What a leaf of a paragraph's spans is in that a read marks: a tracked change, or a binding place. */
export type Wrap = { readonly revision: TextRevision } | { readonly binding: TextBinding };

/**
 * The spans of `spans` that hold no others, in order, as `leavesOf` gives
 * them, each with the tracked changes and binding places it's in, outermost
 * first, `wraps` before them: a choice's option after its choice, and only
 * the options and otherwise the choice holds.
 */
export function* wrappedLeavesOf(
    spans: readonly TextSpan[],
    wraps: readonly Wrap[] = [],
): Generator<[TextSpan, readonly Wrap[]]> {
    for (const span of spans) {
        if ("control" in span) yield* wrappedLeavesOf(span.control.spans ?? [], wraps);
        else if ("customXml" in span) yield* wrappedLeavesOf(span.customXml.spans ?? [], wraps);
        else if ("smartTag" in span) yield* wrappedLeavesOf(span.smartTag.spans ?? [], wraps);
        else if ("bidi" in span) yield* wrappedLeavesOf(span.bidi.spans ?? [], wraps);
        else if ("ruby" in span) yield* wrappedLeavesOf(span.ruby.spans ?? [], wraps);
        else if ("revision" in span) {
            yield* wrappedLeavesOf(span.revision.spans ?? [], [...wraps, { revision: span.revision.revision }]);
        } else if ("binding" in span) {
            const binding = span.binding;
            if ("choice" in binding) {
                const { options = [], otherwise } = binding.choice;
                const choice = [...wraps, { binding: { choice: binding.choice.binding } }];
                for (const option of options) {
                    yield* wrappedLeavesOf(option.spans ?? [], [...choice, { binding: { option: option.binding } }]);
                }
                if (otherwise) {
                    const held = [...choice, { binding: { otherwise: otherwise.binding } }];
                    yield* wrappedLeavesOf(otherwise.spans ?? [], held);
                }
            } else {
                const [inner, held]: [{ spans?: TextSpan[] }, TextBinding] =
                    "variable" in binding
                        ? [binding.variable, { variable: binding.variable.binding }]
                        : "repeat" in binding
                          ? [binding.repeat, { repeat: binding.repeat.binding }]
                          : [binding.condition, { condition: binding.condition.binding }];
                yield* wrappedLeavesOf(inner.spans ?? [], [...wraps, { binding: held }]);
            }
        } else yield [span, wraps];
    }
}

/**
 * Where each binding place in `story`'s own text is, by its id, its options'
 * and otherwise's too: from its first offset to its last's end, a block
 * binding place's from its first block's start to its last's end, short of
 * its mark; with the binding it is, and its level. Those in a cell's text or
 * a text box's are that text's.
 */
export function bindingRangesIn(
    story: TextStory,
): Map<string, { start: number; end: number; binding: TextBinding; level: "span" | "block" }> {
    const ranges = new Map<string, { start: number; end: number; binding: TextBinding; level: "span" | "block" }>();
    const cover = (binding: TextBinding, start: number, end: number, level: "span" | "block") => {
        const id = idOf(binding);
        const range = ranges.get(id);
        ranges.set(
            id,
            range
                ? { ...range, start: Math.min(range.start, start), end: Math.max(range.end, end) }
                : { start, end, binding, level },
        );
    };
    for (const { block, start, end, bindings } of blocksOf(story)) {
        for (const binding of bindings) cover(binding, start.offset, end.offset, "block");
        if ("table" in block) continue;
        let at = start.offset;
        for (const [span, wraps] of wrappedLeavesOf(block.paragraph.spans)) {
            // As the walk counts: a run's characters, and one for anything else.
            const length = "regular" in span ? Array.from(span.regular.text).length : 1;
            for (const wrap of wraps) if ("binding" in wrap) cover(wrap.binding, at, at + length, "span");
            at += length;
        }
    }
    return ranges;
}

/** The id of `binding`, a binding in text of any kind. */
export function idOf(binding: TextBinding): string {
    if ("variable" in binding) return binding.variable.id;
    if ("repeat" in binding) return binding.repeat.id;
    if ("condition" in binding) return binding.condition.id;
    if ("choice" in binding) return binding.choice.id;
    if ("option" in binding) return binding.option.id;
    return binding.otherwise.id;
}

/** Whether `revision` takes its text away from where it is: a deletion, or a move's source. */
function removes(revision: TextRevision): boolean {
    return "deletion" in revision || "moveFrom" in revision;
}

/** A content control in a story's own text, where it is: from its first offset to its last's end. */
export interface ControlRange {
    readonly control: ContentControl;
    readonly start: number;
    readonly end: number;
    /** Whether it holds paragraphs and tables, or text within a paragraph. */
    readonly level: "block" | "span";
}

/**
 * Where each content control in `story`'s own text is, by its id, in the
 * order they open: a block one's from its first block's start to its last's
 * end, short of its mark. Those in a cell's text or a text box's are that
 * text's.
 */
export function controlRangesIn(story: TextStory): Map<string, ControlRange> {
    const ranges = new Map<string, ControlRange>();
    const cover = (control: ContentControl, start: number, end: number, level: "block" | "span") => {
        const range = ranges.get(control.id);
        ranges.set(
            control.id,
            range
                ? { ...range, start: Math.min(range.start, start), end: Math.max(range.end, end) }
                : { control, start, end, level },
        );
    };
    const placed = blocksOf(story);
    let index = 0;
    for (const [block, controls] of controlledBlocks(story.blocks, [])) {
        const { start, end } = placed[index++]!;
        for (const control of controls) cover(control, start.offset, end.offset, "block");
        if ("table" in block) continue;
        let at = start.offset;
        for (const [span, held] of controlledLeaves(block.paragraph.spans, [])) {
            // As the walk counts: a run's characters, and one for anything else.
            const length = "regular" in span ? Array.from(span.regular.text).length : 1;
            for (const control of held) cover(control, at, at + length, "span");
            at += length;
        }
    }
    return ranges;
}

/** The blocks of `blocks`, in the order `marked` walks them, each with the content controls it's in, outermost first. */
function* controlledBlocks(
    blocks: readonly TextBlock[],
    controls: readonly ContentControl[],
): Generator<[FlowBlock, readonly ContentControl[]]> {
    for (const block of blocks) {
        if ("paragraph" in block || "table" in block) yield [block, controls];
        else if ("control" in block) {
            yield* controlledBlocks(block.control.blocks ?? [], [...controls, block.control.control]);
        } else if ("customXml" in block) yield* controlledBlocks(block.customXml.blocks ?? [], controls);
        else {
            const binding = block.binding;
            if ("choice" in binding) {
                const { options = [], otherwise } = binding.choice;
                for (const option of options) yield* controlledBlocks(option.blocks ?? [], controls);
                if (otherwise) yield* controlledBlocks(otherwise.blocks ?? [], controls);
            } else {
                const place = "repeat" in binding ? binding.repeat : binding.condition;
                yield* controlledBlocks(place.blocks ?? [], controls);
            }
        }
    }
}

/** The leaves of `spans`, in the order `wrappedLeavesOf` walks them, each with the content controls it's in. */
function* controlledLeaves(
    spans: readonly TextSpan[],
    controls: readonly ContentControl[],
): Generator<[TextSpan, readonly ContentControl[]]> {
    for (const span of spans) {
        if ("control" in span) yield* controlledLeaves(span.control.spans ?? [], [...controls, span.control.control]);
        else if ("customXml" in span) yield* controlledLeaves(span.customXml.spans ?? [], controls);
        else if ("smartTag" in span) yield* controlledLeaves(span.smartTag.spans ?? [], controls);
        else if ("bidi" in span) yield* controlledLeaves(span.bidi.spans ?? [], controls);
        else if ("ruby" in span) yield* controlledLeaves(span.ruby.spans ?? [], controls);
        else if ("revision" in span) yield* controlledLeaves(span.revision.spans ?? [], controls);
        else if ("binding" in span) {
            const binding = span.binding;
            if ("choice" in binding) {
                const { options = [], otherwise } = binding.choice;
                for (const option of options) yield* controlledLeaves(option.spans ?? [], controls);
                if (otherwise) yield* controlledLeaves(otherwise.spans ?? [], controls);
            } else {
                const inner =
                    "variable" in binding ? binding.variable : "repeat" in binding ? binding.repeat : binding.condition;
                yield* controlledLeaves(inner.spans ?? [], controls);
            }
        } else yield [span, controls];
    }
}
