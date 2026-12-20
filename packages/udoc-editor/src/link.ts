// Links: the Link dialog that links the selection, and what opens it — the Text
// tab's Link, Ctrl/Cmd+K and the context menu's Link and Edit Link — and the rows
// that act on the link the selection is in: Open Link, Copy Link and Remove
// Link. A link set or taken off is one edit, `setLink`, a character format: at a
// caret it acts on the link the caret is in. Text typed in the dialog replaces
// what the link is set on, and at a caret in no link goes in there.

import {
    allowsTextEdit,
    commandContext,
    drawingProperties,
    textLinkFollows,
    textLinkUrl,
} from "@docmentis/udoc-ui/internal";
import type { CommandContext, CommandDef, EnabledWhen } from "@docmentis/udoc-ui/internal";
import type { TextHyperlink, UDocSelectionProperties } from "@docmentis/udoc-wasm";
import { createLinkModal } from "./components/LinkModal.js";
import type { EditHost } from "./edit-client.js";
import type { I18n, MessageKey } from "./i18n/index.js";
import { ICON_LINK } from "./icons.js";
import { linkFor, shownAddress } from "./link-address.js";
import { editState, editStateOf } from "./state.js";
import { consensusValue } from "./table-edits.js";

/** The Link dialog, mounted into a shell. */
export interface Links {
    /** Open the dialog on the link the selection is in, or to make one. */
    open(): void;
    /** A key pressed in the shell: Ctrl/Cmd+K opens the dialog where a link
     *  can be set, and is then its alone. */
    keydown(e: KeyboardEvent): void;
    destroy(): void;
}

/** Whether a link can be set, or taken off, at the selection. */
export const whenLink: EnabledWhen = (c) => allowsTextEdit(c.selection, "setLink");

/** The link all of the selection is in, as the selection properties fold it. */
function linkOf(c: CommandContext): TextHyperlink | undefined {
    return selectionLink(editStateOf(c).selectionProperties);
}

/** The link all of the selection is in, out of its `properties`. */
function selectionLink(properties: UDocSelectionProperties | null): TextHyperlink | undefined {
    return consensusValue(drawingProperties(properties)?.text.link) ?? undefined;
}

/** Whether the selection is in a link it can edit. */
export const whenInLink: EnabledWhen = (c) => whenLink(c) && linkOf(c) !== undefined;

/** Whether the selection can be linked, and is in no link. */
export const whenNotInLink: EnabledWhen = (c) => whenLink(c) && linkOf(c) === undefined;

/** Whether the selection is in a link that goes somewhere a click takes it. */
export const whenLinkOpens: EnabledWhen = (c) => {
    const link = linkOf(c);
    return whenLink(c) && link !== undefined && textLinkFollows(link);
};

/** Whether the selection is in a link to an address, which Copy Link copies. */
export const whenLinkCopies: EnabledWhen = (c) => {
    const link = linkOf(c);
    return whenLink(c) && link !== undefined && textLinkUrl(link) !== null;
};

/** Whether `e` is Ctrl/Cmd+K, Insert Link's key in Word and Google Docs. */
function isLinkKey(e: KeyboardEvent): boolean {
    return (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k";
}

/** Mount the Link dialog into `host` — once, seeded from the selection each
 *  open. Its OK is one edit. */
export function mountLinks(host: EditHost, i18n: I18n): Links {
    const modal = createLinkModal(i18n);
    modal.mount(host.root);
    const open = (): void => {
        const link = selectedLink(host);
        const shown = drawingProperties(editState(host.store.getState()).selectionProperties)?.text.linkText;
        modal.open({
            text: shown ?? "",
            address: shownAddress(link?.target),
            linked: link !== undefined,
            set(address, text) {
                const next = linkFor(address, link);
                if (next === null) return false;
                // Text left as it was keeps the text; at a caret in no link,
                // the link shows its address where no text is typed.
                const typed = shown === undefined && text === "" ? address.trim() : text;
                void setLink(host, next, typed === (shown ?? "") || typed === "" ? undefined : typed);
                return true;
            },
            remove: () => void removeLink(host),
            onClose: () => host.focusClipboardSink(),
        });
    };
    return {
        open,
        keydown(e) {
            if (e.defaultPrevented || !isLinkKey(e)) return;
            if (!whenLink(commandContext(host.store.getState()))) return;
            e.preventDefault();
            open();
        },
        destroy: () => modal.destroy(),
    };
}

/** Link the selection to `link`, showing `text` in place of the text it is
 *  set on where given. */
function setLink(host: EditHost, link: TextHyperlink, text: string | undefined): Promise<void> {
    return host.commit(() =>
        host.client.executeOnSelection({
            family: "text",
            kind: "setLink",
            link,
            ...(text === undefined ? {} : { text }),
        }),
    );
}

/** Take off the link the selection is in — Remove Link. */
export function removeLink(host: EditHost): Promise<void> {
    return host.commit(() => host.client.executeOnSelection({ family: "text", kind: "setLink", link: null }));
}

/** The link the selection in `host` is in. */
function selectedLink(host: EditHost): TextHyperlink | undefined {
    return selectionLink(editState(host.store.getState()).selectionProperties);
}

/** Follow the link the selection is in, as a click on it does — Open Link. */
export function openLink(host: EditHost): void {
    const link = selectedLink(host);
    if (link) host.followTextLink(link);
}

/** Copy the address of the link the selection is in — Copy Link. */
export async function copyLink(host: EditHost): Promise<void> {
    const link = selectedLink(host);
    const url = link ? textLinkUrl(link) : null;
    if (url === null) return;
    try {
        await navigator.clipboard.writeText(url);
    } catch (failure) {
        console.error("udoc: copying a link failed", failure);
    }
}

/** The Link command, which `open`s the dialog. */
export function linkCommand(open: () => void): CommandDef<MessageKey> {
    return {
        id: "insertLink",
        label: "command.insertLink",
        icon: ICON_LINK,
        group: "insert",
        run: { kind: "action", press: open },
        enabledWhen: whenLink,
    };
}
