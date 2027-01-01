/** What sets this copy of the package apart from another on the page, as where the viewer
 *  and the editor are bundled apart: each counts from 1. */
const COPY = Math.random().toString(36).slice(2, 8);

let count = 0;

/**
 * An id that no other element on the page has, with `name` in it to say what it is for.
 * Each id of ours is one, or starts with one: a page may hold several viewers and editors,
 * and a label, a mask or a screen reader goes to the first element with the id it is given.
 */
export const uniqueId = (name: string): string => `udoc-${name}-${COPY}-${++count}`;
