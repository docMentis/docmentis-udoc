// The binding places the caret is in, as the engine reports them on the
// selection's properties — a deck's and a Word document's alike — which the
// binding bars name.
import type { UDocSelectionProperties } from "@docmentis/udoc-wasm";

/** The binding places the selection is in, outermost first, as a deck's or a
 *  Word document's selection properties report them: the shapes made binding
 *  places around it, then the row binding places of a table it is in — a
 *  choice of rows' option or otherwise after its choice — then the binding
 *  places in its text; none for any other selection. */
export function bindingPlacesOf(properties: UDocSelectionProperties | null): readonly string[] {
    const automated =
        properties && "presentation" in properties
            ? properties.presentation
            : properties && "wordprocessing" in properties
              ? properties.wordprocessing
              : null;
    if (!automated) return [];
    const { shape, table, text } = automated;
    return [...(shape.bindingPlaces ?? []), ...(table.bindingPlaces ?? []), ...(text.bindingPlaces ?? [])];
}
