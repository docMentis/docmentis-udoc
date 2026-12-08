import Anthropic from "@anthropic-ai/sdk";
import { agentBriefing, listGuides, readGuide, toolContent } from "@docmentis/udoc-editor";
import type { Guide, ToolContent, UDocBase, UDocType } from "@docmentis/udoc-editor";
import MarkdownIt from "markdown-it";
import { h, svg } from "../dom.js";
import { ICONS } from "../icons.js";

/** Where the visitor's API key is kept: this tab's session storage, gone with the tab. */
const KEY_ITEM = "udoc-demo:anthropic-api-key";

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

/** What's the demo's own, after the briefing: whose copy the tools edit, and how long a reply is. */
const HOST =
    "## In this demo\n\n" +
    "You co-edit the document with the person you're talking to. Your tools read and edit your own copy of it, " +
    "kept in step with theirs, so they see each edit as you make it. Keep your replies short.";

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

/**
 * The AI panel for the Co-edit with AI demo mode: a chat with Claude, on the
 * visitor's own API key, that reads and edits the document with the tools
 * `ai`, the AI's own editor, lists and calls. Demo code, not part of the editor.
 */
export function aiPanel(ai: Promise<UDocBase>): HTMLElement {
    const log = h("div", { class: "chat-log" });
    const input = h("textarea", { class: "chat-input", rows: 3, placeholder: "Ask Claude about the document" });
    const send = h("button", { class: "chat-send", type: "submit" }, "Send");
    const chat = h("form", { class: "chat-form" }, input, send);
    const keyInput = h("input", {
        class: "chat-input",
        type: "password",
        placeholder: "sk-ant-…",
        autocomplete: "off",
    });
    const keyForm = h(
        "form",
        { class: "chat-form chat-key" },
        h("p", {}, "Claude runs on your own Claude API key. It stays in this tab and goes only to the Claude API."),
        keyInput,
        h("button", { class: "chat-send", type: "submit" }, "Start"),
    );
    /** The conversation so far, as the Claude API takes it. */
    const messages: Anthropic.Beta.BetaMessageParam[] = [];

    function say(kind: string, text: string): HTMLElement {
        const line = h("div", { class: `chat-msg ${kind}` }, text);
        log.appendChild(line);
        log.scrollTop = log.scrollHeight;
        return line;
    }

    /**
     * A tool call, folded to its name and input on one line; unfolded, its
     * input and what it gave back, its pictures among it, or its error, in full.
     */
    function sayTool(name: string, input: unknown, content: ToolContent[], failed: boolean): void {
        const parts = content.map((part, index) =>
            part.type === "image"
                ? h("img", {
                      class: "chat-tool-image",
                      src: `data:${part.mimeType};base64,${part.data}`,
                      alt: `image ${index}`,
                  })
                : // A document tool gives back JSON; an error, or a guide's markdown, is shown as it is.
                  h("pre", { class: "chat-tool-body" }, failed || name === READ_GUIDE ? part.text : pretty(part.text)),
        );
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

    function showForm(): void {
        const key = sessionStorage.getItem(KEY_ITEM);
        keyForm.hidden = key !== null;
        chat.hidden = key === null;
    }

    keyForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const key = keyInput.value.trim();
        if (!key) return;
        sessionStorage.setItem(KEY_ITEM, key);
        keyInput.value = "";
        showForm();
        input.focus();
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
                sessionStorage.removeItem(KEY_ITEM);
                showForm();
            }
            say("note", error instanceof Error ? error.message : String(error));
        } finally {
            send.disabled = false;
        }
    });

    /** Ask Claude, run the tools it calls on `editor`, and repeat until it has answered. */
    async function converse(editor: UDocBase): Promise<void> {
        const client = new Anthropic({ apiKey: sessionStorage.getItem(KEY_ITEM), dangerouslyAllowBrowser: true });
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
            let text = "";
            let frame = 0;
            const render = () => {
                cancelAnimationFrame(frame);
                frame = 0;
                reply.innerHTML = markdown.render(text);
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
            stream.on("text", (delta) => {
                text += delta;
                frame ||= requestAnimationFrame(render);
            });
            const message = await stream.finalMessage().finally(() => {
                if (text) render();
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
            for (const block of message.content) {
                if (block.type !== "tool_use") continue;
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
                              );
                } catch (error) {
                    content = [{ type: "text", text: error instanceof Error ? error.message : String(error) }];
                    failed = true;
                }
                sayTool(block.name, block.input, content, failed);
                results.push({
                    type: "tool_result",
                    tool_use_id: block.id,
                    content: content.map(blockOf),
                    is_error: failed,
                });
            }
            messages.push({ role: "user", content: results });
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
        ),
    );
    return h("div", { class: "chat-panel" }, head, log, keyForm, chat);
}

/** `json` laid out to read, two spaces an indent. */
function pretty(json: string): string {
    return JSON.stringify(JSON.parse(json), null, 2);
}

/** `part` of what a tool gave back, as the Claude API takes it in a tool result. */
function blockOf(part: ToolContent): Anthropic.Beta.BetaTextBlockParam | Anthropic.Beta.BetaImageBlockParam {
    if (part.type === "text") return { type: "text", text: part.text };
    const mediaType = part.mimeType as Anthropic.Beta.BetaBase64ImageSource["media_type"];
    return { type: "image", source: { type: "base64", media_type: mediaType, data: part.data } };
}
