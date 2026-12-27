// A shape's 3-D as the Format panel and the Effects menu edit it: what each part of
// it is, what it starts as, and what its camera turns it by. Pure:
// `three-d-choices.ts` has what each is chosen from by name.
import type {
    PaintBevelType,
    PaintCamera,
    PaintCameraPreset,
    PaintLightRig,
    PaintLightRigType,
    PaintPresetMaterial,
    PaintScene3d,
    PaintShape3d,
    PaintSphericalRotation,
} from "@docmentis/udoc-wasm";
import type { MessageKey } from "./i18n/index.js";
import type { ThreeD } from "./worker/protocol.js";

/** Square to the shape, showing it as it is drawn without 3-D. */
const FRONT: PaintCamera = { preset: "orthographicFront", fieldOfView: null, zoom: null, rotation: null };

/** The light 3-D is turned on in, PowerPoint's own. */
const LIGHT: PaintLightRig = { rig: "threePoint", direction: "top", rotation: null };

const PLAIN: PaintShape3d = {
    bevelTop: null,
    bevelBottom: null,
    extrusionColor: null,
    extrusionHeight: null,
    contourColor: null,
    contourWidth: null,
    material: null,
    z: null,
};

/** No 3-D, said outright so that none of the style's shows: in the one light that
 *  leaves a shape's colors as they are. */
export const FLAT: ThreeD = { scene3d: { camera: FRONT, lightRig: { ...LIGHT, rig: "flat" } }, shape3d: PLAIN };

/** The 3-D of a shape with `scene3d` and `shape3d`, which draws none without a scene. */
export function threeDOf(scene3d: PaintScene3d | null, shape3d: PaintShape3d | null): ThreeD {
    return scene3d ? { scene3d, shape3d: shape3d ?? PLAIN } : FLAT;
}

/** The parts of a shape's 3-D that are on or off, in the Format panel's order, and
 *  what each is called. */
export const THREE_D_PARTS = [
    { part: "bevel", label: "effects.bevel" },
    { part: "rotation", label: "effects.rotation3d" },
    { part: "depth", label: "effects.depth" },
    { part: "contour", label: "effects.contour" },
] as const satisfies readonly { part: string; label: MessageKey }[];

/** One of the parts of a shape's 3-D. */
export type ThreeDPart = (typeof THREE_D_PARTS)[number]["part"];

export const BEVELS = [
    "circle",
    "relaxedInset",
    "cross",
    "coolSlant",
    "angle",
    "softRound",
    "convex",
    "slope",
    "divot",
    "riblet",
    "hardEdge",
    "artDeco",
] as const satisfies readonly PaintBevelType[];

/** The cameras to choose from, PowerPoint's: parallel, in perspective, and oblique. */
export const CAMERAS = [
    "isometricLeftDown",
    "isometricRightUp",
    "isometricTopUp",
    "isometricBottomDown",
    "isometricOffAxis1Left",
    "isometricOffAxis1Right",
    "isometricOffAxis1Top",
    "isometricOffAxis2Left",
    "isometricOffAxis2Right",
    "isometricOffAxis2Top",
    "perspectiveFront",
    "perspectiveLeft",
    "perspectiveRight",
    "perspectiveBelow",
    "perspectiveAbove",
    "perspectiveRelaxedModerately",
    "perspectiveRelaxed",
    "perspectiveContrastingLeftFacing",
    "perspectiveContrastingRightFacing",
    "perspectiveHeroicExtremeLeftFacing",
    "perspectiveHeroicExtremeRightFacing",
    "obliqueTopLeft",
    "obliqueTopRight",
    "obliqueBottomLeft",
    "obliqueBottomRight",
] as const satisfies readonly PaintCameraPreset[];

export const MATERIALS = [
    "matte",
    "warmMatte",
    "plastic",
    "metal",
    "darkEdge",
    "softEdge",
    "flat",
    "legacyWireframe",
    "powder",
    "translucentPowder",
    "clear",
] as const satisfies readonly PaintPresetMaterial[];

export const LIGHTS = [
    "threePoint",
    "balanced",
    "soft",
    "harsh",
    "flood",
    "contrasting",
    "morning",
    "sunrise",
    "sunset",
    "chilly",
    "freezing",
    "flat",
    "twoPoint",
    "glow",
    "brightRoom",
] as const satisfies readonly PaintLightRigType[];

