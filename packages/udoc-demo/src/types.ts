// The four demo modes. They reshape the stage body:
//   edit   — a single editor host
//   view   — a single viewer host (no authoring)
//   coedit — two editor hosts, CRDT-synced, 50/50
//   ai     — editor (left) + the AI panel (right), 50/50, and the AI's own
//            editor, headless, CRDT-synced with the user's
export type Mode = "edit" | "view" | "ai" | "coedit";

export const MODES: { id: Mode; label: string; icon: "edit" | "view" | "sparkle" | "coedit" }[] = [
    { id: "view", label: "View", icon: "view" },
    { id: "edit", label: "Edit", icon: "edit" },
    { id: "coedit", label: "Co-edit", icon: "coedit" },
    { id: "ai", label: "Co-edit with AI", icon: "sparkle" },
];

/**
 * A document the demo can open, as `open` takes it — its bytes in memory, a
 * picked file, or a URL the viewer or the editor fetches or streams itself —
 * a display name, and the format to open it as where detection can't tell:
 * `url`, a web page the viewer or the editor frames. `viewOnly` for one with
 * nothing to co-edit, a web page or an online video, which Co-edit's editors
 * each open from its source. `slideShow` for a deck View plays as it opens.
 */
export type OpenDoc = {
    name: string;
    source: Uint8Array | Blob | string;
    format?: string;
    viewOnly?: boolean;
    slideShow?: boolean;
};
