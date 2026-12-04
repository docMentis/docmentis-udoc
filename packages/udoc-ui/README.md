# @docmentis/udoc-ui

**The shared UI foundation for docMentis Viewer and Editor.**

This open-source package provides the common document interface, interaction components, and integration infrastructure used by the docMentis Viewer and Editor. It runs on the shared docMentis document engine.

## Use Viewer or Editor

This is a supporting package, not a standalone product or a general-purpose UI library. For application integration, use:

| Package                                                                        | Purpose                    |
| ------------------------------------------------------------------------------ | -------------------------- |
| [@docmentis/udoc-viewer](https://www.npmjs.com/package/@docmentis/udoc-viewer) | View, present & interact   |
| [@docmentis/udoc-editor](https://www.npmjs.com/package/@docmentis/udoc-editor) | Edit, review & collaborate |

Direct integration with `udoc-ui` is not recommended. Its internal interfaces may change as the Viewer and Editor evolve. Use the public APIs and customization options exposed by those products, and let them manage their compatible dependency versions.

## Development

The source is maintained in the [docMentis udoc monorepo](https://github.com/docMentis/docmentis-udoc). See the root README for development and contribution instructions.

## Licensing

This package is open source under your choice of MIT or Apache-2.0. It depends on the separately licensed, proprietary, free-to-use [@docmentis/udoc-wasm](https://www.npmjs.com/package/@docmentis/udoc-wasm) document engine.

The distribution also includes Video.js and related media libraries under their respective open-source licenses. See `dist/THIRD-PARTY-NOTICES.md` for details and license texts. Its icons are Google's Material Symbols, under Apache-2.0, credited in `dist/app/icons.js`.

[Website](https://www.docmentis.com/) · [Documentation](https://www.docmentis.com/docs) · [UI customization](https://www.docmentis.com/docs/guide/customize-the-ui) · [Licensing](https://www.docmentis.com/licensing)
