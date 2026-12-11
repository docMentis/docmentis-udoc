import Anthropic from "@anthropic-ai/sdk";
import { agentBriefing, listGuides, parseSource, readGuide, toolContent } from "@docmentis/udoc-editor";
import type { Guide, ToolContent, ToolSource, UDocBase, UDocType } from "@docmentis/udoc-editor";
import MarkdownIt from "markdown-it";
import { h, svg } from "../dom.js";
import { ICONS } from "../icons.js";
import { showSource } from "./citation.js";
import type { Neighbor, Shown } from "./citation.js";

/**
 * The visitor's API key, under this name in the storage they pick: this tab's
 * session storage, gone with the tab, or this browser's local storage, kept
 * until they forget it.
 */
const KEY_ITEM = "udoc-demo:anthropic-api-key";

/** Where the visitor makes a Claude API key. */
const KEYS_URL = "https://platform.claude.com/settings/keys";

/** The visitor's API key, from the storage they kept it in; none before they give one. */
function storedKey(): string | null {
    return sessionStorage.getItem(KEY_ITEM) ?? localStorage.getItem(KEY_ITEM);
}

/** Forget the visitor's API key, from either storage. */
function forgetKey(): void {
    sessionStorage.removeItem(KEY_ITEM);
    localStorage.removeItem(KEY_ITEM);
}

/**
 * Claude's replies, which are markdown. HTML in them stays text, as
 * markdown-it leaves it by default, and a link goes only where a link should,
 * never to a script.
 */
const markdown = new MarkdownIt({ linkify: true });
// A link opens beside the demo, not over it.
markdown.renderer.rules["link_open"] = (tokens, index, options, _env, self) => {
    tokens[index]!.attrSet("target", "_blank");
    tokens[index]!.attrSet("rel", "noopener noreferrer");
    return self.renderToken(tokens, index, options);
};

/**
 * What's the demo's own, after the briefing: whose copy the tools edit, how
 * long a reply is, and the sources the reads give, to cite.
 */
const HOST =
    "## In this demo\n\n" +
    "You co-edit the document with the person you're talking to. Your tools read and edit your own copy of it, " +
    "kept in step with theirs, so they see each edit as you make it. Keep your replies short.\n\n" +
    "The tools that read the document give the text they read as search results, after all the tool results. " +
    "A tool's JSON names each where it belongs there, numbered on from one tool result to the next: " +
    "`[source 1]` for the first search result after them. When you tell the person what the document says, or " +
    "review it, cite the text each point is about: they can click a citation to see it in the document.";

/** Where a citation's chip goes in a reply's markdown, as it's rendered: its number between these. */
const CHIP_OPEN = "\uE000";
const CHIP_CLOSE = "\uE001";
const CHIP = /\uE000(\d+)\uE001/g;

/** The demo's own tool, beside the document's: it reads Claude a guide. */
const READ_GUIDE = "read_guide";

/** The tool that reads Claude one of `guides`, which its description lists, each with when to read it. */
function guideTool(guides: Guide[]): Anthropic.Beta.BetaTool {
    return {
        name: READ_GUIDE,
        description:
            "Reads a guide to doing a kind of task well in docMentis. Read one before a task it covers:\n" +
            guides.map(({ name, description }) => `- ${name}: ${description}`).join("\n"),
        input_schema: {
            type: "object",
            properties: { name: { type: "string", enum: guides.map(({ name }) => name), description: "Its name." } },
            required: ["name"],
            additionalProperties: false,
        },
        eager_input_streaming: true,
    };
}

/** A citation of a source a read gave, as Claude makes one. */
type Citation = Anthropic.Beta.BetaCitationSearchResultLocation;

/**
 * The AI panel for the Co-edit with AI demo mode: a chat with Claude, on the
 * visitor's own API key, that reads and edits the document with the tools
 * `ai`, the AI's own editor, lists and calls. A citation in a reply shows the
 * text it cites in `user`, the person's editor. Demo code, not part of the
 * editor.
 */
