// The page of a client that shows MCP Apps, for scripts/e2e-mcp-app.mjs, which
// serves it and drives it: the SDK's own bridge, between the app in a
// sandboxed iframe and the MCP client the suite runs in Node.
/* global window, document, Image */
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";

const apps = [];

/**
 * Show the app at `src` with the result of a call, as `context` has it, taking
 * it away when it asks where the client `lets` it, with the permissions it may
 * ask the person for, `allow`, and what the client adds to the `_meta` of each
 * of its calls, `adds`; returns its number. The person takes a file it gives
 * them, unless they `refuse`.
 */
window.mount = async (src, { input, result, context, lets, allow, adds, refuses }) => {
    const frame = document.createElement("iframe");
    frame.sandbox = "allow-scripts allow-same-origin";
    frame.allow = allow;
    frame.style.cssText = `display: block; width: 100%; height: 0; border: 0`;
    document.body.append(frame);
    const bridge = new AppBridge(
        null,
        { name: "udoc-e2e", version: "1.0.0" },
        { serverTools: {}, openLinks: {}, downloadFile: {}, updateModelContext: { text: {} } },
        { hostContext: context },
    );
    const app = { frame, bridge, context: undefined, links: [], files: [] };
    bridge.oncalltool = (params) => window.callTool({ ...params, _meta: { ...params._meta, ...adds } });
    bridge.onupdatemodelcontext = async ({ content }) => {
        app.context = content?.map(({ text }) => text).join("\n") ?? "";
        return {};
    };
    bridge.onopenlink = async ({ url }) => {
        app.links.push(url);
        return {};
    };
    bridge.ondownloadfile = async ({ contents }) => {
        if (refuses) return { isError: true };
        app.files.push(...contents.map(({ resource }) => resource));
        return {};
    };
    bridge.onsizechange = ({ height }) => {
        if (height !== undefined) frame.style.height = `${height}px`;
        // A conversation is scrolled to its newest: off the window, an app of
        // another site isn't drawn, and waits.
        if (frame === document.querySelector("iframe:last-of-type")) frame.scrollIntoView({ block: "nearest" });
    };
    bridge.onrequestdisplaymode = async ({ mode }) => {
        window.display(apps.indexOf(app), mode);
        return { mode };
    };
    bridge.addEventListener("requestteardown", async () => {
        app.asked = true;
        if (!lets) return;
        await bridge.teardownResource({});
        frame.remove();
    });
    const initialized = new Promise((resolve) => (bridge.oninitialized = resolve));
    await bridge.connect(new PostMessageTransport(frame.contentWindow, frame.contentWindow));
    frame.src = new URL(src).href;
    await initialized;
    await bridge.sendToolInput({ arguments: input });
    await bridge.sendToolResult(result);
    return apps.push(app) - 1;
};

/** Show app `index` in `mode`: in the conversation, or filling the window, as a side panel does its pane. */
window.display = (index, mode) => {
    const { frame, bridge } = apps[index];
    const size =
        mode === "inline" ? { width: frame.clientWidth, maxHeight: 2000 } : { width: frame.clientWidth, height: 900 };
    if (mode !== "inline") {
        frame.style.height = "900px";
        frame.scrollIntoView();
    }
    bridge.setHostContext({ ...bridge.hostContext, displayMode: mode, containerDimensions: size });
    void bridge.sendHostContextChange({ displayMode: mode, containerDimensions: size });
};

/** Change what the client tells app `index` of itself. */
window.change = (index, context) => void apps[index].bridge.sendHostContextChange(context);

/** What the app has told the model, and asked of the client. */
window.said = (index) => ({
    context: apps[index].context,
    links: apps[index].links,
    files: apps[index].files,
    // Whether it has asked to go, and is still there.
    asked: apps[index].asked === true,
    there: apps[index].frame.isConnected,
});

/** How much of the PNG `png`, base64, is of color `[r, g, b]`, give or take, from 0 to 1. */
window.share = async (png, [r, g, b]) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let like = 0;
    for (let i = 0; i < data.length; i += 4) {
        const off = Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b);
        if (off < 30) like++;
    }
    return like / (data.length / 4);
};

window.hostReady = true;
