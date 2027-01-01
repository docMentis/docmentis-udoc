/**
 * Why a PDF refused a paste, in a line over the page until the user does
 * something else. On stand-in elements, as this suite has no DOM.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { UDocError } from "@docmentis/udoc-ui";
import type { UDocFragment } from "@docmentis/udoc-wasm";

import { createPasteRefusal, pasteRefused } from "../src/components/PasteRefusal.ts";
import { en } from "../src/i18n/en.ts";
import type { I18n } from "../src/i18n/index.ts";

/** An element with only what the line uses of one. */
class StandIn extends EventTarget {
    className = "";
    hidden = false;
    textContent = "";
    children: StandIn[] = [];
    readonly attributes = new Map<string, string>();
    parent: StandIn | null = null;
    append(child: StandIn): void {
        child.parent = this;
        this.children.push(child);
    }
    querySelector(): null {
        return null;
    }
    remove(): void {
        if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this);
    }
    setAttribute(name: string, value: string): void {
        this.attributes.set(name, value);
    }
}

(globalThis as { document?: unknown }).document = { createElement: () => new StandIn() };

const i18n = { t: (key: "paste.refused") => en[key] } as unknown as I18n;

/** The line over a page, and the UI it stands in. */
function overPage() {
    const root = new StandIn();
    const refusal = createPasteRefusal(root as unknown as HTMLElement, i18n);
    return { root, refusal, line: root.children[0]! };
}

test("only a PDF's refusal is one the line speaks of", () => {
    const pages = { portable: { source: "5", content: { pages: {} } } } as unknown as UDocFragment;
    const slides = { presentation: {} } as unknown as UDocFragment;
    const refused = new UDocError("refused", "only the document it was copied from holds");
    assert.equal(pasteRefused(pages, refused), true);
    assert.equal(pasteRefused(pages, new UDocError("malformed", "page 1")), false);
    assert.equal(pasteRefused(pages, new Error("refused")), false);
    assert.equal(pasteRefused(slides, refused), false);
});

test("the line is an alert, empty until a paste is refused", () => {
    const { refusal, line } = overPage();
    assert.equal(line.attributes.get("role"), "alert");
    assert.deepEqual([line.hidden, line.textContent], [true, ""]);
    refusal.show();
    assert.deepEqual([line.hidden, line.textContent], [false, en["paste.refused"]]);
});

test("the next press or key takes the line away", () => {
    const { root, refusal, line } = overPage();
    for (const type of ["pointerdown", "keydown"]) {
        refusal.show();
        root.dispatchEvent(new Event(type));
        assert.deepEqual([line.hidden, line.textContent], [true, ""], type);
    }
});

test("the line leaves with edit mode's clipboard", () => {
    const { root, refusal } = overPage();
    refusal.destroy();
    assert.deepEqual(root.children, []);
});
