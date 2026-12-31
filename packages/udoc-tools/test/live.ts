/**
 * Sessions on the real engine for the live tests, each with one of the demo's
 * sample documents open: those the end-to-end suites open too.
 *
 * Off by default, as udoc-node's live tests are, because a session can't start
 * offline: without a license the engine asks docMentis for a permit, which
 * spends one and reports the open. `UDOC_LIVE_ENGINE=1 npm test -w
 * @docmentis/udoc-tools` runs them; `UDOC_LICENSE` and `UDOC_DOMAIN`, when set,
 * license them instead. With neither, they declare the domain the end-to-end
 * suites do (scripts/e2e-identity.mjs), so that usage can leave them out.
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

import { initSync, officeCompatibleFontsAt, startSession } from "@docmentis/udoc-wasm";
import type { WasmSession } from "@docmentis/udoc-wasm";
import { bundledFontUrls, bundledWasmUrl } from "@docmentis/udoc-wasm/meta-url";

/** A live test's options: skipped unless `UDOC_LIVE_ENGINE` is set. */
export const live = { skip: !process.env["UDOC_LIVE_ENGINE"] && "set UDOC_LIVE_ENGINE=1 to start a real session" };

/** The engine, loaded by the first session, and its office-compatible fonts. */
let fonts: Promise<Buffer[]> | undefined;

/**
 * Runs `use` on a session with the demo's sample `file` open, such as
 * `pptx/james-webb-space-telescope.pptx`, and frees the session after.
 */
export async function withSample(file: string, use: (session: WasmSession) => Promise<void>): Promise<void> {
    await withFile(new URL(`../../udoc-demo/public/${file}`, import.meta.url), use);
}

/**
 * Where the sibling test-case checkout keeps case `path`, such as
 * `pdf/acro_form_fields/document.pdf`: undefined where it isn't checked out.
 */
export function testCase(path: string): URL | undefined {
    const url = new URL(`../../../../docmentis-udoc-test-cases/cases/${path}`, import.meta.url);
    return existsSync(url) ? url : undefined;
}

/** A live test's options for one that opens test case `path`: skipped where it isn't checked out, too. */
export function liveCase(path: string): { skip: string | false } {
    return { skip: live.skip || (!testCase(path) && `the test case ${path} isn't checked out`) };
}

/** Runs `use` on a session with test case `path` open, as `withSample` does a sample. */
export async function withCase(path: string, use: (session: WasmSession) => Promise<void>): Promise<void> {
    const url = testCase(path);
    if (!url) throw new Error(`The test case ${path} isn't checked out.`);
    await withFile(url, use);
}

/** Runs `use` on a session with the file at `url` open, and frees the session after. */
async function withFile(url: URL, use: (session: WasmSession) => Promise<void>): Promise<void> {
    fonts ??= readFile(new URL(bundledWasmUrl)).then((module) => {
        initSync({ module });
        return Promise.all(officeCompatibleFontsAt(bundledFontUrls).map((font) => readFile(new URL(font.url))));
    });
    const fontBytes = await fonts;
    const license = process.env["UDOC_LICENSE"];
    const domain = process.env["UDOC_DOMAIN"] || (license ? undefined : "e2e.docmentis.test");
    const session = await startSession(
        {
            wrapper: "udoc-tools-test",
            ...(license ? { license, disableTelemetry: true } : {}),
            ...(domain ? { domain } : {}),
        },
        bundledFontUrls,
        [],
    );
    try {
        for (const bytes of fontBytes) session.registerLocalFont(bytes);
        const bytes = await readFile(url);
        session.open(bytes, { format: null, delimiter: null });
        await use(session);
    } finally {
        session.free();
    }
}
