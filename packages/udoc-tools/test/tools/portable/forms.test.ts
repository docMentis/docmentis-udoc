/**
 * A PDF's form, live on the test cases' form of every kind of field: its
 * fields listed; a text field, a check box and a choice filled, read back as
 * filled, and values a field doesn't take refused; a field's settings and
 * items changed; then each undone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { callTool } from "../../../src/call.ts";
import { ToolError } from "../../../src/error.ts";
import { liveCase, withCase } from "../../live.ts";

const FORM = "pdf/acro_form_fields/document.pdf";

test(
    "live: a form's fields listed, filled, refused what they don't take, changed, then undone",
    liveCase(FORM),
    async () => {
        await withCase(FORM, async (session) => {
            const { fields } = await callTool(session, "list_form_fields", {});
            const named = (name: string) => fields.find((field) => field.name === name)!;
            const [size0, check1, combo0, list1] = [named("size0"), named("check1"), named("combo0"), named("list1")];
            assert.deepEqual([size0.kind, size0.value, size0.page], ["text", "Value", 1]);
            assert.deepEqual([check1.kind, check1.value], ["checkBox", false]);
            assert.deepEqual(
                [combo0.kind, combo0.value, combo0.options],
                ["comboBox", ["Banana"], ["Apple", "Banana", "Cherry"]],
            );
            assert.equal(list1.kind, "listBox");
            assert.ok(size0.box && size0.box.width > 0);

            const filled = await callTool(session, "fill_acro_form_fields", {
                fields: [
                    { field: size0.id, value: "Filled" },
                    { field: "check1", value: true },
                    { field: combo0.id, value: "Cherry" },
                ],
            });
            assert.deepEqual(
                filled.fields.map(({ name, value }) => [name, value]),
                [
                    ["size0", "Filled"],
                    ["check1", true],
                    ["combo0", ["Cherry"]],
                ],
            );
            const refusedWith = async (fill: object, code: string) =>
                await assert.rejects(
                    callTool(session, "fill_acro_form_fields", { fields: [fill] } as never),
                    (error: unknown) => error instanceof ToolError && error.code === code,
                );
            await refusedWith({ field: "check1", value: "yes" }, "bad_value");
            await refusedWith({ field: combo0.id, value: "Durian" }, "bad_value");
            await refusedWith({ field: "nowhere", value: "x" }, "no_field");

            const changed = await callTool(session, "update_acro_form_fields", {
                fields: [
                    { field: size0.id, required: true, tooltip: "Your size", maxLength: 10 },
                    { field: combo0.id, options: ["Cherry", "Damson"] },
                ],
            });
            const [sized, combo] = changed.fields;
            assert.deepEqual(
                [sized?.required, sized?.tooltip, sized?.maxLength, sized?.value],
                [true, "Your size", 10, "Filled"],
            );
            assert.deepEqual([combo?.options, combo?.value], [["Cherry", "Damson"], ["Cherry"]]);

            for (let i = 0; i < 2; i++)
                assert.deepEqual(await callTool(session, "undo", {}), { undone: true, version: session.frontier() });
            const after = (await callTool(session, "list_form_fields", {})).fields;
            assert.deepEqual(after, fields);
        });
    },
);
