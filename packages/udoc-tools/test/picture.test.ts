/**
 * A picture as the tools take one: the host's file at its path, or bytes in
 * base64, each refusal saying what to give instead; its image staged, with
 * what the engine can't read refused as the tool's own failure and any other
 * failure as it is; and how big it goes in, as told or scaled down to fit.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { WasmSession } from "@docmentis/udoc-wasm";
import { UDocError } from "@docmentis/udoc-wasm/error";

import { ToolError } from "../src/error.ts";
import { PDF_PICTURES, picture, pictureFile, pictureSize, staged } from "../src/picture.ts";
import { READING } from "./pictures.ts";

/** That `error` is a `ToolError` of `code` whose message matches `message`. */
function refusal(code: string, message: RegExp) {
    return (error: unknown) => {
        assert.ok(error instanceof ToolError, String(error));
        assert.equal(error.code, code);
        assert.match(error.message, message);
        return true;
    };
}

test("a picture is a path or bytes, and not both", () => {
    assert.ok(picture.safeParse({ path: "~/logo.png" }).success);
    assert.ok(picture.safeParse({ data: "UE5H" }).success);
    assert.ok(picture.safeParse({ data: "UE5H", mimeType: "image/png" }).success);
    for (const given of [{}, { path: "" }, { path: "a.png", data: "UE5H" }, "a.png"]) {
        assert.ok(!picture.safeParse(given).success, JSON.stringify(given));
    }
});

test("a picture's bytes come from the host's file, or from base64", async () => {
    const asked: string[] = [];
    const context = {
        readFile: async (path: string) => {
            asked.push(path);
            return new Uint8Array([1, 2]);
        },
    };
    const read = await pictureFile(context, { path: "~/logo.png" });
    assert.deepEqual(read, { bytes: new Uint8Array([1, 2]), mimeType: "" });
    assert.deepEqual(asked, ["~/logo.png"], "the path goes to the host as the agent gave it");
    const given = { bytes: new Uint8Array([0x50, 0x4e, 0x47]), mimeType: "" };
    assert.deepEqual(await pictureFile({}, { data: "UE5H" }), given);
    assert.deepEqual(await pictureFile({}, { data: "UE5H", mimeType: "image/png" }), {
        ...given,
        mimeType: "image/png",
    });
});

test("a picture that can't be read is refused, saying what to give", async () => {
    await assert.rejects(pictureFile({}, { path: "a.png" }), refusal("no_file", /give the picture's bytes/u));
    await assert.rejects(pictureFile(READING, { path: "a.png" }), refusal("no_file", /a\.png can't be read: no such/u));
    await assert.rejects(
        pictureFile({}, { data: "data:image/png;base64,UE5H" }),
        refusal("bad_picture", /isn't base64.*no `data:` before/u),
    );
});

test("what the engine can't read as a picture is the tool's failure, and any other is as it is", () => {
    const file = { bytes: new Uint8Array(), mimeType: "" };
    const failing = (error: unknown) =>
        ({
            stageImage: () => {
                throw error;
            },
        }) as unknown as WasmSession;
    for (const code of ["unsupported", "malformed"] as const) {
        assert.throws(
            () => staged(failing(new UDocError(code, "undecodable image")), file, PDF_PICTURES),
            refusal("bad_picture", /a PNG, .* or a WebP: undecodable image\./u),
        );
    }
    const refused = new UDocError("notEntitled", "editing needs a license");
    assert.throws(
        () => staged(failing(refused), file),
        (error) => error === refused,
    );
});

test("a picture goes in at its own size, scaled down to fit, or as it's told", () => {
    const room = { width: 400, height: 300 };
    assert.deepEqual(pictureSize({ width: 72, height: 36 }, room), { width: 72, height: 36 });
    assert.deepEqual(pictureSize({ width: 800, height: 400 }, room), { width: 400, height: 200 });
    assert.deepEqual(pictureSize({ width: 300, height: 600 }, room), { width: 150, height: 300 });
    assert.deepEqual(pictureSize({ width: 72, height: 36 }, room, { width: 500 }), { width: 500, height: 250 });
    assert.deepEqual(pictureSize({ width: 72, height: 36 }, room, { height: 18 }), { width: 36, height: 18 });
    assert.deepEqual(pictureSize({ width: 72, height: 36 }, room, { width: 10, height: 10 }), {
        width: 10,
        height: 10,
    });
    assert.deepEqual(pictureSize({ width: 0, height: 0 }, room), { width: 150, height: 150 }, "one with no size");
});
