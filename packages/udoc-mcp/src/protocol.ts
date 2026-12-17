// What the server and its app say to each other. The app, in the sandbox a
// client shows it in, calls the server's app-only tools through that client,
// and each answers with one of these as its `structuredContent`. In a tab of
// the person's browser, it makes the same calls over HTTP. Both ends ship
// together, and the app shown is the running server's, so this is nobody
// else's and may change with any release.

/** The app's resource, which the tools that show a document name. */
export const APP_URI = "ui://docmentis/document.html";

/** The key of a {@link ViewStamp} in the `_meta` of a result that shows a document. */
export const VIEW_META = "docmentis/view";

/** The app-only tools, which no model is given. */
export const VIEW_TOOLS = {
    open: "view_document",
    changes: "view_changes",
    save: "view_save",
    page: "view_page",
    bytes: "view_bytes",
    file: "view_file",
} as const;

/**
 * Which view of which document a result shows. A client may mount the app
 * again for each call that names it, and leaves the old ones be, so the server
 * numbers them: a document has one view, the latest.
 */
export interface ViewStamp {
    readonly document: string;
    readonly view: number;
}

/**
 * The document of a file the person opens themselves, which a client shows in
 * the app (ChatGPT's, from a file's card in the chat), as `view_file` gives it.
 */
export type ViewFile =
    | ({ readonly status: "open" } & ViewStamp)
    /** It didn't open, for `why`, as the person is told. */
    | { readonly status: "failed"; readonly why: string };

/**
 * Bytes on their way to the app: the first of them, base64, and where there
 * are more than one call may carry, the `id` that `view_bytes` gives the rest
 * of them by.
 */
export interface ViewBytes {
    readonly size: number;
    readonly data: string;
    readonly id?: string;
}

/**
 * A place in the document, by what the app goes to: a page or a slide, from 1,
 * or a sheet, and cells on it. A slide's `slide`, its id, says which one it is
 * where the person has put in others the agent hasn't read of.
 */
export type ViewPlace =
    | { readonly page: number; readonly slide?: string }
    | { readonly sheet: string; readonly range?: string };

/**
 * Why there's nothing more for a view to show: the document is `closed`;
 * `gone`, from before the server started again, or crashed; or shown in a
 * newer view, which `superseded` this one.
 */
export type ViewEnd = "closed" | "gone" | "superseded";

/** Where an editor opens the document and joins the others on it, at the server's udoc-server: URLs, with a secret in each. */
export interface ViewRemote {
    readonly package: string;
    readonly collaboration: string;
    /** Where the engine is, for the editor not to download it. */
    readonly engine: string;
    /** Who the person is to the others, and what their comments and tracked changes are signed with. */
    readonly person: string;
}

/**
 * The license the server runs on, for the view's engine to run on too: it's the
 * server's page wherever it's shown, so it goes by the server's domain, not by
 * that of the client's sandbox, which no license names.
 */
export interface ViewLicense {
    readonly license: string;
    readonly domain: string;
    readonly disableTelemetry: boolean;
}

/** The document, as `view_document` gives it to a view that has none of it. */
export type ViewOpened =
    | {
          readonly status: "open";
          /** Its name, for the person. */
          readonly name: string;
          readonly docType: string;
          /** The state of it this is, for `view_changes` to tell what came after. */
          readonly change: number;
          /** The edits its file holds, as {@link ViewChanges} says. */
          readonly saved?: string;
          /** Where the person can edit it too. */
          readonly remote?: ViewRemote;
          /**
           * Its udoc package, for a view that can't reach `remote`, which then
           * only follows: a patch goes on it, as its own file can't take one.
           */
          readonly package?: ViewBytes;
          /** Its pages are to be shown as the server's pictures. */
          readonly pictures?: true;
          readonly place?: ViewPlace;
          /** Absent in free mode. */
          readonly licensed?: ViewLicense;
      }
    | {
          /** The document is closed, and this is its file as it was saved. */
          readonly status: "closed";
          readonly name: string;
          /** The format, for one the file doesn't tell. */
          readonly format?: string;
          readonly file: ViewBytes;
          readonly licensed?: ViewLicense;
      }
    /** It was open no more, and its file is, as `document`: the view is now `view` of that. */
    | ({ readonly status: "reopened" } & ViewStamp)
    /** With `why`, as the person is told, where it didn't open again. */
    | { readonly status: "gone"; readonly why?: string }
    | { readonly status: "superseded" };

/** What has changed since the state a view has, as `view_changes` gives it once something has, or after a while. */
export type ViewChanges =
    | {
          readonly status: "open";
          readonly name: string;
          readonly change: number;
          /**
           * Which edits its file holds, where it holds every one the server
           * has, as a version vector, base64: an editor's last may be on their
           * way. Absent while some are unsaved.
           */
          readonly saved?: string;
          /** The edits the view lacks, and the content of the pictures they put in, which goes first. */
          readonly patch?: ViewBytes;
          readonly parts?: ViewBytes;
          /** Where the last of them was made. */
          readonly place?: ViewPlace;
          /** The agent has been asked to show `place`, so the view goes there wherever the person is. */
          readonly pointed?: true;
      }
    | {
          readonly status: ViewEnd;
          /** With `closed`, the state it was closed in: past the view's, its file has edits the view doesn't. */
          readonly change?: number;
      };

/** How saving the document to its file went, as `view_save` gives it. */
export type ViewSaved =
    | {
          readonly status: "saved";
          /** The edits that saved, as a version vector, base64: an editor's last may have been on their way. */
          readonly held: string;
      }
    | {
          /**
           * `no_path`, for a new document with no file yet; `file_changed`, by
           * something else since it was opened; `unsaveable_format`, for a file
           * of a type that's read and not written.
           */
          readonly status: "no_path" | "file_changed" | "unsaveable_format";
      }
    | { readonly status: ViewEnd };

/** A page as a picture, as `view_page` gives it: a PNG, and how many pages there are. */
export type ViewPage =
    | {
          readonly status: "open";
          readonly pages: number;
          /** What to call the page, where it isn't its number: a sheet's name. */
          readonly name?: string;
          readonly png: ViewBytes;
      }
    | { readonly status: ViewEnd };
