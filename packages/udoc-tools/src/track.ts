import type {
    RevisionContext,
    ShapeCommand,
    TableCommand,
    TextCommand,
    TextDrawingCommand,
    TextOutcome,
    UDocCommand,
    UDocOutcome,
    WasmSession,
    WordprocessingCommand,
} from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "./error.ts";
import type { ToolContext } from "./tool.ts";

/**
 * The fields a doc type's editing tools take and answer for Track Changes: a
 * Word document's, or none where the doc type has no tracked changes.
 */
export interface Tracking<Input extends z.ZodRawShape = z.ZodRawShape, Output extends z.ZodRawShape = z.ZodRawShape> {
    /** The fields of a tool's input that ask for its edit to be tracked. */
    readonly input: Input;
    /** The fields of its answer that say it was. */
    readonly output: Output;
}

/** A Word document's: `track` asks for a tracked change, and `tracked` says an edit is one. */
export const WORD_TRACKING = {
    input: {
        track: z
            .boolean()
            .default(false)
            .describe(
                "Suggest the edit as a revision, a tracked change, rather than make it: recorded under your " +
                    "name, for the person to accept or reject. While the editor tracks revisions, as " +
                    "get_editor_state says, every edit is one without it.",
            ),
    },
    output: {
        tracked: z
            .literal(true)
            .optional()
            .describe(
                "Present where the edit is a revision, a tracked change, under your name, for the person to " +
                    "accept or reject: where `track` asked for one, or the editor tracks revisions.",
            ),
    },
} as const satisfies Tracking;

/** A doc type without tracked changes: a presentation's. */
export const NO_TRACKING = { input: {}, output: {} } as const satisfies Tracking;

/** What the description of a Word tool Track Changes can't record says of it. */
export const UNTRACKED =
    " It can't be recorded as a revision, a tracked change, so while the editor tracks revisions, as " +
    "get_editor_state says, it changes " +
    "nothing and says so.";

/**
 * What an edit of the document `session` holds is recorded in as a tracked
 * change: by `agentName`, `AI` where the host gives none, at this minute; or
 * undefined for an edit made outright. A Word document's edit is tracked
 * where `track` asks, and wherever the session's editor tracks changes, which
 * the agent can't type around: in shared mode the person's Track Changes, in
 * dedicated mode the one the host set on the agent's own editor.
 */
export function recording(
    session: WasmSession,
    { agentName }: ToolContext,
    track = false,
): RevisionContext | undefined {
    if (session.docType() !== "wordprocessing") return undefined;
    if (!track && !session.wordprocessing.trackRevisions()) return undefined;
    return { author: agentName ?? "AI", date: minuteOf(new Date()) };
}

/**
 * What an edit's answer says of it, in the fields `tracking` gives it:
 * `tracked`, where it was recorded in `revision`.
 */
export function trackedBy<Tracks extends Tracking>(
    _tracking: Tracks,
    revision: RevisionContext | undefined,
): z.output<z.ZodObject<Tracks["output"]>> {
    return (revision ? { tracked: true } : {}) as z.output<z.ZodObject<Tracks["output"]>>;
}

/** Whether `input`, an editing tool's, asks for its edit to be tracked: `track`. */
export function trackAsked(input: object): boolean {
    return (input as { track?: unknown }).track === true;
}

/**
 * The minute `now` is in, local time with its offset from UTC, as the editor
 * dates its own records: `2026-12-10T14:05:00+08:00`. Typing beside your own
 * insertion in the same minute extends it.
 */
export function minuteOf(now: Date): string {
    const two = (n: number) => String(n).padStart(2, "0");
    const east = -now.getTimezoneOffset();
    const zone =
        east === 0 ? "Z" : `${east > 0 ? "+" : "-"}${two(Math.floor(Math.abs(east) / 60))}:${two(Math.abs(east) % 60)}`;
    const date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
    return `${date}T${two(now.getHours())}:${two(now.getMinutes())}:00${zone}`;
}

/**
 * What a text command's replace did, from the outcome of the command that ran
 * it, as deep as it ran: where what it wrote landed, what Track Changes struck
 * before it, and how many units went outright. Undefined where the outcome
 * says none, as a session that executes nothing gives none.
 */
export function replacedIn(outcome: UDocOutcome | undefined): TextReplaced | undefined {
    return find(outcome);
    function find(value: unknown): TextReplaced | undefined {
        if (value === null || typeof value !== "object") return undefined;
        if ("textReplaced" in value) return (value as { textReplaced: TextReplaced }).textReplaced;
        for (const inner of Object.values(value)) {
            const found = find(inner);
            if (found) return found;
        }
        return undefined;
    }
}

/** What a `replaceText` did: the engine's `textReplaced`. */
export type TextReplaced = Extract<TextOutcome, { textReplaced: unknown }>["textReplaced"];

/**
 * `command`, a Word document's, with each edit in it recorded in `revision`
 * as a tracked change, as deep as it runs: a section's, a header's, a
 * footer's or a note's text, a table's cell in it, a text box's shape. Rejects with an `untrackable` `ToolError` for an
 * edit Track Changes can't record, such as a drawing's fill or a table's
 * columns, as the editor doesn't offer one while it tracks changes.
 */
export function recorded(command: UDocCommand, revision: RevisionContext): UDocCommand {
    if (!("wordprocessing" in command)) return untrackable(kindOf(command));
    return { wordprocessing: wordRecorded(command.wordprocessing, revision) };
}

