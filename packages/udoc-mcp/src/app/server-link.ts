// The view's calls to its server, through what it's in.

import { VIEW_TOOLS } from "../protocol.ts";
import type { ViewBytes, ViewChanges, ViewOpened, ViewPage, ViewSaved, ViewStamp } from "../protocol.ts";
import type { Host } from "./host.ts";

/** How many calls carry the rest of some bytes at once. */
const AT_ONCE = 4;

export class ServerLink {
    readonly #host: Pick<Host, "call">;
    readonly #stamp: ViewStamp | undefined;

    /** Calls through `host` about the document `stamp` names, or with none, a tab's own. */
    constructor(host: Pick<Host, "call">, stamp?: ViewStamp) {
        this.#host = host;
        this.#stamp = stamp && { document: stamp.document, view: stamp.view };
    }

    /** The document: where to join it, or `packed`, whole, for a view that can't. */
    open(packed = false): Promise<ViewOpened> {
        return this.#call(VIEW_TOOLS.open, { ...this.#stamp, packed });
    }

    /** Save the document to its file, over one something else has changed since only with `overwrite`. */
    save(overwrite: boolean): Promise<ViewSaved> {
        return this.#call(VIEW_TOOLS.save, { ...this.#stamp, overwrite });
    }

    /** What has changed since the state `change`, once something has, or after a while. */
    changes(change: number, held?: Uint8Array): Promise<ViewChanges> {
        return this.#call(VIEW_TOOLS.changes, {
            ...this.#stamp,
            change,
            ...(held ? { held: base64(held) } : {}),
        });
    }

    page(page: number): Promise<ViewPage> {
        return this.#call(VIEW_TOOLS.page, { ...this.#stamp, page });
    }

    /** All the bytes `sent` is the first of, telling `onProgress` how much of them is here as it comes. */
    async bytes({ size, data, id }: ViewBytes, onProgress?: (fraction: number) => void): Promise<Uint8Array> {
        const first = fromBase64(data);
        if (id === undefined) return first;
        const bytes = new Uint8Array(size);
        bytes.set(first);
        let here = first.length;
        let next = first.length;
        const take = async (): Promise<void> => {
            while (next < size) {
                const offset = next;
                next += first.length;
                const more = await this.#call<{ data: string }>(VIEW_TOOLS.bytes, { id, offset });
                const chunk = fromBase64(more.data);
                bytes.set(chunk, offset);
                here += chunk.length;
                onProgress?.(here / size);
            }
        };
        await Promise.all(Array.from({ length: AT_ONCE }, take));
        return bytes;
    }

    async #call<Answer>(name: string, input: Record<string, unknown>): Promise<Answer> {
        return (await this.#host.call(name, input)) as Answer;
    }
}

export function fromBase64(data: string): Uint8Array {
    const characters = atob(data);
    const bytes = new Uint8Array(characters.length);
    for (let i = 0; i < characters.length; i++) bytes[i] = characters.charCodeAt(i);
    return bytes;
}

export function base64(bytes: Uint8Array): string {
    let characters = "";
    for (const byte of bytes) characters += String.fromCharCode(byte);
    return btoa(characters);
}
