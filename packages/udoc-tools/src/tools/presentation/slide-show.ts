/** How the presentation's own slide show plays, as the file keeps it. */

import type { WasmSession } from "@docmentis/udoc-wasm";

/** Whether the slide show starts again after its last slide, and whether it's set to play at a kiosk, where it always
 *  does. One the file says nothing of, or whose part won't load, ends. */
export function showLoops(session: WasmSession): { loops: boolean; kiosk: boolean } {
    try {
        const show = session.presentation.model.presentationProperties.slideShow();
        const kiosk = typeof show?.showType === "object" && "kiosk" in show.showType;
        return { loops: kiosk || show?.loop === true, kiosk };
    } catch {
        return { loops: false, kiosk: false };
    }
}