export function aiPanel(ai: Promise<UDocBase>, user: Promise<UDocBase>): HTMLElement {
    const log = h("div", { class: "chat-log" });
    const input = h("textarea", { class: "chat-input", rows: 3, placeholder: "Ask Claude about the document" });
    const send = h("button", { class: "chat-send", type: "submit" }, "Send");
    const chat = h("form", { class: "chat-form" }, input, send);
    const keyInput = h("input", {
        class: "chat-input",
        type: "password",
        placeholder: "sk-ant-…",
        autocomplete: "off",
        spellcheck: "false",
        required: true,
    });
    const keyError = h("p", { class: "key-error", role: "alert" });
    // With no key, a dialog over the chat asks for one, and where to keep it.
    const keyForm = h(
        "form",
        { class: "key-dialog", role: "dialog", "aria-label": "Your Claude API key" },
        h(
            "div",
            { class: "key-intro" },
            svg(ICONS.sparkle, "0 0 24 24", "key-icon"),
            h("h2", { class: "key-title" }, "Add your Claude API key"),
            h(
                "p",
                { class: "key-lead" },
                "Claude reads and edits this document with you, on your own Claude API key. Paste it here to get started.",
            ),
        ),
        h("label", { class: "key-field" }, h("span", { class: "key-label" }, "Claude API key"), keyInput),
        h(
            "p",
            { class: "key-hint" },
            "No key yet? ",
            h(
                "a",
                { href: KEYS_URL, target: "_blank", rel: "noopener noreferrer" },
                "Create one in the Claude Console",
            ),
            ".",
        ),
        h(
            "fieldset",
            { class: "key-where" },
            h("legend", { class: "key-label" }, "Where to keep it"),
            keyChoice("session", "This tab only", "Session storage: forgotten when you close the tab.", true),
            keyChoice("local", "This browser", "Local storage: remembered on this device until you forget it."),
        ),
        h(
            "p",
            { class: "key-private" },
            svg(ICONS.lock),
            h(
                "span",
                {},
                h("strong", {}, "Your key is never sent to docMentis. "),
                "It stays in your browser, which talks to the Claude API directly: the key is only ever between you and Claude.",
            ),
        ),
        keyError,
        h("button", { class: "chat-send key-start", type: "submit" }, "Start chatting"),
    );
    const keyOverlay = h("div", { class: "key-overlay" }, keyForm);
    const forget = h(
        "button",
        { class: "chat-forget", type: "button", title: "Forget your Claude API key in this browser" },
        "Forget key",
    );
    /** The conversation so far, as the Claude API takes it. */
    const messages: Anthropic.Beta.BetaMessageParam[] = [];
    /** Each reply's citations, its chips numbering them from 1. */
    const citations = new WeakMap<Element, Citation[]>();

    function say(kind: string, text: string): HTMLElement {
        const line = h("div", { class: `chat-msg ${kind}` }, text);
        log.appendChild(line);
        log.scrollTop = log.scrollHeight;
        return line;
    }

    /**
     * A tool call, folded to its name and input on one line; unfolded, its
     * input and what it gave back, its pictures and the sources it read among
     * it, numbered from `firstSource` as its JSON numbers them, or its error,
     * in full.
     */
    function sayTool(name: string, input: unknown, content: ToolContent[], failed: boolean, firstSource: number): void {
        const parts = content.flatMap((part, index) => {
            if (part.type === "image") {
                return [
                    h("img", {
                        class: "chat-tool-image",
                        src: `data:${part.mimeType};base64,${part.data}`,
                        alt: `image ${index}`,
                    }),
                ];
            }
            // The sources, all in one, after the JSON that names them.
            if (part.type === "source") return [];
            // A document tool gives back JSON; an error, or a guide's markdown, is shown as it is.
            return [
                h("pre", { class: "chat-tool-body" }, failed || name === READ_GUIDE ? part.text : pretty(part.text)),
            ];
        });
        const sources = content.filter((part) => part.type === "source");
        if (sources.length > 0) {
            const said = sources.map(
                ({ title, source, text }, index) => `[source ${firstSource + index}] ${title} · ${source}\n${text}`,
            );
            parts.push(h("pre", { class: "chat-tool-body" }, said.join("\n\n")));
        }
        const call = h(
            "details",
            { class: failed ? "chat-msg tool failed" : "chat-msg tool" },
            h(
                "summary",
                { class: "chat-tool-head" },
                svg(ICONS.chevronRight),
                h("span", { class: "chat-tool-name" }, name),
                h("span", { class: "chat-tool-input" }, JSON.stringify(input)),
            ),
            h("pre", { class: "chat-tool-body" }, JSON.stringify(input, null, 2)),
            ...parts,
        );
        log.appendChild(call);
        log.scrollTop = log.scrollHeight;
    }

    /** Show the chat, or, with no key to run on, the dialog over it that asks for one, saying `error` if there's one. */
    function showForm(error = ""): void {
        const missing = storedKey() === null;
        keyOverlay.hidden = !missing;
        forget.hidden = missing;
        log.inert = chat.inert = missing;
        keyError.textContent = error;
    }

    keyForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const key = keyInput.value.trim();
        if (!key) return;
        const local = new FormData(keyForm).get("key-where") === "local";
        forgetKey();
        (local ? localStorage : sessionStorage).setItem(KEY_ITEM, key);
        keyInput.value = "";
        showForm();
        input.focus();
    });

    forget.addEventListener("click", () => {
        forgetKey();
        showForm();
        keyInput.focus();
    });

    /**
     * Render `content`, a reply as it streams in, into `reply`: its text as
     * markdown, each text Claude cites followed by a chip per source it cites,
     * numbered in the order the reply first cites them.
     */
    function renderReply(reply: HTMLElement, content: readonly Anthropic.Beta.BetaContentBlock[]): void {
        const cited: Citation[] = [];
        let text = "";
        for (const block of content) {
            if (block.type !== "text") continue;
            const chips = new Set<number>();
            for (const citation of block.citations ?? []) {
                if (citation.type !== "search_result_location") continue;
                const index = cited.findIndex((other) => sameCitation(other, citation));
                chips.add(index >= 0 ? index : cited.push(citation) - 1);
            }
            // Its chips follow what it says, ahead of the space that ends it.
            const own = block.text.replace(/[\uE000\uE001]/g, "");
            const end = own.trimEnd().length;
            text += own.slice(0, end) + [...chips].map((n) => CHIP_OPEN + n + CHIP_CLOSE).join("") + own.slice(end);
        }
        reply.innerHTML = markdown
            .render(text)
            .replace(
                CHIP,
                (_, n: string) => `<button type="button" class="chat-cite" data-cite="${n}">${Number(n) + 1}</button>`,
            );
        for (const chip of reply.querySelectorAll<HTMLButtonElement>(".chat-cite")) {
            const { title, cited_text } = cited[Number(chip.dataset["cite"])]!;
            chip.title = chip.dataset["title"] = `${title ?? "Source"}: “${clip(cited_text)}”`;
        }
        citations.set(reply, cited);
    }

    /**
     * The conversation's search results, in the order a citation counts them:
     * after its tool results or in them.
     */
    function searchResults(): Anthropic.Beta.BetaSearchResultBlockParam[] {
        const results: Anthropic.Beta.BetaSearchResultBlockParam[] = [];
        for (const { content } of messages) {
            if (!Array.isArray(content)) continue;
            for (const block of content) {
                const parts = block.type === "tool_result" && Array.isArray(block.content) ? block.content : [block];
                for (const part of parts) if (part.type === "search_result") results.push(part);
            }
        }
        return results;
    }

    /**
     * Show the person, in their editor, the text `citation` cites: the blocks
     * of its search result it cites, each a paragraph or a line of the text
     * read, or what an edit has made of them; and, where none of them is
     * found, where they were: where the line read just after them in their
     * story starts, or where the one just before ends. A search result that's
     * no longer the one the citation names, as when a turn that failed has
     * gone from the conversation, gives only the text it cites. A chip whose
     * text the document says differently now says so, and one whose text it
     * no longer says is marked.
     */
    async function showCitation(citation: Citation, chip: HTMLElement): Promise<void> {
        const results = searchResults();
        const result = results[citation.search_result_index];
        const named = result?.source === citation.source ? result : undefined;
        const parts = named
            ? named.content.slice(citation.start_block_index, citation.end_block_index).map(({ text }) => text)
            : [citation.cited_text];
        let shown: Shown = "gone";
        try {
            const around = named ? neighbors(results, named, citation) : {};
            shown = await showSource(await user, citation.source, parts, around);
        } catch (error) {
            console.warn("udoc-demo: couldn't show a citation", error);
        }
        chip.classList.toggle("stale", shown === "gone");
        chip.title =
            shown === "cited"
                ? (chip.dataset["title"] ?? "")
                : shown === "changed"
                  ? "The document says this differently now: this is what it says there"
                  : "The document doesn't say this now";
    }

    log.addEventListener("click", (event) => {
        const chip = (event.target as Element).closest<HTMLElement>(".chat-cite");
        const reply = chip?.closest(".chat-msg");
        const citation = reply && citations.get(reply)?.[Number(chip!.dataset["cite"])];
        if (citation) void showCitation(citation, chip!);
    });

    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            chat.requestSubmit();
        }
    });

    chat.addEventListener("submit", async (event) => {
        event.preventDefault();
        const text = input.value.trim();
        if (!text || send.disabled) return;
        input.value = "";
        say("user", text);
        send.disabled = true;
        // A turn that fails leaves no trace in the conversation, which the
        // next request must send whole and valid.
        const start = messages.length;
        try {
            messages.push({ role: "user", content: text });
            await converse(await ai);
        } catch (error) {
            messages.length = start;
            if (error instanceof Anthropic.AuthenticationError) {
                forgetKey();
                showForm("Claude didn't accept that key. Check it, or create another, and paste it again.");
                keyInput.focus();
            }
            say("note", error instanceof Error ? error.message : String(error));
        } finally {
            send.disabled = false;
        }
    });

    /** Ask Claude, run the tools it calls on `editor`, and repeat until it has answered. */
    async function converse(editor: UDocBase): Promise<void> {
        const client = new Anthropic({ apiKey: storedKey(), dangerouslyAllowBrowser: true });
        const tools = await editor.listTools();
        // There are tools only for a document the engine opened, so with them the doc type is the engine's.
        const docType = tools.length > 0 ? (editor.docType as UDocType) : null;
        const guides = docType !== null ? listGuides(docType) : [];
        const system = [
            ...(docType !== null ? [agentBriefing(docType)] : []),
            HOST + (guides.length > 0 ? ` Before a task a guide covers, read it with ${READ_GUIDE}.` : ""),
        ].join("\n\n");
        for (;;) {
            const reply = say("assistant", "");
            // The reply so far, rendered at most once a frame as it streams in.
            let content: Anthropic.Beta.BetaContentBlock[] = [];
            let frame = 0;
            const render = () => {
                cancelAnimationFrame(frame);
                frame = 0;
                renderReply(reply, content);
                log.scrollTop = log.scrollHeight;
            };
            const stream = client.beta.messages.stream({
                model: "claude-opus-5-5",
                max_tokens: 64000,
                system,
                tools: [
                    ...tools.map(({ name, description, inputSchema }) => ({
                        name,
                        description,
                        input_schema: inputSchema,
                        eager_input_streaming: true,
                    })),
                    ...(guides.length > 0 ? [guideTool(guides)] : []),
                ],
                messages,
                cache_control: { type: "ephemeral" },
                betas: ["server-side-fallback-2026-07-01"],
                fallbacks: "default",
            });
            // Its text and the citations in it, as each arrives.
            stream.on("streamEvent", (event, snapshot) => {
                if (event.type !== "content_block_delta") return;
                if (event.delta.type !== "text_delta" && event.delta.type !== "citations_delta") return;
                content = snapshot.content;
                frame ||= requestAnimationFrame(render);
            });
            const message = await stream.finalMessage().finally(() => {
                content = stream.currentMessage?.content ?? content;
                if (content.some((block) => block.type === "text" && block.text)) render();
                else reply.remove();
            });
            if (message.stop_reason !== "end_turn" && message.stop_reason !== "tool_use") {
                throw new Error(
                    message.stop_reason === "refusal"
                        ? "Claude declined to answer that."
                        : `Claude stopped early (${message.stop_reason}).`,
                );
            }
            messages.push({ role: "assistant", content: message.content });
            if (message.stop_reason === "end_turn") return;

            const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
            // The text the tools read, cited as search results, which the API
            // takes after the tool results: a tool result that holds one holds
            // nothing else. The tools' JSON numbers them on across the turn.
            const sources: Anthropic.Beta.BetaSearchResultBlockParam[] = [];
            for (const block of message.content) {
                if (block.type !== "tool_use") continue;
                const firstSource = sources.length + 1;
                let content: ToolContent[];
                let failed = false;
                try {
                    content =
                        block.name === READ_GUIDE
                            ? [{ type: "text", text: readGuide(String((block.input as { name?: unknown }).name)) }]
                            : // Its pictures given as pictures, which Claude sees.
                              toolContent(
                                  await editor.callTool(block.name, block.input, {
                                      agentName: "Claude",
                                      // Its own headless editor, joined to the user's.
                                      mode: "dedicated",
                                  }),
                                  { firstSource },
                              );
                } catch (error) {
                    content = [{ type: "text", text: error instanceof Error ? error.message : String(error) }];
                    failed = true;
                }
                sayTool(block.name, block.input, content, failed, firstSource);
                results.push({
                    type: "tool_result",
                    tool_use_id: block.id,
                    content: content.flatMap((part) => (part.type === "source" ? [] : [blockOf(part)])),
                    is_error: failed,
                });
                for (const part of content) if (part.type === "source") sources.push(searchResultOf(part));
            }
            messages.push({ role: "user", content: [...results, ...sources] });
        }
    }

    showForm();
    const head = h(
        "div",
        { class: "chat-head" },
        h(
            "div",
            { class: "chat-title-row" },
            svg(ICONS.sparkle, "0 0 24 24", "chat-spark"),
            h("span", { class: "chat-title" }, "AI Assistant"),
            forget,
        ),
    );
    return h("div", { class: "chat-panel" }, head, log, chat, keyOverlay);
}

