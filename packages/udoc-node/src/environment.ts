// What the docMentis commands built on this package, `udoc` and `udoc-server`,
// read from the environment to run the engine under, so they read it alike.

import { UDocError } from "@docmentis/udoc-wasm/error";

import type { UDocNodeOptions } from "./node.js";

/** What {@link engineOptionsFromEnvironment} reads. */
export type EnvironmentOptions = Pick<UDocNodeOptions, "license" | "domain" | "disableTelemetry">;

/**
 * The engine options a command runs under, from `env`: the license key in
 * `UDOC_LICENSE`, the domain it is issued for in `UDOC_DOMAIN`, and in
 * `UDOC_DISABLE_TELEMETRY` whether to ask for usage not to be reported, which
 * the engine honors only with a license. An unset or empty variable is
 * absent. `UDOC_DISABLE_TELEMETRY` is `1` or `true` to ask, `0` or `false`
 * not to; anything else rejects with an `invalidRequest` `UDocError` naming
 * it, rather than reporting usage its setter meant to stop.
 */
export function engineOptionsFromEnvironment(env: Readonly<Record<string, string | undefined>>): EnvironmentOptions {
    const license = env["UDOC_LICENSE"];
    const domain = env["UDOC_DOMAIN"];
    const disableTelemetry = flag(env, "UDOC_DISABLE_TELEMETRY");
    return {
        ...(license ? { license } : {}),
        ...(domain ? { domain } : {}),
        ...(disableTelemetry !== undefined ? { disableTelemetry } : {}),
    };
}

/** A boolean variable: `1`/`true` or `0`/`false`, in any case; `undefined` when unset or empty. */
function flag(env: Readonly<Record<string, string | undefined>>, name: string): boolean | undefined {
    const value = env[name];
    if (!value) return undefined;
    switch (value.toLowerCase()) {
        case "1":
        case "true":
            return true;
        case "0":
        case "false":
            return false;
    }
    throw new UDocError("invalidRequest", `${name} must be 1, true, 0 or false, not ${JSON.stringify(value)}`);
}
