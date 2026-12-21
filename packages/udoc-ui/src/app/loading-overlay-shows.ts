// Whether the loading overlay (components/LoadingOverlay.ts) shows, and
// whether with the docMentis wordmark: a rule of the license's, kept apart from
// the overlay's DOM so it can be tested alone.

import type { Entitlements } from "@docmentis/udoc-wasm";

/** Whether the overlay shows, and whether with the wordmark: from {@link loadingOverlayShows}. */
export interface LoadingOverlayShows {
    overlay: boolean;
    wordmark: boolean;
}

/**
 * Whether the overlay shows, and whether with the wordmark: the host's
 * `showLoadingOverlay: false` and `hideAttribution` hold only under a license.
 * Whether one backs it is the engine's word, `entitlements`, once an open has
 * started its session; before that, while the UI starts and its first open
 * asks, a license given counts, so a licensed host's overlay never shows what
 * it hides.
 */
export function loadingOverlayShows(
    options: { license?: string; showLoadingOverlay?: boolean; hideAttribution?: boolean },
    entitlements: Pick<Entitlements, "licensed" | "attributionHidden"> | null,
): LoadingOverlayShows {
    const licensed = entitlements ? entitlements.licensed : Boolean(options.license);
    const attributionHidden = entitlements
        ? entitlements.attributionHidden
        : licensed && options.hideAttribution === true;
    return { overlay: options.showLoadingOverlay !== false || !licensed, wordmark: !attributionHidden };
}
