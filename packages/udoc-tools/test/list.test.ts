/**
 * Listing tools: which a document gets, and what of each its caller sees.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { UDocType } from "@docmentis/udoc-wasm";
import type * as z from "zod";

import { listTools } from "../src/list.ts";

/** Each property of `schema`'s, as `[name, type, default]`. */
function propertiesOf(schema: z.core.JSONSchema.JSONSchema): [string, unknown, unknown][] {
    return Object.entries(schema.properties ?? {}).map(([name, property]) => {
        const { type, default: fallback } = property as z.core.JSONSchema.JSONSchema;
        return [name, type, fallback];
    });
}

test("a document's tools come with their input and output as JSON Schema", () => {
    const tools = listTools("presentation");
    assert.deepEqual(
        tools.map(({ name, readOnly }) => ({ name, readOnly })),
        [
            { name: "get_editor_state", readOnly: true },
            { name: "get_structure", readOnly: true },
            { name: "list_slide_layouts", readOnly: true },
            { name: "read_slides", readOnly: true },
            { name: "read_animations", readOnly: true },
            { name: "list_animation_presets", readOnly: true },
            { name: "render_slides", readOnly: true },
            { name: "read_text_properties", readOnly: true },
            { name: "read_shape_properties", readOnly: true },
            { name: "render_shapes", readOnly: true },
            { name: "render_text", readOnly: true },
            { name: "render_rect", readOnly: true },
            { name: "find_text", readOnly: true },
            { name: "list_comments", readOnly: true },
            { name: "list_bindings", readOnly: true },
            { name: "find_and_replace_text", readOnly: false },
            { name: "insert_text", readOnly: false },
            { name: "insert_field", readOnly: false },
            { name: "delete_text", readOnly: false },
            { name: "replace_text", readOnly: false },
            { name: "patch_character_properties", readOnly: false },
            { name: "step_font_size", readOnly: false },
            { name: "clear_character_properties", readOnly: false },
            { name: "patch_paragraph_properties", readOnly: false },
            { name: "clear_paragraph_properties", readOnly: false },
            { name: "indent_paragraphs", readOnly: false },
            { name: "insert_table", readOnly: false },
            { name: "set_table_cells", readOnly: false },
            { name: "clear_table_cell_text", readOnly: false },
            { name: "replace_table_cells", readOnly: false },
            { name: "update_table_row", readOnly: false },
            { name: "insert_table_rows", readOnly: false },
            { name: "insert_table_columns", readOnly: false },
            { name: "delete_table_rows", readOnly: false },
            { name: "delete_table_columns", readOnly: false },
            { name: "patch_table_cell_character_properties", readOnly: false },
            { name: "patch_table_cell_paragraph_properties", readOnly: false },
            { name: "set_table_column_width", readOnly: false },
            { name: "merge_table_cells", readOnly: false },
            { name: "unmerge_table_cells", readOnly: false },
            { name: "patch_table_cell_properties", readOnly: false },
            { name: "set_table_cell_properties", readOnly: false },
            { name: "patch_table_cell_borders", readOnly: false },
            { name: "patch_table_row_properties", readOnly: false },
            { name: "set_table_row_properties", readOnly: false },
            { name: "patch_table_properties", readOnly: false },
            { name: "set_table_properties", readOnly: false },
            { name: "insert_picture", readOnly: false },
            { name: "insert_text_box", readOnly: false },
            { name: "insert_shape", readOnly: false },
            { name: "insert_line", readOnly: false },
            { name: "set_shape_transform", readOnly: false },
            { name: "translate_shapes", readOnly: false },
            { name: "scale_shapes", readOnly: false },
            { name: "reorder_shapes", readOnly: false },
            { name: "group_shapes", readOnly: false },
            { name: "ungroup_shapes", readOnly: false },
            { name: "align_shapes", readOnly: false },
            { name: "distribute_shapes", readOnly: false },
            { name: "set_shape_placeholder", readOnly: false },
            { name: "delete_shapes", readOnly: false },
            { name: "set_shape_hidden", readOnly: false },
            { name: "rotate_shapes", readOnly: false },
            { name: "flip_shapes", readOnly: false },
            { name: "set_shape_fill", readOnly: false },
            { name: "set_shape_line", readOnly: false },
            { name: "set_shape_geometry", readOnly: false },
            { name: "set_shape_adjust_values", readOnly: false },
            { name: "adjust_shape_handle", readOnly: false },
            { name: "set_text_warp_adjust_values", readOnly: false },
            { name: "adjust_text_warp_handle", readOnly: false },
            { name: "patch_shape_text_body_properties", readOnly: false },
            { name: "create_slide", readOnly: false },
            { name: "duplicate_slides", readOnly: false },
            { name: "reorder_slides", readOnly: false },
            { name: "delete_slides", readOnly: false },
            { name: "set_slide_hidden", readOnly: false },
            { name: "set_slide_background", readOnly: false },
            { name: "set_slide_layout", readOnly: false },
            { name: "patch_slide_transition", readOnly: false },
            { name: "patch_slide_show", readOnly: false },
            { name: "create_animations", readOnly: false },
            { name: "replace_animations", readOnly: false },
            { name: "set_animation_preset", readOnly: false },
            { name: "patch_animations", readOnly: false },
            { name: "set_animation_trigger", readOnly: false },
            { name: "set_animation_text_build", readOnly: false },
            { name: "reorder_animations", readOnly: false },
            { name: "delete_animations", readOnly: false },
            { name: "create_slide_section", readOnly: false },
            { name: "rename_slide_section", readOnly: false },
            { name: "reorder_slide_sections", readOnly: false },
            { name: "delete_slide_sections", readOnly: false },
            { name: "insert_comment", readOnly: false },
            { name: "insert_comment_reply", readOnly: false },
            { name: "set_comment_body", readOnly: false },
            { name: "set_comment_status", readOnly: false },
            { name: "delete_comments", readOnly: false },
            { name: "make_template", readOnly: false },
            { name: "make_plain", readOnly: false },
            { name: "bind_text", readOnly: false },
            { name: "rebind_text", readOnly: false },
            { name: "create_text_binding_option", readOnly: false },
            { name: "create_text_binding_otherwise", readOnly: false },
            { name: "reorder_text_binding_option", readOnly: false },
            { name: "delete_text_binding_option", readOnly: false },
            { name: "delete_text_binding_otherwise", readOnly: false },
            { name: "unbind_text", readOnly: false },
            { name: "bind_rows", readOnly: false },
            { name: "rebind_rows", readOnly: false },
            { name: "create_row_binding_option", readOnly: false },
            { name: "create_row_binding_otherwise", readOnly: false },
            { name: "delete_row_binding_option", readOnly: false },
            { name: "delete_row_binding_otherwise", readOnly: false },
            { name: "unbind_rows", readOnly: false },
            { name: "bind_slides", readOnly: false },
            { name: "rebind_slides", readOnly: false },
            { name: "create_slide_binding_option", readOnly: false },
            { name: "create_slide_binding_otherwise", readOnly: false },
            { name: "delete_slide_binding_option", readOnly: false },
            { name: "delete_slide_binding_otherwise", readOnly: false },
            { name: "unbind_slides", readOnly: false },
            { name: "set_shape_binding", readOnly: false },
            { name: "set_sample_data", readOnly: false },
            { name: "apply_data", readOnly: false },
            { name: "copy_of", readOnly: false },
            { name: "paste_at", readOnly: false },
            { name: "undo", readOnly: false },
            { name: "redo", readOnly: false },
        ],
    );
    const { inputSchema, outputSchema } = tools.find(({ name }) => name === "find_text")!;
    assert.equal(inputSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
    assert.deepEqual(propertiesOf(inputSchema), [
        ["query", "string", undefined],
        ["caseSensitive", "boolean", false],
        ["fuzzy", "boolean", false],
        ["regex", "boolean", false],
    ]);
    assert.deepEqual(inputSchema.required, ["query"]);
    assert.equal(outputSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
    // Every answer carries the version of the document it reflects.
    assert.deepEqual(propertiesOf(outputSchema), [
        ["matches", "array", undefined],
        ["more", "boolean", undefined],
        ["version", "string", undefined],
    ]);
    assert.deepEqual(outputSchema.required, ["matches", "more", "version"]);
    assert.equal(outputSchema.additionalProperties, false);
});

test("a tool's name is one tool for each doc type, with what it returns there", () => {
    const matchOf = (docType: UDocType): string[] => {
        const tool = listTools(docType).find(({ name }) => name === "find_text");
        const matches = tool!.outputSchema.properties!["matches"] as z.core.JSONSchema.JSONSchema;
        return propertiesOf(matches.items as z.core.JSONSchema.JSONSchema).map(([name]) => name);
    };
    assert.deepEqual(matchOf("portable"), ["page", "before", "text", "source", "after", "boxes"]);
    assert.deepEqual(matchOf("spreadsheet"), ["sheet", "cell", "before", "text", "after"]);
});

test("every document says who's in it, and one with no text has no tool to find it", () => {
    assert.deepEqual(
        listTools("image").map(({ name }) => name),
        [
            "get_editor_state",
            "get_structure",
            "render_image",
            "render_rect",
            "duplicate_pages",
            "reorder_pages",
            "rotate_pages",
            "flip_pages",
            "crop_page",
            "resize_page",
            "delete_pages",
            "copy_of",
            "paste_at",
            "undo",
            "redo",
        ],
    );
    for (const docType of ["portable", "presentation", "spreadsheet", "wordprocessing"] as const) {
        assert.equal(listTools(docType)[0]?.name, "get_editor_state", docType);
    }
});

test("a document open read-only keeps the tools that only read", () => {
    assert.deepEqual(
        listTools("presentation", { readOnly: true }).map(({ name }) => name),
        [
            "get_editor_state",
            "get_structure",
            "list_slide_layouts",
            "read_slides",
            "read_animations",
            "list_animation_presets",
            "render_slides",
            "read_text_properties",
            "read_shape_properties",
            "render_shapes",
            "render_text",
            "render_rect",
            "find_text",
            "list_comments",
            "list_bindings",
        ],
    );
});
