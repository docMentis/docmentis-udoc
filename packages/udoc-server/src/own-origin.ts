// What the `udoc-server` command asks of a request, having no users to know:
// that no web page but the server's own changes anything. Any page open in a
// browser that reaches the server can send it an upload, or open a WebSocket to
// it, whatever origin the page is from; reading the answer is what a browser
// keeps from it. So a write that says it is from another origin is denied. A
// client that is no browser says none, and a read is the browser's to guard.

import type { Authorize } from "./authorize.ts";

/**
 * Allows everything but a write from a page of an origin other than the
 * server's own: `origin`, or when that is empty, the one whose host the
 * request's `Host` names, as it does unless a proxy in between rewrote it.
 */
export function ownOriginWrites(origin: string): Authorize {
    return ({ action }, { headers }) => {
        const from = headers.origin;
        if (action === "read" || from === undefined) return { effect: "allow" };
        if (origin === "" ? hostOf(from) === headers.host : from === origin) return { effect: "allow" };
        // Behind a proxy that rewrites `Host` the server's own pages look like
        // this too, which only whoever runs it can tell.
        console.error(
            `udoc-server: denied a page of ${JSON.stringify(from)} to ${action}: the server's origin is ` +
                (origin || `its Host, ${JSON.stringify(headers.host)}; behind a proxy that changes it, give --origin`),
        );
        return { effect: "deny", code: "forbidden" };
    };
}

/** The host of `origin`; undefined for `null`, a page's that has none to give. */
function hostOf(origin: string): string | undefined {
    return URL.canParse(origin) ? new URL(origin).host : undefined;
}
