/**
 * Calling a tool: the call reaching its tool and resolving with what it
 * returns, and each failure rejected, its message saying why. The session is
 * a stand-in that knows only its doc type and the one match its search finds,
 * in no text it can select, so no engine is loaded.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { SearchBatch, UDocType, WasmSession } from "@docmentis/udoc-wasm";

import { callTool } from "../src/call.ts";
import { VERSION } from "./model.ts";

function sessionOf(docType: UDocType | undefined): WasmSession {
    const batch: SearchBatch = {
        matches: [
            {
                location: { start: [0], end: [0] },
                plane: 0,
                page: 2,
                quads: [],
                context: ["The ", "Q3 Results", ""],
                partial: false,
            },
        ],
        next: null,
    };
    return {
        docType: () => docType,
        frontier: () => VERSION,
        search: () => batch,
        searchMatchSelection: () => undefined,
    } as unknown as WasmSession;
}

test("a call returns what its tool returns, typed by the tool's name, and the version it reflects", async () => {
    const { matches, more, version } = await callTool(sessionOf("presentation"), "find_text", { query: "Q3 Results" });
    assert.deepEqual(matches, [
        { page: 3, before: "The ", text: "Q3 Results", source: "udoc:text?slide=3", after: "" },
    ]);
    assert.equal(more, false);
    assert.equal(version, VERSION);
});

test("a tool the document doesn't have is refused, naming those it has", async () => {
    // @ts-expect-error: no tool has the name, which the types know too.
    await assert.rejects(callTool(sessionOf("presentation"), "add_chart", {}), {
        code: "notFound",
        message:
            "There is no tool `add_chart` for this document. Its tools are `get_editor_state`, `get_structure`, `list_slide_layouts`, `read_slides`, `read_animations`, `list_animation_presets`, `render_slides`, `read_text_properties`, `read_shape_properties`, `render_shapes`, `render_text`, `render_rect`, `find_text`, `list_comments`, `list_bindings`, `find_and_replace_text`, `insert_text`, `insert_field`, `delete_text`, `replace_text`, `patch_character_properties`, `step_font_size`, `clear_character_properties`, `patch_paragraph_properties`, `clear_paragraph_properties`, `indent_paragraphs`, `insert_table`, `set_table_cells`, `clear_table_cell_text`, `replace_table_cells`, `update_table_row`, `insert_table_rows`, `insert_table_columns`, `delete_table_rows`, `delete_table_columns`, `patch_table_cell_character_properties`, `patch_table_cell_paragraph_properties`, `set_table_column_width`, `merge_table_cells`, `unmerge_table_cells`, `patch_table_cell_properties`, `set_table_cell_properties`, `patch_table_cell_borders`, `patch_table_row_properties`, `set_table_row_properties`, `patch_table_properties`, `set_table_properties`, `insert_picture`, `insert_text_box`, `insert_shape`, `insert_line`, `set_shape_transform`, `translate_shapes`, `scale_shapes`, `reorder_shapes`, `group_shapes`, `ungroup_shapes`, `align_shapes`, `distribute_shapes`, `set_shape_placeholder`, `delete_shapes`, `set_shape_hidden`, `rotate_shapes`, `flip_shapes`, `set_shape_fill`, `set_shape_line`, `set_shape_geometry`, `set_shape_adjust_values`, `adjust_shape_handle`, `set_text_warp_adjust_values`, `adjust_text_warp_handle`, `patch_shape_text_body_properties`, `create_slide`, `duplicate_slides`, `reorder_slides`, `delete_slides`, `set_slide_hidden`, `set_slide_background`, `set_slide_layout`, `patch_slide_transition`, `patch_slide_show`, `create_animations`, `replace_animations`, `set_animation_preset`, `patch_animations`, `set_animation_trigger`, `set_animation_text_build`, `reorder_animations`, `delete_animations`, `create_slide_section`, `rename_slide_section`, `reorder_slide_sections`, `delete_slide_sections`, `insert_comment`, `insert_comment_reply`, `set_comment_body`, `set_comment_status`, `delete_comments`, `make_template`, `make_plain`, `bind_text`, `rebind_text`, `create_text_binding_option`, `create_text_binding_otherwise`, `reorder_text_binding_option`, `delete_text_binding_option`, `delete_text_binding_otherwise`, `unbind_text`, `bind_rows`, `rebind_rows`, `create_row_binding_option`, `create_row_binding_otherwise`, `delete_row_binding_option`, `delete_row_binding_otherwise`, `unbind_rows`, `bind_slides`, `rebind_slides`, `create_slide_binding_option`, `create_slide_binding_otherwise`, `delete_slide_binding_option`, `delete_slide_binding_otherwise`, `unbind_slides`, `set_shape_binding`, `set_sample_data`, `apply_data`, `copy_of`, `paste_at`, `undo`, `redo`.",
    });
    await assert.rejects(callTool(sessionOf("image"), "find_text", { query: "Q3" }), {
        code: "notFound",
        message:
            "There is no tool `find_text` for this document. Its tools are `get_editor_state`, `get_structure`, `render_image`, `render_rect`, `duplicate_pages`, `reorder_pages`, `rotate_pages`, `flip_pages`, `crop_page`, `resize_page`, `delete_pages`, `copy_of`, `paste_at`, `undo`, `redo`.",
    });
});

test("no document open is told as such", async () => {
    await assert.rejects(callTool(sessionOf(undefined), "find_text", { query: "Q3" }), {
        code: "invalidRequest",
        message: "No document is open.",
    });
});

// A model's call, its tool named only at run time, so its input is unchecked
// until the call checks it.
const findText: string = "find_text";

// The wording is zod's, so these check what it says rather than how.
test("input its schema doesn't take is refused, saying where", async () => {
    await assert.rejects(callTool(sessionOf("presentation"), findText, { query: 1 }), (error: Error) => {
        assert.match(error.message, /string/);
        assert.match(error.message, /\bquery\b/);
        return true;
    });
    await assert.rejects(callTool(sessionOf("presentation"), findText, "Q3"), /object/);
});

test("a key its schema doesn't name is refused, not dropped", async () => {
    await assert.rejects(
        callTool(sessionOf("presentation"), findText, { query: "Q3", caseSensitve: true }),
        /\bcaseSensitve\b/,
    );
});
