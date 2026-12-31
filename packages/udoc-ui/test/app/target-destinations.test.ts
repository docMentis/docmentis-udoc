import assert from "node:assert/strict";
import test from "node:test";
import type { Action, Destination, StructureDestination } from "@docmentis/udoc-wasm";
import { destinationsOf } from "../../src/app/target-destinations.ts";

const page: Destination = { explicit: { page: "p1", view: "fit" } };
const heading: StructureDestination = { element: "h1", view: "fitB" };

/** A go-to action to `structureDestination` and `destination`. */
const goTo = (structureDestination: StructureDestination | null, destination: Destination | null): Action => ({
    kind: { goTo: { destination, structureDestination } },
    next: [],
});

test("a go-to action goes to its structure element, then to its page", () => {
    const of = (action: Action) => destinationsOf({ action, destination: null });
    assert.deepEqual(of(goTo(heading, page)), [{ structure: heading }, page]);
    assert.deepEqual(of(goTo(heading, null)), [{ structure: heading }]);
    assert.deepEqual(of(goTo(null, page)), [page]);
    assert.deepEqual(of(goTo(null, null)), []);
});

test("a destination of its own comes before any action", () => {
    const own: Destination = { structure: heading };
    assert.deepEqual(destinationsOf({ action: goTo(null, page), destination: own }), [own]);
    assert.deepEqual(destinationsOf({ action: null, destination: null }), []);
});

test("any other action goes nowhere in the document", () => {
    const kinds: Action["kind"][] = [
        { uri: { uri: "https://example.com", isMap: false } },
        { named: { name: "NextPage" } },
    ];
    for (const kind of kinds) assert.deepEqual(destinationsOf({ action: { kind, next: [] }, destination: null }), []);
});