function wordRecorded(command: WordprocessingCommand, revision: RevisionContext): WordprocessingCommand {
    if ("editBodyText" in command) {
        return { editBodyText: { command: textRecorded(command.editBodyText.command, revision) } };
    }
    if ("editHeaderText" in command) {
        const { header, command: text } = command.editHeaderText;
        return { editHeaderText: { header, command: textRecorded(text, revision) } };
    }
    if ("editFooterText" in command) {
        const { footer, command: text } = command.editFooterText;
        return { editFooterText: { footer, command: textRecorded(text, revision) } };
    }
    if ("editFootnoteText" in command) {
        const { note, command: text } = command.editFootnoteText;
        return { editFootnoteText: { note, command: textRecorded(text, revision) } };
    }
    if ("editEndnoteText" in command) {
        const { note, command: text } = command.editEndnoteText;
        return { editEndnoteText: { note, command: textRecorded(text, revision) } };
    }
    return withRevision(command, WORD_RECORDS, revision);
}

function textRecorded(command: TextCommand, revision: RevisionContext): TextCommand {
    if ("editTable" in command) {
        const { offset, command: table } = command.editTable;
        return { editTable: { offset, command: tableRecorded(table, revision) } };
    }
    if ("editDrawing" in command) {
        const { offset, command: drawing } = command.editDrawing;
        return { editDrawing: { offset, command: drawingRecorded(drawing, revision) } };
    }
    return withRevision(command, TEXT_RECORDS, revision);
}

function tableRecorded(command: TableCommand, revision: RevisionContext): TableCommand {
    if ("editCellText" in command) {
        const { cell, command: text } = command.editCellText;
        return { editCellText: { cell, command: textRecorded(text, revision) } };
    }
    return withRevision(command, TABLE_RECORDS, revision);
}

/** A drawing's own edits, its place and its size, have no record; its shapes' text does. */
function drawingRecorded(command: TextDrawingCommand, revision: RevisionContext): TextDrawingCommand {
    if (!("editShape" in command)) return untrackable(kindOf(command));
    return { editShape: { command: shapeRecorded(command.editShape.command, revision) } };
}

/** DrawingML has no record, so a shape's own edits have none; the text and the table in one do. */
function shapeRecorded(command: ShapeCommand, revision: RevisionContext): ShapeCommand {
    if (typeof command === "object" && "editShapeText" in command) {
        const { id, command: text } = command.editShapeText;
        return { editShapeText: { id, command: textRecorded(text, revision) } };
    }
    if (typeof command === "object" && "createShapeText" in command) {
        const { id, command: text } = command.createShapeText;
        return { createShapeText: { id, command: textRecorded(text, revision) } };
    }
    if (typeof command === "object" && "editShapeTable" in command) {
        const { id, command: table } = command.editShapeTable;
        return { editShapeTable: { id, command: tableRecorded(table, revision) } };
    }
    return untrackable(kindOf(command));
}

/** `command` with `revision` in it, where its kind is one of `records`, those that take one. */
function withRevision<Command extends object>(
    command: Command,
    records: ReadonlySet<string>,
    revision: RevisionContext,
): Command {
    const kind = kindOf(command);
    if (!records.has(kind)) return untrackable(kind);
    const body = (command as Record<string, object>)[kind];
    return { [kind]: { ...body, revision } } as Command;
}

/** The kind of an externally tagged command: its one key, or itself where it's a bare name. */
function kindOf(command: object | string): string {
    return typeof command === "string" ? command : Object.keys(command)[0]!;
}

function untrackable(kind: string): never {
    throw new ToolError(
        "untrackable",
        `Your edits here are revisions, tracked changes, and none can record this one (\`${kind}\`), so nothing ` +
            "changed: a drawing's look, size or place, a table's columns inserted or deleted, its cells merged or " +
            "split and a binding around its rows have no record. The person can make it with Track Changes off.",
    );
}

/** The kinds of `Command`, an externally tagged union, whose payload takes a `revision`: those Track Changes records. */
type Recordable<Command> = Command extends string
    ? never
    : Command extends unknown
      ? { [Kind in keyof Command & string]: "revision" extends keyof Command[Kind] ? Kind : never }[keyof Command &
            string]
      : never;

/**
 * `kinds` as a set, where they're exactly the kinds of `Command` that take a
 * `revision`: a kind the engine adds or drops fails to compile here.
 */
function recordable<Command>() {
    return <const Kinds extends readonly Recordable<Command>[]>(
        kinds: Kinds & ([Exclude<Recordable<Command>, Kinds[number]>] extends [never] ? unknown : never),
    ): ReadonlySet<string> => new Set<string>(kinds);
}

const WORD_RECORDS = recordable<WordprocessingCommand>()([
    "insertSectionBreak",
    "setSectionPageMargins",
    "setSectionProperties",
    "insertFootnote",
    "insertEndnote",
]);

const TEXT_RECORDS = recordable<TextCommand>()([
    "replaceText",
    "patchCharacterProperties",
    "stepFontSize",
    "clearCharacterProperties",
    "patchParagraphProperties",
    "clearParagraphProperties",
    "indentParagraphs",
    "applyParagraphStyle",
    "wrapBlocks",
    "wrapSpans",
    "unwrapMarkup",
    "bindText",
    "unbindText",
    "createTextBindingOption",
    "createTextBindingOtherwise",
    "reorderTextBindingOption",
    "deleteTextBindingOption",
    "deleteTextBindingOtherwise",
]);

const TABLE_RECORDS = recordable<TableCommand>()([
    "setTableProperties",
    "patchTableProperties",
    "insertRows",
    "deleteRows",
    "setRowProperties",
    "patchRowProperties",
    "setColumnWidth",
    "setCellProperties",
    "patchCellProperties",
    "patchCellCharacterProperties",
    "patchCellParagraphProperties",
    "clearCellText",
    "patchCellBorders",
    "replaceCells",
]);
