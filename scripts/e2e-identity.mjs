// Who the end-to-end suites (scripts/e2e.mjs), and the headless check
// (scripts/headless.mjs), tell the engine is running it, so that their sessions
// count as no one's usage. With a license, `UDOC_LICENSE` as the udoc-server
// binary reads it, an open needs no permit and reports nothing: no network, no
// usage. Without one, each open asks the permit service, as free usage does,
// under a domain no deployment has, so usage can leave them out. In the browser
// suite and the headless check the page's own host is the domain, a loopback one.
//
// A license covers the `unknown` domain a Node host reports, and loopback hosts,
// whatever domains it lists. The suites need its editing, annotation and
// collaboration features.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./packages.mjs";

/** The license key, or `undefined` for free usage. Never printed. */
export const license = process.env["UDOC_LICENSE"] || undefined;

/** The domain a Node host declares: what a license covers, or else the suites' own. */
export const domain = license ? "unknown" : "e2e.docmentis.test";

/** What a session is told beyond its domain and wrapper: with a license, to report nothing. */
export const licensed = license ? { license, disableTelemetry: true } : {};

/** {@link domain} and {@link licensed} as udoc-mcp's environment, whose views run on them too. */
export const environment = {
    UDOC_DOMAIN: domain,
    ...(license ? { UDOC_LICENSE: license, UDOC_DISABLE_TELEMETRY: "1" } : {}),
};

/** How a suite says which of the two it runs as. */
export const describe = () =>
    license
        ? "licensed (UDOC_LICENSE): no permits, no usage reported"
        : `free usage: each open asks the permit service, on ${domain}`;

/**
 * The name the suites' own editors in Node report, sessions on the engine with
 * no package of ours around them, so they never pass for a package's. Its
 * version is the packages', which release together at one. The server is
 * udoc-server's own, and the browser suite's editors udoc-editor's: each
 * reports its package.
 */
export const wrapper = {
    name: "udoc-e2e",
    version: JSON.parse(readFileSync(join(root, "packages/udoc-node/package.json"), "utf8")).version,
};