/** One of the key dialog's choices of where to keep the key: `storage`, its `title` and what it means. */
function keyChoice(storage: string, title: string, hint: string, checked = false): HTMLElement {
    return h(
        "label",
        { class: "key-choice" },
        h("input", { type: "radio", name: "key-where", value: storage, checked }),
        h("span", {}, h("span", { class: "key-choice-title" }, title), h("span", { class: "key-choice-hint" }, hint)),
    );
}

/** `json` laid out to read, two spaces an indent. */
function pretty(json: string): string {
    return JSON.stringify(JSON.parse(json), null, 2);
}

/** `part` of what a tool gave back, its text or a picture, as the Claude API takes it in a tool result. */
function blockOf(
    part: Exclude<ToolContent, ToolSource>,
): Anthropic.Beta.BetaTextBlockParam | Anthropic.Beta.BetaImageBlockParam {
    if (part.type === "text") return { type: "text", text: part.text };
    const mediaType = part.mimeType as Anthropic.Beta.BetaBase64ImageSource["media_type"];
    return { type: "image", source: { type: "base64", media_type: mediaType, data: part.data } };
}

/** A source a tool read, as a search result Claude can cite: a block per paragraph or line, each what a citation cites whole. */
function searchResultOf(part: ToolSource): Anthropic.Beta.BetaSearchResultBlockParam {
    const lines = part.text.split(/[\n\f\v]/).filter((line) => line.trim());
    return {
        type: "search_result",
        source: part.source,
        title: part.title,
        content: lines.map((line) => ({ type: "text", text: line })),
        citations: { enabled: true },
    };
}

