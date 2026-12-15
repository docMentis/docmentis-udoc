// This package's version, which the server gives its clients and reports to
// the engine as the wrapper version, as udoc-cli does.
//
// Read from the `package.json` npm ships beside `dist` — the one place a
// release bumps. `../../` is the package root from `src/server` and from
// `dist/server` alike.

import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
    version: string;
};

export const WRAPPER_VERSION = manifest.version;
