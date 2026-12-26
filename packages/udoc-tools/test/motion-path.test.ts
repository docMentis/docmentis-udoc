/**
 * What drawing a motion path, dragging it and walking it the other way make of it:
 * a line, a curve, a loop and one in pieces, on a slide wider than it is high.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { Path, PathSegment, Point } from "@docmentis/udoc-wasm";

import {
    comesHome,
    pathBounds,
    pathCloses,
    pathEnd,
    pathHandles,
    pathHeading,
    pathOf,
    pathStart,
    pathThrough,
    pointsOf,
    reversedPath,
    steppedTo,
    stretchedPath,
    thinned,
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

test("a path goes through the points it is drawn by, in lines", () => {
    const points = [at(0, 0), at(0.2, 0.1), at(0.2, 0.1), at(0.3, -0.1)];
    assert.deepEqual(pathThrough(points, SLIDE), path(move(0, 0), line(0.2, 0.1), line(0.3, -0.1)));
    assert.deepEqual(
        pathThrough(points, SLIDE, { closed: true }),
        path(move(0, 0), line(0.2, 0.1), line(0.3, -0.1), "close"),
    );
    // Drawn all the way back, it closes no further.
    assert.deepEqual(
        pathThrough([...points, at(0, 0)], SLIDE, { closed: true }),
        pathThrough(points, SLIDE, { closed: true }),
    );
    // There and back.
    assert.deepEqual(
        pathThrough([at(0, 0), at(0.2, 0)], SLIDE, { closed: true }),
        path(move(0, 0), line(0.2, 0), "close"),
    );
});

test("a curve goes through each of its points without a corner", () => {
    const points = [at(0, 0), at(0.01, 0.15), at(0.3, 0.2), at(0.35, -0.1)];
    for (const closed of [false, true]) {
        const { segments } = pathThrough(points, SLIDE, { curved: true, closed })!;
        const curves = segments.flatMap((segment) =>
            segment !== "close" && "cubicTo" in segment ? [segment.cubicTo] : [],
        );
        assert.deepEqual(
            curves.map(({ end }) => end),
            [...points.slice(1), ...(closed ? [points[0]] : [])],
        );
        assert.equal(segments.at(-1) === "close", closed);
        const angle = (from: Point, to: Point) =>
            Math.atan2((to.y - from.y) * SLIDE.height, (to.x - from.x) * SLIDE.width);
        curves.forEach(({ control2, end }, index) => {
            const next = curves[index + 1] ?? (closed ? curves[0] : undefined);
            if (next)
                assert.ok(Math.abs(angle(control2, end) - angle(end, next.control1)) < 1e-9, `${closed} ${index}`);
        });
        // It strays little from the box of its points, close ones before far ones too.
        const box = pathBounds({ segments });
        assert.ok(box.x0 > -0.06 && box.x1 < 0.42 && box.y0 > -0.18 && box.y1 < 0.28, JSON.stringify(box));
    }
    // Through two it is the line between them.
    assert.deepEqual(pathThrough([at(0, 0), at(0.2, 0)], SLIDE, { curved: true }), path(move(0, 0), line(0.2, 0)));
});

test("what is drawn on one spot is no path", () => {
    for (const points of [[], [at(0, 0)], [at(0, 0), at(0.0005, 0)]]) {
        for (const curved of [false, true]) assert.equal(pathThrough(points, SLIDE, { curved, closed: true }), null);
    }
});

test("a line drawn by hand keeps the points it needs", () => {
    // Along, with a tremor, then a corner and down.
    const across = Array.from({ length: 50 }, (_, i) => at(i / 200, (i % 2) / 1000));
    const down = Array.from({ length: 50 }, (_, i) => at(0.25, i / 200));
    const kept = thinned([...across, ...down], SLIDE, 1.5);
    assert.deepEqual(kept, [across[0], down[0], down.at(-1)]);
    // A circle keeps enough of its own to be one, its ends on each other or not.
    const round = Array.from({ length: 361 }, (_, i) => {
        const angle = (i * Math.PI) / 180;
        return at((100 * Math.cos(angle)) / SLIDE.width, (100 * Math.sin(angle)) / SLIDE.height);
    });
    const ring = thinned(round, SLIDE, 1.5);
    assert.ok(ring.length > 12 && ring.length < 40, String(ring.length));
    assert.deepEqual(thinned([at(0, 0)], SLIDE, 1), [at(0, 0)]);
});

test("a step is the nearest of eight directions on the slide", () => {
    near(steppedTo(at(0.1, 0.1), at(0.3, 0.12), SLIDE), at(0.3, 0.1));
    const slant = steppedTo(at(0, 0), at(-0.1, 0.2), SLIDE);
    assert.ok(Math.abs(slant.x * SLIDE.width + slant.y * SLIDE.height) < 1e-9 && slant.y > 0);
});

/** `points` as they are said, to a tenth of a point. */
const said = (points: readonly Point[]) =>
    points.map(({ x, y }) => [Math.round(x * SLIDE.width * 10) / 10, Math.round(y * SLIDE.height * 10) / 10]);