/**
 * The lines read just before and just after the blocks of `result` that
 * `citation` cites, in their story: the blocks beside them in `result`, else
 * the last of the text of `results` in the same story that ends nearest
 * before them, and the first of the one that starts nearest after them.
 */
function neighbors(
    results: readonly Anthropic.Beta.BetaSearchResultBlockParam[],
    result: Anthropic.Beta.BetaSearchResultBlockParam,
    citation: Citation,
): { before?: Neighbor | undefined; after?: Neighbor | undefined } {
    const line = (of: Anthropic.Beta.BetaSearchResultBlockParam, block: { text: string } | undefined) =>
        block && { source: of.source, text: block.text };
    const where = parseSource(result.source);
    const start = where?.start ?? 0;
    const end = where?.end ?? Infinity;
    const inStory = results.flatMap((other) => {
        const at = parseSource(other.source);
        return other !== result && at?.story !== undefined && at.story === where?.story
            ? [{ other, start: at.start ?? 0, end: at.end ?? Infinity }]
            : [];
    });
    const [before] = inStory.filter((other) => other.end <= start).sort((a, b) => b.end - a.end);
    const [after] = inStory.filter((other) => other.start >= end).sort((a, b) => a.start - b.start);
    return {
        before:
            line(result, result.content[citation.start_block_index - 1]) ??
            (before && line(before.other, before.other.content.at(-1))),
        after:
            line(result, result.content[citation.end_block_index]) ??
            (after && line(after.other, after.other.content[0])),
    };
}

/** Whether `a` and `b` cite the same blocks of the same search result. */
function sameCitation(a: Citation, b: Citation): boolean {
    return (
        a.search_result_index === b.search_result_index &&
        a.start_block_index === b.start_block_index &&
        a.end_block_index === b.end_block_index
    );
}

/** `text` on one line, cut short past a hundred and twenty characters. */
function clip(text: string): string {
    const line = text.replace(/\s+/g, " ").trim();
    return line.length > 120 ? `${line.slice(0, 119)}…` : line;
}
