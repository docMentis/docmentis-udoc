/**
 * What dragging a motion path, and walking it the other way, make of it: a line,
 * a curve, a loop and one in pieces, on a slide wider than it is high.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Path, Point } from "@docmentis/udoc-wasm";

import {
    comesHome,
    pathBounds,
    pathCloses,
    pathEnd,
    pathHandles,
    pathHeading,
    pathStart,
    reversedPath,
    stretchedPath,
    turnedPath,
} from "../src/motion-path.ts";

const SLIDE = { width: 960, height: 540 };

const at = (x: number, y: number): Point => ({ x, y });
const move = (x: number, y: number) => ({ moveTo: at(x, y) });
const line = (x: number, y: number) => ({ lineTo: at(x, y) });
const curve = (one: Point, two: Point, end: Point) => ({ cubicTo: { control1: one, control2: two, end } });
const path = (...segments: Path["segments"]): Path => ({ segments });

const RIGHT = path(move(0, 0), line(0.25, 0));
/** Up and over to the right. */
const ARC = path(move(0, 0), curve(at(0.05, -0.2), at(0.15, -0.2), at(0.2, 0)));
/** A loop that starts at the top of it, as the engine's circle does. */
const LOOP = path(
    move(0, 0),
    curve(at(0.0345, 0), at(0.0625, 0.028), at(0.0625, 0.0625)),
    curve(at(0.0625, 0.097), at(0.0345, 0.125), at(0, 0.125)),
    curve(at(-0.0345, 0.125), at(-0.0625, 0.097), at(-0.0625, 0.0625)),
    curve(at(-0.0625, 0.028), at(-0.0345, 0), at(0, 0)),
    "close",
);
const TRIANGLE = path(move(0, 0), line(0.2, 0), line(0.1, 0.2), "close");
const PIECES = path(move(0, 0), line(0.1, 0), move(0.2, 0.1), line(0.3, 0.1));

const near = (one: Point, other: Point, said?: string) =>
    assert.ok(Math.hypot(one.x - other.x, one.y - other.y) < 1e-9, `${said ?? ""} ${JSON.stringify([one, other])}`);

/** How far `from` is from `to` on the slide, in points. */
const far = (from: Point, to: Point): number =>
    Math.hypot((to.x - from.x) * SLIDE.width, (to.y - from.y) * SLIDE.height);

test("a path ends where it was drawn to, or where it started", () => {
    near(pathEnd(RIGHT), at(0.25, 0));
    near(pathEnd(PIECES), at(0.3, 0.1));
    near(pathEnd(TRIANGLE), at(0, 0));
    assert.deepEqual([RIGHT, ARC, LOOP, TRIANGLE, PIECES].map(pathCloses), [false, false, true, true, false]);
    // One that comes back without saying so closes as well.
    assert.ok(pathCloses(path(move(0, 0), line(0.1, 0), line(0, 0))));
});

test("the box of a curve is that of the curve, not of its controls", () => {
    const { x0, y0, x1, y1 } = pathBounds(ARC);
    near(at(x0, y0), at(0, -0.15));
    near(at(x1, y1), at(0.2, 0));
    const loop = pathBounds(LOOP);
    assert.ok(Math.abs(loop.x0 + 0.0625) < 1e-9 && Math.abs(loop.y1 - 0.125) < 1e-9);
    // A quadratic curve goes half as far as its control.
    const quadratic = path(move(0, 0), { quadTo: { control: at(0.1, 0.2), end: at(0.2, 0) } });
    assert.ok(Math.abs(pathBounds(quadratic).y1 - 0.1) < 1e-9);
});

test("a path's arrow points the way it arrives, as the slide shows it", () => {
    const degrees = (of: Path) => Math.round((pathHeading(of, SLIDE) * 180) / Math.PI);
    assert.equal(degrees(RIGHT), 0);
    assert.equal(degrees(path(move(0, 0), line(0, 0.2))), 90);
    // As far across as down of a wide slide is flatter than 45 degrees.
    assert.equal(degrees(path(move(0, 0), line(0.2, 0.2))), 29);
    assert.equal(degrees(ARC), 66);
    // A curve whose last control is on its end arrives from the one before.
    assert.equal(degrees(path(move(0, 0), curve(at(0.1, 0), at(0.1, 0.1), at(0.1, 0.1)))), 90);
    // One that closes arrives by the line that closes it.
    assert.equal(degrees(TRIANGLE), -132);
});

test("turning a path takes its end there, its shape on the slide as it was", () => {
    const end = at(-0.1, 0.4);
    for (const [name, one] of Object.entries({ RIGHT, ARC, PIECES })) {
        const turned = turnedPath(one, end, SLIDE)!;
        near(pathEnd(turned), end, name);
        near(pathStart(turned), pathStart(one), name);
        assert.equal(turned.segments.length, one.segments.length);
    }
    // Every length grows alike.
    const turned = turnedPath(PIECES, end, SLIDE)!;
    const points = (of: Path) =>
        of.segments.map((segment) =>
            segment !== "close" && "moveTo" in segment ? segment.moveTo : (segment as { lineTo: Point }).lineTo,
        );
    const by = far(at(0, 0), end) / far(at(0, 0), pathEnd(PIECES));
    const [was, now] = [points(PIECES), points(turned)];
    for (const [i, j] of [
        [0, 1],
        [1, 2],
        [2, 3],
    ] as const) {
        assert.ok(Math.abs(far(now[i]!, now[j]!) - by * far(was[i]!, was[j]!)) < 1e-6);
    }
    // About its own start, wherever that is.
    const off = path(move(0.1, 0.1), line(0.2, 0.1));
    near(pathStart(turnedPath(off, end, SLIDE)!), at(0.1, 0.1));
});

