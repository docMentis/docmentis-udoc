// Internal API — for the docMentis packages built on this one, not for hosts, and
// for their workers alone: it imports the engine, which reads an equation's LaTeX,
// and only a worker starts that. The editor names a shape by its text as the tools
// read it.
export { anyShape } from "./shapes.ts";
export { blocksOf, bodyStory, oneLine, paragraphText, readText } from "./text.ts";
