# @docmentis/udoc-tools

**Tools for AI agents and scripts to read and edit udoc documents.**

Each tool is a name, a description written for a model, and a JSON Schema of
its input: an entry in MCP's tool list, and in the Claude API's `tools` with
`inputSchema` named `input_schema`. A host lists the tools for the open
document, and runs a call in the worker that holds the document's session. A
tool edits through the session as any edit does, so its edits undo, save and
reach collaborators like any other.

Not published yet, and it has no tools yet: this is its core, which lists the
tools, checks a call's input against its schema, and runs it.

## In a host

```ts
import { callTool, listTools } from "@docmentis/udoc-tools";

// Anywhere: the tools to tell a model about.
const tools = listTools("presentation");

// In the worker that holds the session: run a call.
const result = await callTool(session, call.name, call.input);
// result.text for a model, result.data for a program, and result.isError
// when the tool did nothing, with result.text saying why.
```

A viewer lists the tools with `{ readOnly: true }`, so it offers only those that
read. That decides what is offered, and refuses nothing.

## License

MIT OR Apache-2.0
