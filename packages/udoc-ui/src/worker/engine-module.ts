// The engine's binary, compiled once for the page. Every worker udoc-ui starts
// — a viewer's or an editor's render worker, a local collaboration service's —
// runs an engine of its own, its own instance and memory, but all of them on
// one compiled module: the page fetches and compiles the binary the first time
// a worker needs it, and posts the module to each in its `init`. So a viewer
// started on a page that has one already, one that replaces another, or
// Co-edit's editors beside their service fetch nothing and compile nothing.
// Where the browser's cache can't keep the binary — a private window's, held
// in memory, takes nothing that large — each would download it again.
//
// The module is kept while a worker runs on it, and for a while after the last
// one is gone, for a host that replaces one viewer with another, as a demo
// switching documents does, to find it still there.

import { UDocError } from "@docmentis/udoc-wasm/error";

/** How long a module no worker holds is kept for the next one, in ms. */
const KEEP_UNHELD_MS = 60_000;

/** A binary compiled or compiling, and the workers holding it. */
interface Entry {
    module: Promise<WebAssembly.Module>;
    holds: number;
    /** The timer that drops the module, while no worker holds it. */
    unheld: ReturnType<typeof setTimeout> | undefined;
}

/** The binaries compiled in this page, by URL. */
const entries = new Map<string, Entry>();

/** A hold on the binary at a URL, compiled: from {@link holdEngine}. */
export interface EngineHold {
    /** The binary, compiled. Rejects with a {@link UDocError} when it can't be fetched or compiled. */
    readonly module: Promise<WebAssembly.Module>;
    /** Let the module go: the worker it was posted to has stopped, or never took it. Called again, does nothing. */
    release(): void;
}

/**
 * The binary at `url`, compiled once for the page, held until the hold is
 * released. A binary that fails to load isn't kept, so the next hold on its URL
 * tries it again.
 */
export function holdEngine(url: string): EngineHold {
    let entry = entries.get(url);
    if (!entry) {
        const created: Entry = { module: compile(url), holds: 0, unheld: undefined };
        created.module.catch(() => forget(url, created));
        entries.set(url, created);
        entry = created;
    }
    const held = entry;
    clearTimeout(held.unheld);
    held.unheld = undefined;
    held.holds++;
    let released = false;
    return {
        module: held.module,
        release() {
            if (released) return;
            released = true;
            if (--held.holds > 0 || entries.get(url) !== held) return;
            held.unheld = setTimeout(() => forget(url, held), KEEP_UNHELD_MS);
        },
    };
}

/** Drop `entry`, the binary at `url`, unless another has taken its place. */
function forget(url: string, entry: Entry): void {
    clearTimeout(entry.unheld);
    if (entries.get(url) === entry) entries.delete(url);
}

/**
 * Fetch and compile the binary at `url`. It's compiled as it arrives when it's
 * served as `application/wasm`, which streaming compilation insists on, and
 * whole once it has arrived when it isn't, as the engine's glue would.
 */
async function compile(url: string): Promise<WebAssembly.Module> {
    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`failed to fetch Wasm: ${response.status} ${response.statusText} fetching '${url}'`);
        }
        const type = response.headers.get("Content-Type")?.trim().toLowerCase();
        if (type === "application/wasm" && typeof WebAssembly.compileStreaming === "function") {
            return await WebAssembly.compileStreaming(response);
        }
        return await WebAssembly.compile(await response.arrayBuffer());
    } catch (error) {
        throw UDocError.from(error);
    }
}
