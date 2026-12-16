import type { UDocSelection, UDocType, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { VIEWER } from "./search.ts";
import type { EditorMode, ToolContext } from "./tool.ts";

/** The modes an agent is handed a viewer or editor in. */
const MODES = ["shared", "dedicated"] as const satisfies readonly EditorMode[];

/** Where someone is: a page of a plane, where their pointer is or their view shows. */
export interface At {
    plane: number;
    page: number;
}

/**
 * The description of a doc type's `get_editor_state`, which tells the editor
 * the agent shares and each collaborator `told`: such as "the page they're on."
 */
export function editorStateDescription(told: string): string {
    return (
        "Says what's open and who's in it: the document's type, format and file name; the mode you're in, " +
        "`shared`, the person's own viewer or editor, which you work with them, or `dedicated`, one of your own; " +
        "in shared mode, the editor you share; and each collaborator, in an editor of their own. The editor you " +
        `share and each collaborator come with ${told} It changes as you all work, so call this again when you ` +
        "need it current. It's quick."
    );
}

/**
 * What a doc type's `get_editor_state` returns: the document, one of `types`,
 * whose formats `formats` names; the mode the agent is in; in shared mode, the
 * editor it shares, with what `told` holds; and each collaborator by name,
 * with what `told` holds, where they are and what they've selected.
 */
export function editorStateOutput<const Types extends readonly [UDocType, ...UDocType[]], Told extends z.ZodRawShape>(
    types: Types,
    formats: string,
    told: Told,
) {
    return z.object({
        document: z.object({
            type: z.enum(types),
            format: z.string().optional().describe(`The format it was opened from, which a save writes: ${formats}.`),
            fileName: z.string().optional().describe("The name of its file, where it's known."),
        }),
        mode: z
            .enum(MODES)
            .optional()
            .describe(
                "How you're handed the editor: `shared`, the person's own viewer or editor, which you work with " +
                    "them as two people at one keyboard and mouse, one view and one selection; or `dedicated`, one " +
                    "of your own, where the person, with the document open too, is a collaborator in theirs. " +
                    "Absent where it isn't known.",
            ),
        editor: z
            .object(told)
            .optional()
            .describe(
                "In shared mode, the editor you and the person share: where it is, the page in view standing for a " +
                    'pointer, and, where it says, what\'s selected in it, which is what the person means by "this" ' +
                    'or "here". Absent in dedicated mode, and where the mode isn\'t known.',
            ),
        collaborators: z
            .array(
                z.object({
                    name: z.string().optional().describe("The name they go by. Absent for one who has given none."),
                    ...told,
                }),
            )
            .describe(
                "Everyone else editing it, people and agents, each in an editor of their own: never the person you " +
                    "share an editor with. Empty when there's no one.",
            ),
    });
}

/**
 * The editor state of the document `session` holds, one of `types`: the
 * document, as the session and the host know it; the mode the host says the
 * agent is in; in shared mode, the session's own editor, with what `tell`
 * tells of it from its selection and the page in view; and each collaborator
 * by name, with what `tell` tells of them from their selection and their
 * pointer, either absent where they haven't shared it. `own` is whether the
 * selection is the session's own, of which the engine reads what it reads of
 * no one else's.
 */
export function editorState<const Type extends UDocType, Told extends object>(
    session: WasmSession,
    types: readonly Type[],
    { fileName, mode }: ToolContext,
    tell: (selection: UDocSelection | undefined, at: At | undefined, own: boolean) => Told,
): {
    document: { type: Type; format?: string; fileName?: string };
    mode?: EditorMode;
    editor?: Told;
    collaborators: ({ name?: string } & Told)[];
} {
    const docType = session.docType();
    const type = types.find((candidate) => candidate === docType);
    if (type === undefined) throw new Error(`The document isn't a ${types.join(" or ")}.`);
    const format = session.sourceFormat();
    const selections = new Map(session.peerSelections().map(({ peer, selection }) => [peer.id, selection]));
    const pointers = new Map(
        session.peerPointers(VIEWER).map(({ peer, pointer: { plane, page } }) => [peer.id, { plane, page }]),
    );
    return {
        document: {
            type,
            ...(format !== undefined ? { format } : {}),
            ...(fileName !== undefined ? { fileName } : {}),
        },
        ...(mode !== undefined ? { mode } : {}),
        // One selection and one view, the person's and the agent's both.
        ...(mode === "shared" ? { editor: tell(session.selection(), inView(session), true) } : {}),
        collaborators: session.peers().map((peer) => ({
            ...(peer.name !== null ? { name: peer.name } : {}),
            ...tell(selections.get(peer.id), pointers.get(peer.id), false),
        })),
    };
}

/** The page the session's own view is on, of the plane it shows: none where it shows none. */
function inView(session: WasmSession): At | undefined {
    // The view state's sixth entry is the page the reader is on, -1 for none.
    const page = session.viewState(VIEWER)[5];
    return page !== undefined && page >= 0 ? { plane: session.currentPlane(VIEWER), page } : undefined;
}
