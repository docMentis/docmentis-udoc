/** Which pack of messages a locale reads, and which language the UI's words are then in. */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";

import { packTagFor, wordsLanguage } from "../../src/app/i18n/language.ts";

const APP = resolve(import.meta.dirname, "../../src/app");
const SHIPPED = readdirSync(join(APP, "i18n"))
    .map((file) => file.replace(/\.ts$/, ""))
    .filter((name) => !["index", "language", "messages"].includes(name));

const languageOf = (locale: string, translations?: object): string | null =>
    wordsLanguage(locale, packTagFor(SHIPPED, locale), translations);

test("a locale reads the pack in its language and script, else English", () => {
    assert.ok(SHIPPED.includes("en"));
    for (const tag of SHIPPED) assert.equal(packTagFor(SHIPPED, tag), tag);
    assert.equal(packTagFor(SHIPPED, "zh-HK"), "zh-TW");
    assert.equal(packTagFor(SHIPPED, "zh"), "zh-CN");
    assert.equal(packTagFor(SHIPPED, "pt-PT"), "pt-BR");
    assert.equal(packTagFor(SHIPPED, "it"), "en");
});

test("the words are in the locale's language, its region too", () => {
    for (const locale of [...SHIPPED, "en-GB", "fr-CA", "pt-PT", "zh", "zh-HK", "de-u-co-phonebk"]) {
        assert.equal(languageOf(locale), locale);
        assert.equal(languageOf(locale, { "toolbar.print": "reworded" }), locale);
    }
});

test("where English stands in, the words are English", () => {
    for (const locale of ["it", "nl-BE", "he", "sr-Latn"]) {
        assert.equal(languageOf(locale), "en", locale);
        assert.equal(languageOf(locale, {}), "en", locale);
    }
});

test("a host's strings over English standing in are in a language we can't tell", () => {
    assert.equal(languageOf("it", { "toolbar.print": "Stampa" }), null);
});

// This suite has no DOM to mount a shell in, so it reads the source.
test("each root names the words' language, and what isn't translated says it is English", () => {
    const source = (path: string): string => readFileSync(join(APP, path), "utf8");
    for (const path of ["shell.ts", "components/LoadingOverlay.ts", "components/SlideShow.ts"])
        assert.match(source(path), /\.lang = i18n\.wordsLanguage\b/, path);
    for (const name of ["DeveloperOptionsModal", "PerfHud", "FormulaBar", "SheetTabs"])
        assert.match(source(`components/${name}.ts`), /\.lang = "en"/, name);
});
