# @docmentis/udoc-tools

**Tools for AI agents and scripts to read and edit udoc documents.**

Each tool is a name, a description written for a model, and a JSON Schema of
its input: an entry in MCP's tool list, and in the Claude API's `tools` with
`inputSchema` named `input_schema`. A host lists the tools for the open
document, and runs a call in the worker that holds the document's session. A
tool edits through the session as any edit does, so its edits undo, save and
reach collaborators like any other.

Not published yet. Its tools so far:

- `get_editor_state` says what's open, its format and its file's name, and who
  else is editing it, each where they are: in a presentation the slide they're
  on and what they've selected, told by slide number, shape name and text, what the
  person means by "this"; in a workbook the sheet and the cells, by A1
  address; in a PDF, a Word document or an image, the page.
- `get_structure`, in a presentation, lists its slides in order, each with its
  number, id, title and slide layout, whether it's hidden, how many words its
  speaker notes hold and how many comment threads on it are open, with the
  presentation's sections, custom shows and slide size, read from each slide's
  model. It reads every slide, laying none out.
- `find_text` finds text in the document: each match with its page, or in a
  workbook its sheet and its cell, and the words around it.
- `find_and_replace_text` types new text over every match in a presentation or
  a Word document, as the editor's Replace All does, as one step to undo.

Others edit the document as the model works, and its parts load as a tool
first needs them, so a tool's description says what it costs and what can
change after it: a slide's number changes as slides move, its id never.

## In a host

```ts
import { callTool, listTools } from "@docmentis/udoc-tools";

// Anywhere: the tools to tell a model about.
const tools = listTools("presentation");

// In the worker that holds the session: run a call. It returns what the tool
// returns, typed by its name.
const { matches, more } = await callTool(session, "find_text", { query: "Q3 Results" });

// What the host knows of the document that the session doesn't goes with the
// call, for a tool to tell the model.
const state = await callTool(session, "get_editor_state", {}, { fileName: "Q3 review.pptx" });
```

Each tool declares its input and its output, and the list gives both as JSON
Schema. A call that fails rejects: with a `ToolError` for the tool's own
failure, its code one the tool declares in its `errors`, and with a `UDocError`
otherwise, saying why: no document open, no such tool, input its schema
rejects, or the engine failing. A host hands the model the output as JSON, or
the error's message, marked as an error.

A viewer lists the tools with `{ readOnly: true }`, so it offers only those that
read. That decides what is offered, and refuses nothing.

## License

MIT OR Apache-2.0
