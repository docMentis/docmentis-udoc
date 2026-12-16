// The paper a schedule prints on.

import type { ProjectPaper } from "@docmentis/udoc-wasm";

/** How a project schedule is laid out on paper. Any other document ignores it. */
export interface PrintSetup {
    /** The size of the paper, which it prints on on its side. Default `"letter"`. */
    paper?: ProjectPaper | undefined;
}

/** Every size of paper, by its name: `satisfies` fails the build when the engine's list changes. */
export const PAPERS = Object.keys({
    letter: true,
    tabloid: true,
    a4: true,
    a3: true,
} satisfies Record<ProjectPaper, true>) as readonly ProjectPaper[];
