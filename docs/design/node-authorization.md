# Node Authorization

udoc-server asks its host whether a request may do what it asks, through one option,
`authorize`, and enforces the answer. Who is asking, and what they may do, stay the
host's: it has the users, the sessions and the roles, and the server keeps none. So
there is no authentication here, and no policy.

## Why not a gate in front

A host can guard `handleRequest` and `handleUpgrade` from outside, by the request's URL,
and before `authorize` had to. That falls short in four ways:

- **It parses the server's URLs again.** The router ignores a doubled or trailing `/`,
  and `…/package` means `main`'s. A gate that reads a URL any other way checks one
  branch and lets through another.
- **A path doesn't say everything.** `POST …/branches/:branch/merge?from=:source` reads
  one branch and writes another.
- **A new route is the gate's to notice.** Nothing tells a host that a release added one.
- **A refused upgrade looks like a lost connection.** A browser reports a `403` to an
  upgrade as close code `1006`, which a collaboration once joined rejoins after, so a
  client whose access ended retries for as long as it is open.

## The API

```ts
interface UDocServerOptions {
    /** Absent, every request may do what it asks. */
    authorize?: Authorize;
}

/** Whether `request` may have `access`. */
type Authorize = (access: Access, request: IncomingMessage) => Authorization | Promise<Authorization>;

/** One thing a request asks to do. */
type Access =
    /** Keep a new document, or, with `document`, start a branch of that one. */
    | { action: "create"; document?: string }
    /** Read a branch as it is now, or a version as it was; with neither, what is the whole document's. */
    | { action: "read"; document: string; branch?: string; version?: number }
    | { action: "edit"; document: string; branch: string }
    /** Delete a branch, or, without one, the document. */
    | { action: "delete"; document: string; branch?: string };

type Authorization = { effect: "allow" } | { effect: "deny"; code: "unauthenticated" | "forbidden" | "notFound" };
```

The types are in `udoc-server`'s `authorize.ts`. `Access` holds the ids the server acts on, `main` written out where a path leaves it
unsaid. `request` is there to say who is asking, by its cookies or headers.

