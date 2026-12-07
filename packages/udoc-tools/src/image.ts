import * as z from "zod";

import type { ToolImage } from "./content.ts";

/** A PNG a tool gives back, as `toolContent` hands it to a model. */
export const pngOutput = z
    .object({
        type: z.literal("image"),
        mimeType: z.literal("image/png"),
        data: z.string().describe("The PNG's bytes, in base64."),
    })
    .describe("A picture, given to you to see.");

/** `bytes`, a PNG, as a tool gives one back. */
export function png(bytes: Uint8Array): ToolImage & z.infer<typeof pngOutput> {
    // In pieces, as one call can take only so many arguments.
    let binary = "";
    for (let at = 0; at < bytes.length; at += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
    }
    return { type: "image", mimeType: "image/png", data: btoa(binary) };
}