/** What a part that is off is chosen by, and one that is none of those offered. */
const OFF = "none";
const CUSTOM = "custom";

/** `value` where it is one of the `offered`, else Custom's. */
function among(offered: readonly string[], value: string): string {
    return offered.includes(value) ? value : CUSTOM;
}

/** What `own` has for `part`, as the value it is chosen by. */
export function threeDChoice(part: ThreeDPart, { scene3d, shape3d }: ThreeD): string {
    switch (part) {
        case "bevel":
            return shape3d.bevelTop?.preset ?? OFF;
        case "rotation": {
            const { preset, rotation } = scene3d.camera;
            if (rotation && Object.values(rotation).some((angle) => angle !== 0)) return CUSTOM;
            return preset === FRONT.preset ? OFF : among(CAMERAS, preset);
        }
        case "depth":
            return shape3d.extrusionHeight ? String(shape3d.extrusionHeight) : OFF;
        case "contour":
            return shape3d.contourWidth ? String(shape3d.contourWidth) : OFF;
    }
}

/** `own` with `part` as the choice of `value`, the rest of what it has kept. The first
 *  part turned on brings the light it is seen in, and the last turned off takes it away. */
export function withThreeD(own: ThreeD, part: ThreeDPart, value: string): ThreeD {
    const { scene3d, shape3d } = isLit(own) ? own : { ...FLAT, scene3d: { camera: FRONT, lightRig: LIGHT } };
    const isOn = value !== OFF;
    const size = isOn ? Number(value) : null;
    switch (part) {
        case "bevel": {
            const bevel = { width: 6, height: 6, ...shape3d.bevelTop, preset: value as PaintBevelType };
            return settled({ scene3d, shape3d: { ...shape3d, bevelTop: isOn ? bevel : null } });
        }
        case "rotation": {
            const preset = isOn ? (value as PaintCameraPreset) : FRONT.preset;
            return settled(withCamera({ scene3d, shape3d }, { preset, fieldOfView: null, rotation: null }));
        }
        case "depth":
            return settled({ scene3d, shape3d: { ...shape3d, extrusionHeight: size } });
        case "contour":
            return settled({ scene3d, shape3d: { ...shape3d, contourWidth: size } });
    }
}

/** `own`, or no 3-D where none of its parts is on. */
function settled(own: ThreeD): ThreeD {
    return THREE_D_PARTS.some(({ part }) => threeDChoice(part, own) !== OFF) ? own : FLAT;
}

/** Whether light falls on `own`, which its material then shows in. */
export function isLit(own: ThreeD): boolean {
    return own.scene3d.lightRig.rig !== FLAT.scene3d.lightRig.rig || settled(own) !== FLAT;
}

function withCamera({ scene3d, shape3d }: ThreeD, camera: Partial<PaintCamera>): ThreeD {
    return { scene3d: { ...scene3d, camera: { ...scene3d.camera, ...camera } }, shape3d };
}

/** What each camera turns a shape by, about X, Y and Z in degrees, which the format
 *  names and doesn't say, as the engine draws them. An oblique one shows its face as
 *  it is, and only throws its depth aside, as do Office 97's. */
const TURNS: Partial<Record<PaintCameraPreset, readonly [x: number, y: number, z: number]>> = {
    orthographicFront: [0, 0, 0],
    isometricTopUp: [-45.3, -35.4, 60.2],
    isometricTopDown: [45.3, -35.4, -60.2],
    isometricBottomUp: [45.3, 35.4, 60.2],
    isometricBottomDown: [-45.3, 35.4, -60.2],
    isometricLeftUp: [45, -35, 0],
    isometricLeftDown: [45, 35, 0],
    isometricRightUp: [-45, 35, 0],
    isometricRightDown: [-45, -35, 0],
    isometricOffAxis1Left: [64, 18, 0],
    isometricOffAxis1Right: [-26, 18, 0],
    isometricOffAxis1Top: [-53.5, -58.7, 57.6],
    isometricOffAxis2Left: [26, 18, 0],
    isometricOffAxis2Right: [-64, 18, 0],
    isometricOffAxis2Top: [53.5, -58.7, -57.6],
    isometricOffAxis3Left: [64, -18, 0],
    isometricOffAxis3Right: [-26, -18, 0],
    isometricOffAxis3Bottom: [-53.5, 58.7, -57.6],
    isometricOffAxis4Left: [26, -18, 0],
    isometricOffAxis4Right: [-64, -18, 0],
    isometricOffAxis4Bottom: [53.5, 58.7, 57.6],
    perspectiveFront: [0, 0, 0],
    perspectiveLeft: [20, 0, 0],
    perspectiveRight: [-20, 0, 0],
    perspectiveAbove: [0, -20, 0],
    perspectiveBelow: [0, 20, 0],
    perspectiveAboveLeftFacing: [14.3, 39.3, -18.9],
    perspectiveAboveRightFacing: [-14.3, 39.3, 18.9],
    perspectiveContrastingLeftFacing: [43.9, 10.4, -3.6],
    perspectiveContrastingRightFacing: [-43.9, 10.4, 3.6],
    perspectiveHeroicLeftFacing: [14.3, -11, 2.6],
    perspectiveHeroicRightFacing: [-14.3, -11, -2.6],
    perspectiveHeroicExtremeLeftFacing: [34.5, 8.1, -2.9],
    perspectiveHeroicExtremeRightFacing: [-34.5, 8.1, 2.9],
    perspectiveRelaxed: [0, -50.4, 0],
    perspectiveRelaxedModerately: [0, -35.2, 0],
};