test("a path that comes home is turned about the shape, by where it sets out", () => {
    assert.deepEqual([RIGHT, reversedPath(RIGHT), LOOP].map(comesHome), [false, true, false]);
    const from = at(0.1, 0.3);
    for (const one of [RIGHT, ARC, PIECES]) {
        const turned = turnedPath(reversedPath(one), from, SLIDE)!;
        near(pathStart(turned), from);
        near(pathEnd(turned), at(0, 0));
        assert.deepEqual(turned, reversedPath(turnedPath(one, from, SLIDE)!));
    }
});

test("Shift turns a path by steps of 45 degrees of the slide", () => {
    const up = pathEnd(turnedPath(RIGHT, at(0.01, -0.3), SLIDE, true)!);
    near(up, at(0, -0.3));
    const slant = pathEnd(turnedPath(RIGHT, at(0.2, 0.3), SLIDE, true)!);
    assert.ok(Math.abs(slant.x * SLIDE.width - slant.y * SLIDE.height) < 1e-9);
    assert.ok(slant.x > 0);
});

test("a path isn't turned to nowhere", () => {
    assert.equal(turnedPath(RIGHT, at(0.0005, 0), SLIDE), null);
    assert.equal(turnedPath(TRIANGLE, at(0.1, 0.1), SLIDE), null);
});

test("a closed path is stretched by the sides that stand off its start", () => {
    // Its start is at the middle of its top.
    assert.deepEqual(pathHandles(LOOP), ["e", "se", "s", "sw", "w"]);
    // And here at a corner.
    assert.deepEqual(pathHandles(TRIANGLE), ["e", "se", "s"]);
    // There and back has no height to stretch.
    assert.deepEqual(pathHandles(path(move(0, 0), line(0.2, 0), "close")), ["e"]);
});

test("a handle dragged goes where the pointer does, the start staying put", () => {
    for (const handle of pathHandles(LOOP)) {
        const to = at(handle.includes("w") ? -0.2 : 0.15, 0.4);
        const box = pathBounds(stretchedPath(LOOP, handle, to, SLIDE));
        const was = pathBounds(LOOP);
        if (handle.includes("e")) assert.ok(Math.abs(box.x1 - to.x) < 1e-9, handle);
        else if (handle.includes("w")) assert.ok(Math.abs(box.x0 - to.x) < 1e-9, handle);
        else assert.ok(Math.abs(box.x1 - was.x1) < 1e-9, handle);
        assert.ok(Math.abs(box.y1 - (handle.includes("s") ? to.y : was.y1)) < 1e-9, handle);
        assert.ok(Math.abs(box.y0) < 1e-9);
    }
    // Past the start it is the other way round.
    const over = pathBounds(stretchedPath(TRIANGLE, "s", at(0, -0.1), SLIDE));
    assert.ok(Math.abs(over.y0 + 0.1) < 1e-9 && Math.abs(over.y1) < 1e-9);
});

test("Shift stretches a closed path as much across as down", () => {
    for (const handle of pathHandles(LOOP)) {
        const box = pathBounds(stretchedPath(LOOP, handle, at(handle.includes("w") ? -0.2 : 0.2, 0.3), SLIDE, true));
        assert.ok(Math.abs((box.x1 - box.x0) / (box.y1 - box.y0) - 1) < 1e-9, handle);
        assert.ok(box.y1 > 0.125, handle);
    }
});

test("a closed path isn't stretched to nothing", () => {
    for (const keep of [false, true]) {
        const box = pathBounds(stretchedPath(LOOP, "se", at(0, 0), SLIDE, keep));
        assert.ok((box.x1 - box.x0) * SLIDE.width > 0.5, `${keep}`);
    }
});

test("a path reversed starts where it ended, and twice is as it was", () => {
    assert.deepEqual(reversedPath(RIGHT), path(move(0.25, 0), line(0, 0)));
    assert.deepEqual(reversedPath(ARC), path(move(0.2, 0), curve(at(0.15, -0.2), at(0.05, -0.2), at(0, 0))));
    assert.deepEqual(reversedPath(PIECES), path(move(0.3, 0.1), line(0.2, 0.1), move(0.1, 0), line(0, 0)));
    // One that closes goes round the other way from the same place.
    assert.deepEqual(reversedPath(TRIANGLE), path(move(0, 0), line(0.1, 0.2), line(0.2, 0), "close"));
    const quadratic = path(move(0, 0), { quadTo: { control: at(0.1, 0.2), end: at(0.2, 0) } });
    for (const one of [RIGHT, ARC, LOOP, TRIANGLE, PIECES, quadratic]) {
        assert.deepEqual(reversedPath(reversedPath(one)), one);
    }
});
