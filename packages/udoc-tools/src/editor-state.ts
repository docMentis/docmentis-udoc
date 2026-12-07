import type { Pointer, UDocSelection, UDocType, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { VIEWER } from "./search.ts";
import type { ToolContext } from "./tool.ts";

/**
 * The description of a doc type's `get_editor_state`, which tells each
 * collaborator `told`: such as "the page they're on."
 */
export function editorStateDescription(told: string): string {
    return (
        "Says what's open and who's editing it with you: the document's type, format and file name, and each " +
        `collaborator, the person you're talking to among them, with ${told} It changes as they work, so call ` +
        "this again when you need it current. It's quick."
    );
}

/**
 * What a doc type's `get_editor_state` returns: the document, one of `types`,
 * whose formats `formats` names; and each collaborator by name, with what
 * `told` holds, where they are and what they've selected.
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
        collaborators: z
            .array(
                z.object({
                    name: z.string().optional().describe("The name they go by. Absent for one who has given none."),
                    ...told,
                }),
            )
            .describe("Everyone else editing it, people and agents. Empty when you're on your own."),
    });
}

/**
 * The editor state of the document `session` holds, one of `types`: the
 * document, as the session and the host know it, and each collaborator by
 * name, with what `tell` tells of them from their selection and their pointer,
 * either absent where they haven't shared it.
 */
export function editorState<const Type extends UDocType, Told extends object>(
    session: WasmSession,
    types: readonly Type[],
    { fileName }: ToolContext,
    tell: (selection: UDocSelection | undefined, pointer: Pointer | undefined) => Told,
): { document: { type: Type; format?: string; fileName?: string }; collaborators: ({ name?: string } & Told)[] } {
    const docType = session.docType();
    const type = types.find((candidate) => candidate === docType);
    if (type === undefined) throw new Error(`The document isn't a ${types.join(" or ")}.`);
    const format = session.sourceFormat();
    const selections = new Map(session.peerSelections().map(({ peer, selection }) => [peer.id, selection]));
    const pointers = new Map(session.peerPointers(VIEWER).map(({ peer, pointer }) => [peer.id, pointer]));
    return {
        document: {
            type,
            ...(format !== undefined ? { format } : {}),
            ...(fileName !== undefined ? { fileName } : {}),
        },
        collaborators: session.peers().map((peer) => ({
            ...(peer.name !== null ? { name: peer.name } : {}),
            ...tell(selections.get(peer.id), pointers.get(peer.id)),
        })),
    };
}