The answer is an object, not a boolean, so an allow can later carry limits: a limit is a
field of `allow`, since several can hold at once ([Redaction](#redaction) is the first).

**An answer the server doesn't wholly understand is no access.** An effect, a code or a
key it doesn't know, or an `authorize` that throws, is logged and answered as the
server's own failure. Otherwise a server older than a limit would ignore it and serve
everything. The types can't see to that: a host may be JavaScript.

A host's `authorize` denies by default in the same way: a later release may add an action.

## What each route asks

| request                                                                     | asks                                              |
| --------------------------------------------------------------------------- | ------------------------------------------------- |
| `POST /documents`                                                           | `create`                                          |
| `GET …/original`, `…/branches`, `…/versions`, `…/checkpoints`               | `read` the document                               |
| a branch's `package/…`, `layout/…`, `file.:format`, `automation`            | `read` the branch                                 |
| a version's `package/…`, `file.:format`, `automation`                       | `read` the version                                |
| a branch's `collaboration`, `fill`, `POST …/versions`; `POST …/checkpoints` | `edit` the branch                                 |
| `POST …/branches/:branch/merge?from=:source`                                | `read` the source, then `edit` the branch         |
| `POST …/versions/:version/branches`                                         | `read` the version, then `create` in the document |
| a branch's or a version's `instances`                                       | `read` it, then `create`                          |
| `DELETE …/branches/:branch`, `DELETE /documents/:id`                        | `delete`                                          |

- **A route declares what it asks**, as a required part of its entry in the route table
  (`ServedRoute`'s `asks`), so a route added without it doesn't compile. What answers
  every route (`route.ts`) does the asking, so no handler can forget to.
- **It is asked once the route is known, and before any work**: before the body is read,
  the store is touched or a session is opened, so a denied request spends no permit. A
  path no route has is still `404`, and an id the server couldn't have minted is `404`
  without asking.
- **Every access is needed.** They are asked in order, and the first denial answers.
- **It is asked for every request.** Opening a document is many, a `batch` at a time, so
  `authorize` has to be quick. The server caches no answer: only the host knows when one
  stops holding.
- **`edit` gives the content too.** Joining a collaboration sends the client the
  branch's edits, so a host that allows `edit` should allow `read`.
- **A branch's log holds its history**, what was deleted included. A version's package
  has no log, so a reader who should see only what was published gets `read` on a version.

The sessions the server opens over its own store read it in-process, past no route, and
ask nothing.

## A refusal

| code              | request | collaboration closed with |
| ----------------- | ------- | ------------------------- |
| `unauthenticated` | `401`   | `4004`                    |
| `forbidden`       | `403`   | `4005`                    |
| `notFound`        | `404`   | `4000`                    |
| no usable answer  | `500`   | `1011`                    |

`notFound` is for a document whose existence is itself private. A host that denies a
document it doesn't know the same way answers the same for both, so the two can't be told
apart.

A refused upgrade is taken and then closed with its code, as the server's other refusals
are ([Node Collaboration](node-collaboration.md)), since a browser can't read the answer
to an upgrade it isn't given. `udoc-ui` rejoins after neither `4004` nor `4005`, so the
collaboration ends with `"collaboration:failed"` and the code. It does rejoin after
`1011`, which suits a host whose database was briefly away. A refused request rejects
with a `UDocError`, whose codes are the engine's and have none for `unauthenticated` or
`forbidden`: both are `io` there, its message giving the status, whether the engine was
denied an open or `udoc-ui` a save (`app/remote.ts`).

A client may go while the host is asked. A reset of its connection is heard, where
unheard it would end the process, and one already gone is never taken into a
collaboration, which would wait on it to leave for good.

## The command

The `udoc-server` command is a host with no users, so its `authorize` (`own-origin.ts`)
allows everything but a write, any access that isn't a `read`, from a web page of another
origin. A browser lets any page send an upload, or open a WebSocket, to any server it
reaches, one on loopback too, and keeps from the page only the answers it may not read.
So reads need no check, and a client that sends no `Origin` is no browser.

The server's own origin is the one its request's `Host` names, or the one `--origin`
gives, and then no other. A proxy that rewrites `Host` needs it given: Chrome marks a
`fetch` with `Sec-Fetch-Site` and a WebSocket with nothing, so a join by the server's own
page through such a proxy looks just like another site's. A denial is logged with both
origins, since whoever runs the server is the one who can tell.

`Host` alone doesn't stop a page whose own name was made to resolve to the server (DNS
rebinding), which is of the origin it names. `--origin` stops its writes.

## Limits

- **A join is asked once.** Access taken away later holds until the client's connection
  ends; its rejoin is asked again.
- **Joining is editing.** No client watches a branch live without being able to change it.
- **Any edit.** The server can't tell a comment or a tracked change from another edit,
  so there is no "may only suggest".
- **Who made a document.** `create` is asked before the id is minted. A host that records
  its maker reads the id from the answer or from its `DocumentStore`, as today.
- **Opaque parts are the document's.** A picture one branch brought is kept for all of
  them, so a reader of another branch who knows its id can read it.
- **Cookies, in practice.** `udoc-ui` has no option to add a header to its requests, and a
  browser's WebSocket can't carry one. A session cookie on the server's own origin
  reaches every request. A browser lets any site open a WebSocket to any other, so the
  cookie has to be `SameSite`, or `authorize` to check the request's `Origin`.

## Redaction

Not designed, only allowed for: what the types above have to leave room for. A host
would let someone read a document with parts of it removed, depending on who they are.
The condition is the host's, evaluated in `authorize`; the server is told only what to
remove, as plain data it can compare and key a cache by:

```ts
| { effect: "allow"; redact?: Redaction[] }
```

What it needs:

- **An engine operation that removes content.** The engine draws a PDF's redaction
  annotation and removes nothing under it. It has to reach what a page doesn't show too:
  alternative text, notes, comments, tracked changes, a chart's workbook, a template's
  data.
- **A redacted copy.** A client streams the document's parts as they are kept
  ([Node Streaming](node-streaming.md)), so removal in the browser would be no removal.
  The server makes a package with the content gone, keeps it by document, version and
  redactions, and serves that. Making one opens a session, so it spends a permit.
- **Nothing read from behind the copy.** A part the head lacks is read from what is kept
  for the document, then from earlier versions, and a save can write over the original
  upload. Either would bring back what was removed.
- **Versions only, at first.** A version never changes, so neither does its copy. A
  branch does, and its edit log holds the text as it was typed.
- **Refusal by default.** A redacted `read` is refused by every route that doesn't
  declare it can honor one: to begin with, all but a version's `package` and
  `file.:format`. The original, merges, instances and new branches would each carry the
  content out.

Open: what a `Redaction` names (ids, ranges of text, areas of a page, or a pattern such
as an account number), and what happens to a reader whose redactions change while they
have the document open.

## Not built

- Redaction, as above.
- Shockwave on `authorize`. It still guards udoc-server with a gate of its own, by URL.
- Closing a client's connection when its access ends, and a client that joins to read
  alone. Only the server can do either, and each would add to the types here.

## Tests

`udoc-server`'s own tests ask for each row of the table on a fake session, allowed and
denied, and give the answers the server can't read, a limit it doesn't know among them;
join denied, and leave while the host is asked; and write from pages of other origins
under the command's `authorize`.
