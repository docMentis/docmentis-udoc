import type { TextBlock, TextStory, TextStoryPointer, WasmSession } from "@docmentis/udoc-wasm";

import { contentStoriesOf } from "../../table.ts";
import { blocksOf } from "../../text.ts";

/**
 * A paragraph of a Word document's body, where it is: the engine names it by
 * its place in the body's reading order, as an outline item and a paragraph's
 * list label do.
 */
export interface BodyParagraph {
    /** The id of the section whose body it's in. */
    readonly section: string;
    /** The id of the story it's in: the section's body, or a cell's of a table in it. */
    readonly story: string;
    /** Where it starts in that story. */
    readonly offset: number;
    /** Where the block of the section's body it's in starts: its own start, or the table's it's in. */
    readonly top: TextStoryPointer;
}

/**
 * The paragraphs of the body of the document `session` has open, in the
 * engine's reading order, each at the index the engine names it by: section
 * by section, a table's paragraphs in place of it, cell by cell, row by row,
 * the cells a merge covers skipped. A text box's paragraphs aren't the
 * body's.
 */
export function bodyParagraphs(session: WasmSession): BodyParagraph[] {
    const { root } = session.wordprocessing.model;
    const paragraphs: BodyParagraph[] = [];
    for (const section of root.sectionIds()) {
        const story = root.section(section).story();
        if (!story) continue;
        for (const { block, start } of blocksOf(story)) walk(block, story, start.offset, { section, top: start });
    }
    return paragraphs;

    function walk(block: TextBlock, story: TextStory, offset: number, at: { section: string; top: TextStoryPointer }) {
        if ("paragraph" in block) {
            paragraphs.push({ ...at, story: story.id, offset });
            return;
        }
        if (!("table" in block)) return;
        for (const cell of contentStoriesOf(block.table.table)) {
            for (const placed of blocksOf(cell)) walk(placed.block, cell, placed.start.offset, at);
        }
    }
}

/** Where `paragraph` is, as a key: its story's id and its start in it. */
export function placeKey(paragraph: { story: string; offset: number }): string {
    return `${paragraph.story}@${paragraph.offset}`;
}
