/** Which paper the print dialog opens on: the one printers hold where the browser's language is read. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { paperOf } from "../../src/app/print.ts";

test("a schedule's print opens on the reader's paper", () => {
    for (const locale of ["en", "en-US", "fr-CA", "es-MX"]) assert.equal(paperOf(locale), "letter", locale);
    for (const locale of ["en-GB", "de", "es", "ja", "zh-Hans"]) assert.equal(paperOf(locale), "a4", locale);
});
