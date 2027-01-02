/**
 * In forced colors (Windows' high contrast mode) the browser drops our fills, shadows and
 * colors, so a control that shows its state by one alone needs a rule there too. This reads
 * both stylesheets, udoc-ui's and the editor's, for a state that has no such rule.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const QUERY = "@media (forced-colors: active)";

interface Rule {
    selector: string;
    /** What it applies to: of each of its selectors the last part, `:is()` taken apart. */
    subjects: string[];
    body: string;
}

/** A stylesheet's rules, with those for forced colors apart. */
function rulesOf(path: string): { usual: Rule[]; forced: Rule[] } {
    const source = readFileSync(new URL(path, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const [usual, block, ...more] = source.split(QUERY);
    assert.ok(block !== undefined && more.length === 0, `${path} has one block for forced colors`);
    // A rule after it would pass for one of its own here, and outweigh them in the browser.
    const depth = [...block.matchAll(/[{}]/g)];
    let open = 0;
    const end = depth.find(([brace]) => (open += brace === "{" ? 1 : -1) === 0)!.index;
    assert.equal(block.slice(end + 1).trim(), "`;", `${path} ends with that block`);
    return { usual: parse(usual!), forced: parse(block.slice(block.indexOf("{") + 1, end)) };
}

function parse(css: string): Rule[] {
    return [...css.matchAll(/([^{};`]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
        selector: selector!,
        subjects: selector!
            .replace(/:not\([^)]*\)/g, "")
            .replace(/:(is|where|has)\(|\)/g, ",")
            .split(",")
            .map(
                (part) =>
                    part
                        .trim()
                        .split(/[\s>+~]+/)
                        .at(-1)!,
            )
            .filter((part) => part.startsWith(".udoc-") && part !== ".udoc-ui-root"),
        body: body!,
    }));
}

/** A state that lasts, in a class or an attribute: `.udoc-btn--selected`, a switch `:checked`. */
const LASTING =
    /\.udoc-[\w-]+?(--(selected|current|active|lit|checked)(?![\w-])|(?=\[aria-(checked|pressed|selected)="true"\])|(?=:checked))/g;

function statesOf(rules: Rule[]): Set<string> {
    return new Set(rules.flatMap(({ selector }) => selector.match(LASTING) ?? []));
}

/** The states that need no rule of their own there, by what shows them. */
const SHOWN_OTHERWISE: Record<string, string[]> = {
    "a line around it, in outline": [
        ".udoc-paintpanel__cell--selected",
        ".udoc-format__stop--selected",
        ".udoc-format__tile",
    ],
    "a mark on the document, an SVG's": [
        ".udoc-search-highlight--active",
        ".udoc-thumbnail-binding-bracket--current",
        ".udoc-binding-place-bracket--current",
        ".udoc-motion-path--selected",
    ],
    "its buttons, which are filled": [".udoc-split--selected"],
    "its switch, or the rule of one it is a smaller one of": [
        ".udoc-toolbar__menu-item--checked",
        ".udoc-data-panel__switch",
    ],
    "the pointer or the focus, which it stands for": [".udoc-menu__item--active", ".udoc-ui__gantt-splitter--active"],
};

const PATHS = ["../../src/app/styles.ts", "../../../udoc-editor/src/styles.ts"];

test("what is listed as shown otherwise is still a state", () => {
    const states = new Set(PATHS.flatMap((path) => [...statesOf(rulesOf(path).usual)]));
    assert.deepEqual(
        Object.values(SHOWN_OTHERWISE)
            .flat()
            .filter((state) => !states.has(state)),
        [],
    );
});

for (const path of PATHS) {
    const { usual, forced } = rulesOf(path);

    test(`each state ${path} draws shows in forced colors`, () => {
        const covered = new Set(
            forced.flatMap(({ subjects }) => subjects).flatMap((part) => part.match(/\.udoc-[\w-]+/g)),
        );
        const otherwise = Object.values(SHOWN_OTHERWISE).flat();
        const states = [...statesOf(usual)];
        assert.ok(states.length > 0);
        assert.deepEqual(
            states.filter((state) => !covered.has(state) && !otherwise.includes(state)),
            [],
        );
    });

    test(`what ${path} letters in on-primary keeps its fill behind the text`, () => {
        const unadjusted = new Set(
            forced.filter(({ body }) => /forced-color-adjust:\s*none/.test(body)).flatMap(({ subjects }) => subjects),
        );
        const lettered = usual
            .filter(({ body }) => /(^|[\s;])color:\s*var\(--udoc-color-on-primary\)/.test(body))
            .flatMap(({ subjects }) => subjects);
        assert.ok(lettered.length > 0);
        assert.deepEqual(
            // A class is covered by the one it modifies too.
            lettered.filter((name) => !unadjusted.has(name) && !unadjusted.has(name.replace(/--.*/, ""))),
            [],
        );
    });
}
