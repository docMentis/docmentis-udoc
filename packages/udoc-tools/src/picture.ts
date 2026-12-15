import type { PaintBlipFill, ShapePicture, StagedImage, WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";
import * as z from "zod";

import { ToolError } from "./error.ts";
import type { ToolContext } from "./tool.ts";

/** A picture as a tool takes it: a file the host reads, or its bytes. */
export const picture = z
    .union([
        z.strictObject({
            path: z
                .string()
                .min(1)
                .describe(
                    "The path of the picture's file, where the app you're in reads files, as an MCP server does.",
                ),
        }),
        z.strictObject({
            data: z.string().min(1).describe("The picture's bytes, in base64."),
            mimeType: z
                .string()
                .optional()
                .describe("Its type, such as `image/png`. Absent to tell it from the bytes."),
        }),
    ])
    .describe("The picture: `{ path }`, a file's, which spares you its bytes, or `{ data }`, its bytes in base64.");

/** A picture as a tool's input gives it. */
export type Picture = z.output<typeof picture>;

/** The codes of the `ToolError`s a picture rejects with. */
export const PICTURE_ERRORS = ["no_file", "bad_picture"] as const;

/** The pictures an Office document takes, as a description says them. */
export const OFFICE_PICTURES = "a PNG, a JPEG, a GIF, an SVG, a TIFF, a BMP, a WebP, an EMF or a WMF";

/** The pictures a PDF takes, as a description says them: its images are pixels alone. */
export const PDF_PICTURES = "a PNG, a JPEG, a GIF, a TIFF, a BMP or a WebP";

/** A picture's file, read: its bytes, and its type, empty to tell it from them. */
export interface PictureFile {
    readonly bytes: Uint8Array;
    readonly mimeType: string;
}

/**
 * `given`'s file: the one `context` reads at its path, or the bytes it gives.
 * Rejects with a `no_file` `ToolError` where the host reads no files, or not
 * that one, and a `bad_picture` one for bytes that aren't base64.
 *
 * A tool reads it first, then finds where it goes and edits with no wait
 * between, so no one else's edit comes in the middle.
 */
export async function pictureFile(context: ToolContext, given: Picture): Promise<PictureFile> {
    if ("data" in given) return { bytes: bytesOf(given.data), mimeType: given.mimeType ?? "" };
    if (!context.readFile) {
        throw new ToolError("no_file", "Files can't be read here: give the picture's bytes, `{ data }`, in base64.");
    }
    try {
        return { bytes: await context.readFile(given.path), mimeType: "" };
    } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        throw new ToolError("no_file", `The file ${given.path} can't be read: ${why}`);
    }
}

/** `data`, base64, as bytes. Rejects with a `bad_picture` `ToolError` where it isn't. */
function bytesOf(data: string): Uint8Array {
    let binary: string;
    try {
        binary = atob(data);
    } catch {
        throw new ToolError(
            "bad_picture",
            "`data` isn't base64: give the picture's bytes alone, with no `data:` before.",
        );
    }
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/**
 * `file`'s image staged in the document `session` holds: the next edit, which
 * names it, brings it in. Rejects with a `bad_picture` `ToolError` for a file
 * the engine reads no picture from, `taken` being those the document takes.
 */
export function staged(session: WasmSession, { bytes, mimeType }: PictureFile, taken = OFFICE_PICTURES): StagedImage {
    try {
        return session.stageImage(bytes, mimeType);
    } catch (thrown) {
        const error = UDocError.from(thrown);
        if (!UNREADABLE.has(error.code)) throw error;
        throw new ToolError("bad_picture", `That can't be read as a picture to put here, ${taken}: ${error.message}.`);
    }
}

/** What the engine says of bytes it reads no picture from. */
const UNREADABLE: ReadonlySet<string> = new Set(["unsupported", "malformed", "io"]);

/** How big something is, in points. */
export interface Size {
    readonly width: number;
    readonly height: number;
}

/** The sides a tool's input gives a picture, in points, each `most` at most. */
export function pictureSides(most: number) {
    const side = z.number().positive().max(most).optional();
    return {
        width: side.describe(
            "Its width, in points. Given without `height`, the height follows in the picture's proportions.",
        ),
        height: side.describe(
            "Its height, in points. Given without `width`, the width follows in the picture's proportions.",
        ),
    };
}

/**
 * How big a picture whose own size is `own` goes in: as the sides `given`
 * say, one side's other in its proportions; with neither, its own size,
 * scaled down to fit `room`. A picture that says no size of its own is taken
 * as a square half as wide as the room's narrower side.
 */
export function pictureSize(
    own: Size,
    room: Size,
    given: { readonly width?: number | undefined; readonly height?: number | undefined } = {},
): Size {
    const half = Math.min(room.width, room.height) / 2;
    const { width, height } = own.width > 0 && own.height > 0 ? own : { width: half, height: half };
    if (given.width !== undefined) {
        return { width: given.width, height: given.height ?? (given.width * height) / width };
    }
    if (given.height !== undefined) return { width: (given.height * width) / height, height: given.height };
    const scale = Math.min(room.width / width, room.height / height, 1);
    return { width: width * scale, height: height * scale };
}

/** The staged image `id`, stretched over what it fills. */
export function imageFill(id: string): PaintBlipFill {
    return {
        blip: { source: { embed: id }, effects: [] },
        sourceRect: null,
        mode: { stretch: { fillRect: { left: 0, top: 0, right: 0, bottom: 0 } } },
        dpi: null,
        rotateWithShape: true,
    };
}

/**
 * The picture shape `id` showing the staged image `image`, whole, in the box
 * `box`, as Insert Picture makes one: no outline, `alt` its alternative text.
 */
export function pictureShape(
    id: string,
    image: string,
    box: Size & { readonly x: number; readonly y: number },
    alt: string | undefined,
): ShapePicture {
    return {
        id,
        nonVisual: { name: "Picture", description: alt ?? null, title: null, hidden: false, placeholder: null },
        blipFill: imageFill(image),
        properties: {
            transform: {
                offset: { x: box.x, y: box.y },
                extents: { width: box.width, height: box.height },
                rotation: 0,
                flipH: false,
                flipV: false,
            },
            geometry: { preset: { preset: "rect", adjustValues: [] } },
            fill: null,
            line: null,
            effects: null,
            scene3d: null,
            shape3d: null,
        },
    };
}

/** A picture's alternative text, as a tool inserting one takes it. */
export const alt = z
    .string()
    .min(1)
    .optional()
    .describe("Its alternative text: what it shows, in a sentence, for someone who can't see it. Absent for none.");