test("a path is said by the points it was drawn through, whichever way it goes", () => {
    const points = [at(0.2, 0.1), at(0.3, -0.1), at(0.1, -0.3)];
    for (const curved of [false, true]) {
        for (const closed of [false, true]) {
            const drawn = pathOf({ points, curved, closed }, SLIDE)!;
            const read = pointsOf(drawn, SLIDE)!;
            assert.deepEqual([said(read.points), !!read.curved, !!read.closed], [said(points), curved, closed]);
            assert.equal(read.backwards, undefined);
            const back = pathOf({ points, curved, closed, backwards: true }, SLIDE)!;
            const again = pointsOf(back, SLIDE)!;
            // Round and home is as good as the other way round, set out on from home.
            if (closed) assert.deepEqual(said(again.points), said([...points].reverse()));
            else assert.deepEqual([said(again.points), again.backwards], [said(points), true]);
            const twice = pathOf(again, SLIDE)!;
            near(pathStart(twice), pathStart(back));
            near(pathEnd(twice), pathEnd(back));
        }
    }
    assert.equal(pathOf({ points: [at(0, 0)] }, SLIDE), null);
});

test("a path that starts elsewhere says where", () => {
    const from = at(-0.2, 0.1);
    for (const curved of [false, true]) {
        for (const closed of [false, true]) {
            const points = [at(0.2, 0.1), at(0.3, -0.1), at(0.1, -0.3)];
            const drawn = pathOf({ from, points, curved, closed }, SLIDE)!;
            near(pathStart(drawn), from);
            near(pathEnd(drawn), closed ? from : points[2]!);
            const read = pointsOf(drawn, SLIDE)!;
            assert.deepEqual(
                [said([read.from!, ...read.points]), !!read.curved, !!read.closed, read.backwards],
                [said([from, ...points]), curved, closed, undefined],
            );
        }
    }
    // One that comes home is the way out walked back, which says the same.
    const home = pathOf({ from, points: [at(0.1, 0.1), at(0, 0)] }, SLIDE)!;
    const back = pointsOf(home, SLIDE)!;
    assert.deepEqual([said(back.points), back.from, back.backwards], [said([at(0.1, 0.1), from]), undefined, true]);
    assert.deepEqual(pathOf(back, SLIDE), home);
    assert.equal(pathOf({ from, points: [from] }, SLIDE), null);
});

test("a path drawn otherwise is said by points enough to go as it does", () => {
    // A quarter of a circle of 200 points, there and on in a line.
    const [w, h, k] = [200 / SLIDE.width, 200 / SLIDE.height, 0.5523];
    const arc: PathSegment = {
        cubicTo: { control1: at(w * k, 0), control2: at(w, h * (1 - k)), end: at(w, h) },
    };
    const read = pointsOf(path(move(0, 0), arc, line(w, 2 * h)), SLIDE)!;
    assert.equal(read.curved, undefined);
    assert.ok(read.points.length > 4 && read.points.length < 20, String(read.points.length));
    for (const { x, y } of read.points.slice(0, -1)) {
        const off = Math.hypot(x * SLIDE.width, y * SLIDE.height - 200) - 200;
        assert.ok(Math.abs(off) < 0.2, String(off));
    }
    near(read.points.at(-1)!, at(w, 2 * h));
    // However much it wriggles, no more than an answer can hold.
    const wriggle = Array.from({ length: 400 }, (_, i) => at((i + 1) / 500, i % 2 ? 0.05 : -0.05));
    assert.ok(pointsOf(pathOf({ points: wriggle }, SLIDE)!, SLIDE)!.points.length <= 50);
});

test("a path in pieces isn't said", () => {
    assert.equal(pointsOf(path(move(0, 0), line(0.2, 0.2), move(0.3, 0.3), line(0.4, 0.4)), SLIDE), null);
    assert.equal(pointsOf({ segments: [] }, SLIDE), null);
});