/** `degrees` from 0 up to 360, as the format keeps a turn. */
function around(degrees: number): number {
    return ((degrees % 360) + 360) % 360;
}

/** What `camera` turns a shape by, its own turn and its preset's: null for one that
 *  turns none. */
export function turnOf({ preset, rotation }: PaintCamera): PaintSphericalRotation | null {
    const turn = TURNS[preset];
    if (!turn) return null;
    const [x, y, z] = turn;
    return {
        longitude: around(x + (rotation?.longitude ?? 0)),
        latitude: around(y + (rotation?.latitude ?? 0)),
        revolution: around(z + (rotation?.revolution ?? 0)),
    };
}

/** `own` turned to `degrees` about `axis`, by a camera square to it turned as far, as
 *  PowerPoint writes one of its own. */
export function turnedTo(own: ThreeD, axis: keyof PaintSphericalRotation, degrees: number): ThreeD {
    const { camera } = own.scene3d;
    const turn = turnOf(camera) ?? { longitude: 0, latitude: 0, revolution: 0 };
    const fieldOfView = fieldOfViewOf(camera);
    return settled(
        withCamera(own, {
            preset: fieldOfView === null ? FRONT.preset : "perspectiveFront",
            fieldOfView,
            rotation: { ...turn, [axis]: around(degrees) },
        }),
    );
}

/** How wide `camera` sees, in degrees, or null for one with no perspective. */
export function fieldOfViewOf({ preset, fieldOfView }: PaintCamera): number | null {
    if (!preset.startsWith("perspective")) return null;
    return fieldOfView ?? (preset.startsWith("perspectiveHeroicExtreme") ? 80 : 45);
}

/** `own` seen as wide as `fieldOfView`. */
export function withFieldOfView(own: ThreeD, fieldOfView: number): ThreeD {
    return withCamera(own, { fieldOfView });
}

/** What `own` is made of, as the value it is chosen by. */
export function materialChoice({ shape3d }: ThreeD): string {
    return among(MATERIALS, shape3d.material ?? "warmMatte");
}

/** `own` made of the material chosen by `value`. */
export function withMaterial({ scene3d, shape3d }: ThreeD, value: string): ThreeD {
    return { scene3d, shape3d: { ...shape3d, material: value as PaintPresetMaterial } };
}

/** The light `own` is in, as the value it is chosen by. */
export function lightChoice({ scene3d }: ThreeD): string {
    return among(LIGHTS, scene3d.lightRig.rig);
}

/** `own` in its light changed to `light`. */
export function withLight({ scene3d, shape3d }: ThreeD, light: Partial<PaintLightRig>): ThreeD {
    return { scene3d: { ...scene3d, lightRig: { ...scene3d.lightRig, ...light } }, shape3d };
}

/** How far round the light of `own` is turned, in degrees. */
export function lightAngle({ scene3d }: ThreeD): number {
    return scene3d.lightRig.rotation?.revolution ?? 0;
}

/** `own` with its light turned round to `revolution`. */
export function withLightAngle(own: ThreeD, revolution: number): ThreeD {
    return withLight(own, { rotation: { latitude: 0, longitude: 0, ...own.scene3d.lightRig.rotation, revolution } });
}
