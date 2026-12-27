// The Format panel's sections of a shape's 3-D: its bevel, its rotation, its depth
// and its contour, each with what it is beside its heading and its numbers under it,
// and, of a shape that has any of them, its material and the light on it.

import type { UIShellHost } from "@docmentis/udoc-ui/internal";
import type { PaintLightRigType } from "@docmentis/udoc-wasm";
import { NONE } from "../effects-edit.js";
import type { I18n } from "../i18n/index.js";
import { lightChoices, materialChoices, threeDChoices } from "../three-d-choices.js";
import {
    fieldOfViewOf,
    isLit,
    lightAngle,
    lightChoice,
    materialChoice,
    THREE_D_PARTS,
    threeDChoice,
    turnedTo,
    turnOf,
    withFieldOfView,
    withLight,
    withLightAngle,
    withMaterial,
    withThreeD,
} from "../three-d-edit.js";
import type { ThreeDPart } from "../three-d-edit.js";
import type { ThreeD } from "../worker/protocol.js";
import type { Section } from "./format-rows.js";
import { BLACK } from "./paint-fields.js";
import { createParts } from "./part-sections.js";
import type { PartsConfig, Row } from "./part-sections.js";

/** The most each length takes, in points, as in PowerPoint's fields. */
const MAX_LENGTH = 1584;

/** The 3-D's sections: its parts', and its material's. */
export type ThreeDSection = ThreeDPart | "material";

/** Build the 3-D's sections over `host`, giving `onToggle` one opened or closed. */
export function createThreeDSections(
    host: Pick<UIShellHost, "recentPaint" | "pushRecent">,
    i18n: I18n,
    config: PartsConfig<ThreeD, "depth" | "contour">,
    onToggle: (section: ThreeDSection, expanded: boolean) => void,
) {
    const parts = createParts(host, i18n, config);
    const { agreed, change, numberRow, choiceRow, colorRows, rowWhile } = parts;
    const size = i18n.t("effects.size");
    const lengths = { unit: i18n.t("pageSettings.points"), max: MAX_LENGTH };
    // One past zero, or a whole turn, goes on round.
    const turns = { unit: "°", min: -360, max: 360 };

    const bevelRow = (label: string, of: "width" | "height"): Row =>
        numberRow(
            label,
            lengths,
            ({ shape3d }) => shape3d.bevelTop?.[of] ?? 0,
            ({ scene3d, shape3d }, value) => {
                const bevelTop = shape3d.bevelTop && { ...shape3d.bevelTop, [of]: value };
                return { scene3d, shape3d: { ...shape3d, bevelTop } };
            },
        );
    const turnRow = (axis: string, of: "longitude" | "latitude" | "revolution"): Row =>
        numberRow(
            i18n.t("effects.rotationAxis", { axis }),
            turns,
            ({ scene3d }) => turnOf(scene3d.camera)?.[of] ?? 0,
            (own, value) => turnedTo(own, of, value),
        );
    const sizeRow = (part: "depth" | "contour", of: "extrusionHeight" | "contourWidth"): Row =>
        numberRow(
            size,
            lengths,
            ({ shape3d }) => shape3d[of] ?? 0,
            (own, value) => withThreeD(own, part, value > 0 ? String(value) : NONE.value),
        );
    const colorRow = (part: "depth" | "contour", of: "extrusionColor" | "contourColor"): Row[] =>
        colorRows(
            part,
            ({ shape3d }) => shape3d[of] ?? BLACK.color,
            ({ scene3d, shape3d }, color) => ({ scene3d, shape3d: { ...shape3d, [of]: color } }),
            { opacity: false },
        );

    const rowsOf: Record<ThreeDPart, Row[]> = {
        bevel: [bevelRow(i18n.t("pageSettings.width"), "width"), bevelRow(i18n.t("pageSettings.height"), "height")],
        rotation: [
            turnRow("X", "longitude"),
            turnRow("Y", "latitude"),
            turnRow("Z", "revolution"),
            rowWhile(
                ({ scene3d }) => fieldOfViewOf(scene3d.camera) !== null,
                numberRow(
                    i18n.t("effects.perspective"),
                    { unit: "°", min: 1, max: 120 },
                    ({ scene3d }) => fieldOfViewOf(scene3d.camera) ?? 0,
                    withFieldOfView,
                ),
            ),
        ],
        depth: [...colorRow("depth", "extrusionColor"), sizeRow("depth", "extrusionHeight")],
        contour: [...colorRow("contour", "contourColor"), sizeRow("contour", "contourWidth")],
    };

    const sections = THREE_D_PARTS.map(({ part, label }) => [
        part,
        parts.section({
            label: i18n.t(label),
            choice: (own) => threeDChoice(part, own),
            choices: (value) => threeDChoices(part, value),
            onPick: (value) => change((own) => withThreeD(own, part, value)),
            rows: rowsOf[part],
            // An oblique camera has no angles.
            isBare: () => part === "rotation" && agreed(({ scene3d }) => turnOf(scene3d.camera) === null) !== false,
            onToggle: (expanded) => onToggle(part, expanded),
        }),
    ]);
    const material = parts.section({
        label: i18n.t("effects.material"),
        choice: materialChoice,
        choices: materialChoices,
        onPick: (value) => change((own) => withMaterial(own, value)),
        rows: [
            choiceRow(i18n.t("effects.lighting"), lightChoice, lightChoices, (own, rig) =>
                withLight(own, { rig: rig as PaintLightRigType }),
            ),
            numberRow(i18n.t("fill.angle"), { unit: "°", max: 359 }, lightAngle, withLightAngle),
        ],
        isShown: () => agreed(isLit) === true,
        onToggle: (expanded) => onToggle("material", expanded),
    });

    return {
        sections: { ...Object.fromEntries(sections), material } as Record<ThreeDSection, Section>,
        show: parts.show,
        destroy: parts.destroy,
    };
}
