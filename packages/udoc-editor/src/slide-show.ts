// Whether the open deck's slide show loops, as Set Up Presentation asks it and
// writes it: what of the show the file keeps, and so an edit.
import type { SlideShowLoop, UIState } from "@docmentis/udoc-ui/internal";
import type { EditHost } from "./edit-client.js";

/** Whether the deck's slide show loops, or null for a document that has none. */
export async function slideShowLoop(host: EditHost, state: UIState): Promise<SlideShowLoop | null> {
    if (state.docType !== "presentation" || state.pageCount === 0) return null;
    return host.edit.slideShowLoop();
}

/** Make the deck's slide show loop, or end after its last slide: one undo step. */
export async function setSlideShowLoop(host: EditHost, loops: boolean): Promise<void> {
    await host.commit(() => host.client.execute({ presentation: { patchSlideShow: { patch: { loop: loops } } } }));
}
