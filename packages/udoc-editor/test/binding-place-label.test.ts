/**
 * What a binding place's binding bar says: its kind, as the Automation tab
 * names it, and what it binds as its tag writes it, untranslated, as the
 * engine's prompt for an empty binding place says it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { bindingPlaceLabel } from "../src/binding-place-label.ts";
import { en } from "../src/i18n/en.ts";
import type { EditMessages } from "../src/i18n/messages.ts";
import { zhCN } from "../src/i18n/zh-CN.ts";

/** An I18n's `t` over the messages of one pack. */
function translating(pack: EditMessages) {
    return { t: (key: unknown) => pack[key as keyof EditMessages] };
}

test("a binding bar names the kind, then the binding as its tag writes it", () => {
    const i18n = translating(en);
    assert.equal(bindingPlaceLabel({ variable: { path: "customer.name" } }, i18n), "Variable · customer.name");
    assert.equal(
        bindingPlaceLabel({ repeat: { item: "fund", path: "funds", join: ", " } }, i18n),
        "Repeat · fund in funds",
    );
    assert.equal(bindingPlaceLabel({ condition: { not: false, path: "vip" } }, i18n), "Condition · vip");
    assert.equal(bindingPlaceLabel({ condition: { not: true, path: "closed" } }, i18n), "Condition · not closed");
    assert.equal(bindingPlaceLabel({ choice: { path: "fund.rating" } }, i18n), "Choice · fund.rating");
    assert.equal(bindingPlaceLabel({ option: { values: ["medium", "high"] } }, i18n), 'Option · "medium" "high"');
    assert.equal(bindingPlaceLabel({ otherwise: {} }, i18n), "Otherwise");
});

test("the kind is translated, and what it binds is not", () => {
    const i18n = translating(zhCN);
    assert.equal(bindingPlaceLabel({ condition: { not: true, path: "closed" } }, i18n), "条件 · not closed");
    assert.equal(bindingPlaceLabel({ repeat: { item: "fund", path: "funds" } }, i18n), "重复 · fund in funds");
});
