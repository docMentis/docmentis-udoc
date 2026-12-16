// Importing a document: a file opened once, which mints the document's ids,
// and kept as the udoc package every later session opens, a server's, an
// editor's or an agent's alike, each loading of it what it needs.

import { randomUUID } from "node:crypto";

import type { FileFormat, UDocSession } from "@docmentis/udoc-node";

import type { Engine } from "./engine.ts";
import { HttpFailure, failureOf } from "./http.ts";
import type { DocumentStore, KeptDocument } from "./store.ts";

/** Options for {@link importDocument}, which says what each is for where it isn't given. */
export interface ImportOptions {
    /** The file's format, for bytes detection gets wrong. Absent, it's detected. */
    format?: FileFormat;
    /** The character a CSV's fields are split by. Absent, the one that splits the first records alike. */
    delimiter?: string;
    /** The password, for a file that needs one. It isn't kept, and the document opens without it from then on. */
    password?: string;
}

/**
 * Import the file `bytes` and keep it in `store`, with its branch `main` and
 * its version `v0`; resolves with its id. A udoc package is refused: it is a
 * document already imported, not one to import.
 */
export async function importDocument(
    { udoc, store }: { udoc: Pick<Engine, "open">; store: DocumentStore },
    bytes: Uint8Array,
    options: ImportOptions = {},
): Promise<string> {
    const session = await openFile(udoc, bytes, options);
    const id = randomUUID();
    try {
        await store.put(id, await keptDocumentOf(session, bytes));
    } finally {
        // Opened from the file's bytes, it could load no opaque part an edit
        // adds to the document, so a session over what is kept is opened when
        // one is needed (docs/design/core-editor-opaque-part.md).
        await session.close();
    }
    return id;
}

/** Open the file `bytes`, the one open that mints the document's ids, unlocked if it needs a password. */
async function openFile(
    udoc: Pick<Engine, "open">,
    bytes: Uint8Array,
    { format, delimiter, password }: ImportOptions,
): Promise<UDocSession> {
    const session = await udoc.open(bytes, {
        ...(format !== undefined && { format }),
        ...(delimiter !== undefined && { delimiter }),
    });
    // A package's ids were minted by whatever imported it, and it has no
    // original to keep: it is a document already imported, not one to import.
    if (session.fromPackage) {
        await session.close();
        throw new HttpFailure(422, "cannotImportPackage", "a udoc package is not a document to import");
    }
    if (session.needsPassword) {
        const refusal = await unlock(session, password);
        if (refusal) {
            await session.close();
            throw refusal;
        }
    }
    return session;
}

/**
 * What is kept of `session`'s document, just imported from `bytes`: the file
 * itself, and its first checkpoint, `v0`, a flat baseline.
 */
async function keptDocumentOf(session: UDocSession, bytes: Uint8Array): Promise<KeptDocument> {
    // Imported from a file, not opened from a package, so the format is known.
    const original = { bytes, format: session.sourceFormat! };
    return { original, checkpoint: await session.saveToPackage() };
}

/** Why `session`, a file that needs a password, doesn't open with `password`; null once it does. */
async function unlock(session: UDocSession, password: string | undefined): Promise<HttpFailure | null> {
    if (password === undefined) return new HttpFailure(422, "passwordRequired", "the document needs a password");
    try {
        if (await session.authenticate(password)) return null;
        return new HttpFailure(422, "incorrectPassword", "the password sent doesn't open the document");
    } catch (error) {
        return failureOf(error);
    }
}
