import type {
    RevisionGroup,
    RevisionGroupKind,
    TableCellRevision,
    WasmSession,
    WordprocessingCommand,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { pointer } from "../../address.ts";
import { ToolError } from "../../error.ts";
import { blocksIn, type Stretch } from "../../read.ts";
import { changedNow, substitutionsOutput } from "../../settle.ts";
import { regularRowsOf } from "../../table.ts";
import { blocksOf, indexAt, type PlacedBlock, type RecordPlace, recordOf, recordsIn } from "../../text.ts";
import { defineTool } from "../../tool.ts";
import { shortenedAll } from "../drawing/text/office.ts";
import { SECTION_TEXT_ERRORS, type SectionTextPath, rangeEnd, sectionTextPath, textsIn } from "./address.ts";
import { bodyParagraphs } from "./order.ts";
import { type WordTextRead, rangeRead, wordText, wordTextRead } from "./read-text.ts";

/** How long a list of tracked changes runs, in characters of JSON, before it stops short. */
const LIMIT = 20_000;

/** The kinds of tracked change, as the engine groups them: every one, which the compiler checks. */
const KINDS = everyKind([
    "insertion",
    "deletion",
    "move",
    "formatting",
    "paragraphFormatting",
    "rowInsertion",
    "rowDeletion",
    "cellInsertion",
    "cellDeletion",
    "cellMerge",
    "tableFormatting",
    "tagInsertion",
    "tagDeletion",
]);

function everyKind<const Kinds extends readonly RevisionGroupKind[]>(
    kinds: Kinds & ([Exclude<RevisionGroupKind, Kinds[number]>] extends [never] ? unknown : never),
): Kinds {
    return kinds;
}

/** A tracked change, as list_tracked_changes gives it. */
const change = z.object({
    id: z
        .string()
        .describe("Its id, which accept_tracked_changes and reject_tracked_changes take: its first record's."),
    kind: z
        .enum(KINDS)
        .describe(
            "What it is: text's `insertion` or `deletion`, a `move` of text, a change of its `formatting` or of a " +
                "paragraph's (`paragraphFormatting`), a row's or a cell's insertion or deletion (`rowInsertion`, " +
                "`rowDeletion`, `cellInsertion`, `cellDeletion`), cells merged (`cellMerge`), a change of a " +
                "table's own format (`tableFormatting`), or a tag put around text or taken off it, a binding " +
                "place's or a content control's, the text staying (`tagInsertion`, `tagDeletion`).",
        ),
    author: z.string().optional().describe("Who made it, as the person or the agent is named in the document."),
    date: z.string().optional().describe("When, as recorded: ISO 8601, with its offset from UTC. Absent for none."),
    text: z
        .string()
        .describe(
            "The text it's on, as written: what it inserted, deleted or reformatted, or what a tag's holds. Empty " +
                "for a row or a cell.",
        ),
    at: sectionTextPath
        .optional()
        .describe("The path to the text it's in, as the editing tools take it: a row's or a cell's, its table's."),
    start: pointer.optional().describe("Where it starts in that text: a row's or a cell's, where its table is."),
    end: pointer.optional().describe("Where it ends."),
    row: z.int().min(1).optional().describe("A row's or a cell's change: its row, counting from 1, as read_text's."),
    column: z.int().min(1).optional().describe("A cell's change: its column, counting from 1."),
});

type ChangeSaid = z.output<typeof change>;

/**
 * Where a tracked change's record is: the path to the text it's in, the
 * order of the section, then of the text in it a level each, as `textsIn`
 * gives it, and a table's place after for a row's or a cell's record; where
 * it is in that text; and a row's and a cell's numbers.
 */
interface Place extends RecordPlace {
    readonly at: SectionTextPath;
    /** The id of the story of the text it's in. */
    readonly story: string;
    readonly order: readonly number[];
    readonly row?: number;
    readonly column?: number;
}

/** list_tracked_changes: the tracked changes in the body, or in a range of it, as a review pane lists them. */
export const wordprocessingListTrackedChanges = defineTool({
    name: "list_tracked_changes",
    description:
        "Lists the document's tracked changes in reading order, as the Reviewing pane groups them: adjacent " +
        "edits of one kind by one author as one change, a move whole, and a row's records as one. Each comes " +
        "with its id, which accept_tracked_changes and reject_tracked_changes take, its kind, who made it and " +
        "when, the text it's on, and where it is: the `at`, `start` and `end` the editing tools take, and a " +
        "row's or a cell's numbers. It lists those in the body, the cells and text boxes in it among them, or " +
        "those starting in the blocks a range takes in, as read_text reads a range; and one person's alone with " +
        "`author`. On a long list it stops short to keep its answer short, and `next` says where to go on.",
    input: z.strictObject({
        at: sectionTextPath
            .optional()
            .describe("The path to the text to list them in. Absent for the body, from its first section."),
        start: pointer
            .optional()
            .describe("Where to start in it: the list starts with the block it's in. Absent for its start."),
        end: rangeEnd
            .optional()
            .describe("Where to stop: the list ends with the block it's in. Absent for the text's end."),
        author: z.string().optional().describe("Whose changes to list, by the name a change gives. Absent for all."),
    }),
    output: z.object({
        changes: z.array(change).describe("Each tracked change, in reading order. Empty where there's none."),
        next: z
            .object({ at: sectionTextPath, start: pointer, end: rangeEnd.optional() })
            .optional()
            .describe(
                "Where to go on, where this stopped short to keep its answer short: list again with it, as it is.",
            ),
    }),
    errors: [...SECTION_TEXT_ERRORS, "bad_range"],
    readOnly: true,
    docTypes: ["wordprocessing"],
    run: async (session, input) => {
        const { runs, from, to, end } = rangeRead(session, input);
        const whole = input.at === undefined && input.start === undefined && input.end === undefined;
        // Each text's blocks the range takes in.
        const taken = runs.map((run, i) => {
            const blocks = blocksOf(run.story);
            const stretch = { from: i === 0 ? from : 0, to: i === runs.length - 1 ? to : undefined };
            return { blocks, taken: new Set(blocksIn(blocks, stretch)) };
        });
        const changes: ChangeSaid[] = [];
        let size = 0;
        let last: PlacedBlock | undefined;
        for (const { group, place } of located(session)) {
            if (input.author !== undefined && group.author !== input.author) continue;
            // A change is listed with the block it starts in.
            let block: PlacedBlock | undefined;
            let run = -1;
            if (place) {
                run = runs.findIndex(({ at }) => within(place, at) !== undefined);
                const there = run < 0 ? undefined : within(place, runs[run]!.at);
                const { blocks, taken: inRange } = taken[run] ?? { blocks: [], taken: new Set() };
                block = there && blocks[indexAt(blocks, there.start)];
                if (!block || !inRange.has(block)) continue;
            } else if (!whole) continue;
            const said = changeSaid(group, place);
            size += JSON.stringify(said).length;
            // Always one at least; never stopping inside a block, which a later list starts with.
            if (size > LIMIT && changes.length > 0 && block !== undefined && block !== last) {
                const at = runs[run]!.at as SectionTextPath;
                return { changes, next: { at, start: block.start, ...(end ? { end } : {}) } };
            }
            changes.push(said);
            last = block;
        }
        return { changes };
    },
});

/** accept_tracked_changes: tracked changes accepted, as the editor's Accept does. */
export const wordprocessingAcceptTrackedChanges = settling("accept");

/** reject_tracked_changes: tracked changes rejected, as the editor's Reject does. */
export const wordprocessingRejectTrackedChanges = settling("reject");

/** The tool settling tracked changes `way`'s way: accepting or rejecting them. */
function settling<const Way extends "accept" | "reject">(way: Way) {
    const accepting = way === "accept";
    return defineTool({
        name: `${way}_tracked_changes` as `${Way}_tracked_changes`,
        description:
            (accepting
                ? "Accepts tracked changes, as the editor's Accept does, as one step to undo: each made for good, " +
                  "an insertion's text kept and a deletion's gone, a format's change kept, its record dropped. "
                : "Rejects tracked changes, as the editor's Reject does, as one step to undo: each undone, an " +
                  "insertion's text gone and a deletion's kept, a format's change taken back, its record dropped. " +
                  "Rejecting your own suggestion withdraws it. ") +
            "Give the ids list_tracked_changes gives, each settling the whole change it's in as it is now, or " +
            `\`all\` for every one, as ${accepting ? "Accept All" : "Reject All"} does. It's never a tracked ` +
            "change itself. Returns how many it settled, and the text it changed, as read_text gives it now, laid out.",
        input: z
            .strictObject({
                ids: z
                    .array(z.string())
                    .min(1)
                    .optional()
                    .describe("The changes' ids, as list_tracked_changes gives them."),
                all: z.literal(true).optional().describe("Every tracked change in the document, in place of `ids`."),
            })
            .refine(({ ids, all }) => (ids !== undefined) !== (all === true), {
                message: "Give `ids` or `all: true`, one or the other.",
            }),
        output: z.object({
            settled: z.int().min(0).describe("How many changes it settled, as list_tracked_changes counts them."),
            texts: z
                .array(wordText)
                .describe(
                    "Each text it changed, as read_text gives it now, laid out: its `at`, how it fits its box, and " +
                        "the blocks it changed in it, in reading order.",
                ),
            more: z
                .int()
                .min(1)
                .optional()
                .describe(
                    "How many more blocks it changed, left out to keep its answer short. Absent where it gave them all.",
                ),
            substitutions: substitutionsOutput,
        }),
        errors: ["no_change", "layout_not_ready"],
        readOnly: false,
        docTypes: ["wordprocessing"],
        run: async (session, input, context) => {
            const changes = located(session);
            const chosen = input.all ? changes : chosenBy(changes, input.ids ?? []);
            const changed = changedTexts(chosen, placesOf(session), way);
            const ids = chosen.flatMap(({ group }) => group.ids);
            const all = { shownOnly: false };
            const command: WordprocessingCommand = input.all
                ? accepting
                    ? { acceptAllRevisions: all }
                    : { rejectAllRevisions: all }
                : accepting
                  ? { acceptRevisions: { ids } }
                  : { rejectRevisions: { ids } };
            session.execute({ wordprocessing: command });
            const now = await changedNow(session, context, "read_text", () =>
                shortenedAll(
                    changed.flatMap(({ at, stretches }): WordTextRead[] => {
                        try {
                            return [wordTextRead(session, at, stretches)];
                        } catch (error) {
                            // A text whose table or drawing the change took away is gone with it.
                            if (error instanceof ToolError) return [];
                            throw error;
                        }
                    }),
                ),
            );
            return { settled: chosen.length, ...now };
        },
    });
}

/**
 * The changes of `changes` that hold the records `ids` name, each once, in
 * order: every one an id is in, where one command's records share it.
 * Rejects with a `no_change` `ToolError` naming every id none holds.
 */
function chosenBy(changes: readonly Located[], ids: readonly string[]): Located[] {
    const missing = ids.filter((id) => !changes.some(({ group }) => group.ids.includes(id)));
    if (missing.length > 0) {
        throw new ToolError(
            "no_change",
            `No tracked change has the id${missing.length > 1 ? "s" : ""} ${missing.join(", ")} now: someone ` +
                "settled it, or it was never one. list_tracked_changes gives them as they are now. Nothing changed.",
        );
    }
    return changes.filter(({ group }) => group.ids.some((id) => ids.includes(id)));
}

/**
 * The texts settling `chosen` `way`'s way changes, in reading order, each
 * with the stretches of it each change was in, where they'll be after: moved
 * back by what settling takes away before them.
 */
function changedTexts(
    chosen: readonly Located[],
    places: ReadonlyMap<string, readonly Place[]>,
    way: "accept" | "reject",
): { at: SectionTextPath; stretches: Stretch[] }[] {
    const texts = new Map<string, { at: SectionTextPath; was: Stretch[]; gone: Stretch[] }>();
    const textOf = (at: SectionTextPath) => {
        const key = JSON.stringify(at);
        const text = texts.get(key) ?? { at, was: [], gone: [] };
        texts.set(key, text);
        return text;
    };
    for (const { group, place } of chosen) {
        if (place) textOf(place.at).was.push({ from: place.start, to: place.end });
        for (const id of new Set(group.ids)) {
            for (const record of places.get(id) ?? []) {
                if (record.gone === way) textOf(record.at).gone.push({ from: record.start, to: record.end });
            }
        }
    }
    return [...texts.values()].flatMap(({ at, was, gone }) => {
        if (was.length === 0) return [];
        const after = (offset: number) =>
            offset - gone.reduce((sum, { from, to = from }) => sum + Math.max(0, Math.min(to, offset) - from), 0);
        return [{ at, stretches: was.map(({ from, to = from }) => ({ from: after(from), to: after(to) })) }];
    });
}

/**
 * Where each tracked change's records in the body are, by their id: in a
 * section's text, a cell's or a text box's, and a row's or a cell's in the
 * text its table is in. One id can be in several: a row's deletion is its
 * cells' text's too.
 */
function placesOf(session: WasmSession): Map<string, Place[]> {
    const places = new Map<string, Place[]>();
    const add = (id: string, place: Place) => places.set(id, [...(places.get(id) ?? []), place]);
    const { root } = session.wordprocessing.model;
    for (const [index, section] of root.sectionIds().entries()) {
        const body = root.section(section).story();
        if (!body) continue;
        for (const { at, story, order } of textsIn(body, [{ section }])) {
            const level = [index, ...order];
            for (const [id, stretches] of recordsIn(story)) {
                for (const stretch of stretches) add(id, { ...stretch, at, story: story.id, order: level });
            }
            for (const { block, start } of blocksOf(story)) {
                if (!("table" in block)) continue;
                const table = {
                    at,
                    story: story.id,
                    order: [...level, start.offset],
                    start: start.offset,
                    end: start.offset + 1,
                };
                for (const [r, { row, cells }] of regularRowsOf(block.table.table.rows).entries()) {
                    const inRow = { ...table, row: r + 1 };
                    for (const revision of row.revisions ?? []) add(recordOf(revision).id, inRow);
                    const rowChange = row.properties?.propertiesChange;
                    if (rowChange) add(rowChange.revision.id, inRow);
                    for (const [c, cell] of cells.entries()) {
                        const inCell = { ...inRow, column: c + 1 };
                        if (cell.revision) add(cellRecordId(cell.revision), inCell);
                        const cellChange = cell.properties?.propertiesChange;
                        if (cellChange) add(cellChange.revision.id, inCell);
                    }
                }
            }
        }
    }
    return places;
}

/** The id of a cell's record: its insertion's, its deletion's or its merge's. */
function cellRecordId(revision: TableCellRevision): string {
    if ("insertion" in revision) return revision.insertion.id;
    if ("deletion" in revision) return revision.deletion.id;
    return revision.merge.revision.id;
}

/** A tracked change, as the engine lists it, and where it is: undefined where it isn't in the body. */
interface Located {
    readonly group: RevisionGroup;
    readonly place: Place | undefined;
}

/**
 * The document's tracked changes, as the engine lists them, in reading
 * order, each where its records are: from the paragraph the engine says it
 * starts in, up to where the next change that shares a record's id starts,
 * as one command's records on two paragraphs' formats do.
 */
function located(session: WasmSession): Located[] {
    const groups = session.wordprocessing.revisions();
    const places = placesOf(session);
    const paragraphs = bodyParagraphs(session);
    return groups.map((group, i) => {
        const records = [...new Set(group.ids)].flatMap((id) => places.get(id) ?? []);
        const opening = paragraphs[group.paragraph];
        const sharing = groups.slice(i + 1).find((other) => {
            const there = paragraphs[other.paragraph];
            return (
                there !== undefined &&
                opening !== undefined &&
                there.story === opening.story &&
                there.offset > opening.offset &&
                other.ids.some((id) => group.ids.includes(id))
            );
        });
        const until = sharing && paragraphs[sharing.paragraph]!.offset;
        const own = opening
            ? records.filter(
                  ({ story, start }) =>
                      story !== opening.story || (start >= opening.offset && (until === undefined || start < until)),
              )
            : records;
        return { group, place: placeOf(own.length > 0 ? own : records) };
    });
}

/**
 * Where a change whose records are at `records` is: in the outermost text
 * they're in, a row's with its cells' text the table's, from the first of
 * them there to the last. Undefined for none.
 */
function placeOf(records: readonly Place[]): Place | undefined {
    const outer = records.reduce<Place | undefined>(
        (a, b) => (a === undefined || b.at.length < a.at.length ? b : a),
        undefined,
    );
    if (!outer) return undefined;
    const there = records.filter(({ story }) => story === outer.story);
    return {
        ...outer,
        start: Math.min(...there.map(({ start }) => start)),
        end: Math.max(...there.map(({ end }) => end)),
    };
}

/**
 * Where `place` is in the text `at` reaches: where it is, in that text, or
 * where what holds the text it's in is, a table or a drawing. Undefined
 * where it isn't in that text.
 */
function within(place: Place, at: readonly object[]): { start: number; end: number } | undefined {
    if (place.at.length < at.length || !at.every((step, i) => sameStep(step, place.at[i]!))) return undefined;
    if (place.at.length === at.length) return place;
    const offset = place.order[2 * at.length - 1]!;
    return { start: offset, end: offset + 1 };
}

/** Whether steps `a` and `b` of a path name the same thing. */
function sameStep(a: object, b: object): boolean {
    const entries = Object.entries(a);
    return (
        entries.length === Object.keys(b).length &&
        entries.every(([key, value]) => (b as Record<string, unknown>)[key] === value)
    );
}

/** `group`, as list_tracked_changes gives it, where `place` says it is. */
function changeSaid(group: RevisionGroup, place: Place | undefined): ChangeSaid {
    return {
        id: group.ids[0]!,
        kind: group.kind,
        ...(group.author !== undefined ? { author: group.author } : {}),
        ...(group.date !== undefined ? { date: group.date } : {}),
        text: group.text,
        ...(place
            ? {
                  at: place.at,
                  start: { offset: place.start },
                  end: { offset: place.end },
                  ...(place.row !== undefined ? { row: place.row } : {}),
                  ...(place.column !== undefined ? { column: place.column } : {}),
              }
            : {}),
    };
}
