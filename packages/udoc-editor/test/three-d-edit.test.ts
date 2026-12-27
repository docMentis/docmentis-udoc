import { test } from "node:test";
import assert from "node:assert/strict";
import type { PaintCamera } from "@docmentis/udoc-wasm";
import {
    fieldOfViewOf,
    FLAT,
    isLit,
    materialChoice,
    threeDChoice,
    threeDOf,
    turnedTo,
    turnOf,
    withLightAngle,
    withMaterial,
    withThreeD,
} from "../src/three-d-edit.ts";
import type { ThreeD } from "../src/worker/protocol.ts";

const seenBy = (own: ThreeD, camera: Partial<PaintCamera>): ThreeD => ({
    ...own,
    scene3d: { ...own.scene3d, camera: { ...own.scene3d.camera, ...camera } },
});

test("the first part turned on brings its light, and the last turned off takes it away", () => {
    const beveled = withThreeD(FLAT, "bevel", "circle");
    assert.deepEqual(beveled.shape3d.bevelTop, { width: 6, height: 6, preset: "circle" });
    assert.equal(beveled.scene3d.lightRig.rig, "threePoint");
    const metal = withMaterial(withThreeD(beveled, "contour", "2"), "metal");
    const rimmed = withThreeD(metal, "bevel", "none");
    assert.equal(materialChoice(rimmed), "metal", "the contour still shows in it");
    assert.deepEqual(withThreeD(rimmed, "contour", "none"), FLAT);
});

test("another bevel keeps its size, and the rest of the 3-D", () => {
    const deep = withThreeD(FLAT, "depth", "24");
    const wide = {
        ...deep,
        shape3d: { ...deep.shape3d, bevelTop: { width: 10, height: 3, preset: "slope" as const } },
    };
    assert.deepEqual(withThreeD(wide, "bevel", "divot").shape3d, {
        ...deep.shape3d,
        bevelTop: { width: 10, height: 3, preset: "divot" },
    });
});

test("a shape with no scene has no 3-D, whatever its own says", () => {
    const { scene3d, shape3d } = withThreeD(FLAT, "bevel", "circle");
    assert.equal(threeDChoice("bevel", threeDOf(null, shape3d)), "none");
    assert.equal(threeDChoice("bevel", threeDOf(scene3d, null)), "none");
    assert.equal(isLit(threeDOf(scene3d, null)), true, "lit, which its face shows");
    assert.equal(isLit(FLAT), false);
});

test("a camera's angles go on from its preset's, by a camera square to the shape", () => {
    const relaxed = withThreeD(FLAT, "rotation", "perspectiveRelaxed");
    assert.equal(threeDChoice("rotation", relaxed), "perspectiveRelaxed");
    assert.deepEqual(turnOf(relaxed.scene3d.camera), { longitude: 0, latitude: 309.6, revolution: 0 });
    const turned = turnedTo(relaxed, "longitude", -10);
    assert.deepEqual(turned.scene3d.camera, {
        preset: "perspectiveFront",
        fieldOfView: 45,
        zoom: null,
        rotation: { longitude: 350, latitude: 309.6, revolution: 0 },
    });
    assert.equal(threeDChoice("rotation", turned), "custom");
    const flat = withThreeD(FLAT, "rotation", "isometricOffAxis2Left");
    const back = turnedTo(turnedTo(flat, "longitude", 360), "latitude", 0);
    assert.deepEqual(back, FLAT, "turned square again");
});

test("only a camera in perspective sees by an angle, and only one that isn't oblique turns", () => {
    const own = withThreeD(FLAT, "rotation", "isometricLeftDown");
    assert.equal(fieldOfViewOf(own.scene3d.camera), null);
    assert.equal(fieldOfViewOf(seenBy(own, { preset: "perspectiveHeroicExtremeLeftFacing" }).scene3d.camera), 80);
    assert.equal(turnOf(seenBy(own, { preset: "obliqueTopLeft" }).scene3d.camera), null);
    assert.equal(threeDChoice("rotation", seenBy(own, { preset: "legacyObliqueTop" })), "custom");
});

test("a light turns round, the rest of its rotation kept", () => {
    const own = withThreeD(FLAT, "bevel", "angle");
    const turned = withLightAngle(own, 30);
    assert.deepEqual(turned.scene3d.lightRig.rotation, { latitude: 0, longitude: 0, revolution: 30 });
    const tilted = {
        ...own,
        scene3d: {
            ...own.scene3d,
            lightRig: { ...own.scene3d.lightRig, rotation: { latitude: 5, longitude: 0, revolution: 0 } },
        },
    };
    assert.equal(withLightAngle(tilted, 30).scene3d.lightRig.rotation!.latitude, 5);
});
