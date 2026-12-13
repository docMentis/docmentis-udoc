import type { UDocFragment, UDocSelection, WasmSession } from "@docmentis/udoc-wasm";
import * as z from "zod";

import { ToolError } from "./error.ts";
import { VIEWER } from "./search.ts";
import { cut, excerpt } from "./selection.ts";

/**
 * The tools' own clipboard: what `copy_of` last copied in each session, for
 * its `paste_at`. Not the person's system clipboard, which the tools can't
 * reach, so it holds what the agent copied alone, and lasts as long as the
 * session. Copying and pasting go through the engine's own copy and paste,
 * given what to copy and where to paste rather than reading the selection,
 * which neither moves.
 */
const clipboards = new WeakMap<WasmSession, UDocFragment>();

/** The codes of the `ToolError`s copying rejects with, beside those of finding what to copy. */
export const COPY_ERRORS = ["bad_input", "nothing_copied"] as const;

/** The codes of the `ToolError`s pasting rejects with, beside those of finding where to paste. */
export const PASTE_ERRORS = ["bad_input", "empty_clipboard", "not_pasted", "layout_not_ready"] as const;

/** What `copy_of` answers: the text of what it copied. */
export const copiedOutput = z.object({
    text: z.string().describe(`The text of what's copied, ${excerpt}. Empty for what holds none, such as a picture.`),
});

/** What a copy's description says of the clipboard. */
export const CLIPBOARD =
    "It goes on your own clipboard, which paste_at pastes from: not the person's, which you can't reach. Each " +
    "copy takes the place of the one before. Neither copy_of nor paste_at moves the selection.";

/**
 * The one of `input`'s fields `names` lists that it gives, with what it gives
 * for it. Rejects with a `bad_input` `ToolError` for none, or more than one.
 */
export function oneOf<Name extends string>(input: object, names: readonly Name[], what: string): [Name, unknown] {
    const given = input as Record<string, unknown>;
    const named = names.filter((name) => given[name] !== undefined);
    if (named.length !== 1) {
        const listed = names.map((name) => `\`${name}\``).join(", ");
        throw new ToolError("bad_input", `Give one of ${listed}: ${what}.`);
    }
    const [name] = named as [Name];
    return [name, given[name]];
}

/**
 * Copies what `selection` selects to the session's clipboard, as the editor's
 * Copy would with it selected, and gives back its text. Rejects with a
 * `nothing_copied` `ToolError` where it selects nothing that copies.
 */
export function copyTo(session: WasmSession, selection: UDocSelection): z.output<typeof copiedOutput> {
    const fragment = session.copyOf(selection);
    if (!fragment) throw new ToolError("nothing_copied", "Nothing there copies: it's empty.");
    clipboards.set(session, fragment);
    return { text: cut(session.plainText(fragment)) };
}

/**
 * Pastes the session's clipboard where `target` selects, as the editor's
 * Paste would with it selected, as one step to undo, and gives back what the
 * paste left selected: what it pasted, or the caret after pasted text. The
 * selection stays where it was. Rejects with an `empty_clipboard`
 * `ToolError` where nothing's been copied, and a `not_pasted` one where what
 * was copied doesn't paste there, `fits` saying where it does.
 */
export function pasteFrom(session: WasmSession, target: UDocSelection, fits: string): UDocSelection {
    const fragment = clipboards.get(session);
    if (!fragment) throw new ToolError("empty_clipboard", "Nothing's been copied yet: call copy_of first.");
    const pasted = session.pasteAt(VIEWER, target, fragment);
    if (!pasted) throw new ToolError("not_pasted", `What was copied doesn't paste there: ${fits}`);
    return pasted;
}
