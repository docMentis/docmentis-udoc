// Edits of the shapes selected that change what each has, rather than give them
// all one value: a new weight for lines of different colors, a glow turned off
// beside different shadows.
import type { EditHost } from "./edit-client.js";
import type { SelectedShape, ShapeEdit } from "./worker/protocol.js";

/** Give each of the shapes `host` has selected what `change` makes of it, as one
 *  undo step. */
export function changeShapes(host: EditHost, change: (shape: SelectedShape) => Omit<ShapeEdit, "id">): Promise<void> {
    return host.commit(async () => {
        const shapes = await host.edit.selectedShapes(host.store.getState().pageIndex);
        return host.edit.editShapes(shapes.map((shape) => ({ id: shape.id, ...change(shape) })));
    });
}
