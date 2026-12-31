// The toolbar's Download of a PDF that would lose its signatures by it: asked
// about first. A host's own `download()` rejects instead, and asks as it likes.

import { UDocError } from "@docmentis/udoc-wasm/error";
import type { SaveImpact, SaveSignature } from "@docmentis/udoc-wasm";

import type { DownloadOptions, SaveImpactOptions } from "../base.js";

/** What {@link downloadAsking} works with. */
export interface SignedDownload {
    download(options?: DownloadOptions): Promise<void>;
    saveImpact(options: SaveImpactOptions): Promise<SaveImpact>;
    /** Ask the reader whether to download the PDF without `signatures`. */
    ask(signatures: readonly SaveSignature[]): Promise<boolean>;
}

/**
 * Download the open document, asking the reader first where the file would be
 * left without its signatures, and downloading nothing where they don't agree.
 */
export async function downloadAsking({ download, saveImpact, ask }: SignedDownload): Promise<void> {
    try {
        await download();
    } catch (error) {
        if (UDocError.from(error).code !== "signaturesWouldBreak") throw error;
        // By "rewrite", which leaves all of them out, as the save refused does:
        // where a server made it, the strategy it chose isn't known here.
        const { brokenSignatures } = await saveImpact({ strategy: "rewrite" });
        if (await ask(brokenSignatures)) await download({ breakSignatures: true });
    }
}
