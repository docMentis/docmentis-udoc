/**
 * What `udoc` and `udoc-server` run the engine under, read from the
 * environment: the license, its domain, and whether to ask for usage not to be
 * reported, a value that isn't a yes or a no refused rather than guessed at.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { UDocError } from "@docmentis/udoc-wasm/error";

import { engineOptionsFromEnvironment } from "../src/environment.ts";

test("each variable gives its option, and an unset or empty one none", () => {
    assert.deepEqual(engineOptionsFromEnvironment({}), {});
    assert.deepEqual(
        engineOptionsFromEnvironment({ UDOC_LICENSE: "", UDOC_DOMAIN: "", UDOC_DISABLE_TELEMETRY: "" }),
        {},
    );
    assert.deepEqual(
        engineOptionsFromEnvironment({
            UDOC_LICENSE: "key",
            UDOC_DOMAIN: "example.com",
            UDOC_DISABLE_TELEMETRY: "1",
        }),
        { license: "key", domain: "example.com", disableTelemetry: true },
    );
});

test("UDOC_DISABLE_TELEMETRY is 1 or true to ask, 0 or false not to, in any case", () => {
    for (const value of ["1", "true", "TRUE", "True"]) {
        assert.deepEqual(engineOptionsFromEnvironment({ UDOC_DISABLE_TELEMETRY: value }), { disableTelemetry: true });
    }
    for (const value of ["0", "false", "FALSE"]) {
        assert.deepEqual(engineOptionsFromEnvironment({ UDOC_DISABLE_TELEMETRY: value }), { disableTelemetry: false });
    }
});

test("any other UDOC_DISABLE_TELEMETRY is refused, naming the variable and its value", () => {
    for (const value of ["yes", "on", "2", " 1"]) {
        assert.throws(
            () => engineOptionsFromEnvironment({ UDOC_DISABLE_TELEMETRY: value }),
            (error: unknown) =>
                error instanceof UDocError &&
                error.code === "invalidRequest" &&
                error.message.includes("UDOC_DISABLE_TELEMETRY") &&
                error.message.includes(JSON.stringify(value)),
        );
    }
});
