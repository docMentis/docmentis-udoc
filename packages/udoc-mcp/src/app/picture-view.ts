// The document as pictures of its pages, which the server renders: what shows
// at once, while the engine starts, and what stays where it can't.

import type { ViewPage, ViewPlace } from "../protocol.ts";
import { base64 } from "./server-link.ts";
import type { ServerLink } from "./server-link.ts";

/** A page's place in the list: its picture, once it's here, and whether that's the page as it is now. */
interface Page {
    readonly figure: HTMLElement;
    readonly image: HTMLImageElement;
    name?: string;
    current: boolean;
    loading: boolean;
}

export class PictureView {
    readonly #link: ServerLink;
    readonly #list: HTMLElement;
    readonly #pages: Page[] = [];
    readonly #near = new Set<Page>();
    readonly #observer: IntersectionObserver;

    constructor(container: HTMLElement, link: ServerLink) {
        this.#link = link;
        this.#list = document.createElement("div");
        this.#list.className = "pages";
        container.append(this.#list);
        // Those just off the screen are fetched too, to be there as they're reached.
        this.#observer = new IntersectionObserver(
            (entries) => {
                for (const { target, isIntersecting } of entries) {
                    const page = this.#pages.find(({ figure }) => figure === target);
                    if (!page) continue;
                    if (isIntersecting) this.#near.add(page);
                    else this.#near.delete(page);
                }
                this.#load();
            },
            { root: this.#list, rootMargin: "100% 0px" },
        );
    }

    /** Show the document from `place`, else its start. Rejects where there's no page to show. */
    async show(place?: ViewPlace): Promise<void> {
        const first = place && "page" in place ? place.page : 1;
        const answer = await this.#link.page(first);
        if (answer.status !== "open") return;
        this.#count(answer.pages);
        const page = this.#pages[first - 1];
        if (!page) return;
        page.current = true;
        await this.#put(page, answer);
        page.figure.scrollIntoView({ block: "start" });
    }

    /** Take the pages afresh, as the document is now: those near the screen at once, the rest as they're reached. */
    async refresh(): Promise<void> {
        for (const page of this.#pages) page.current = false;
        if (this.#pages.length === 0) await this.show();
        else this.#load();
    }

    /** Where the person is, for the editor to open there. */
    place(): ViewPlace | undefined {
        const { top } = this.#list.getBoundingClientRect();
        const here = this.#pages.findIndex(({ figure }) => figure.getBoundingClientRect().bottom > top);
        if (here < 0) return undefined;
        const { name } = this.#pages[here]!;
        return name !== undefined ? { sheet: name } : { page: here + 1 };
    }

    shows(place: ViewPlace): boolean {
        const page = this.#at(place);
        if (!page) return false;
        const { top, bottom } = page.figure.getBoundingClientRect();
        const pane = this.#list.getBoundingClientRect();
        return bottom > pane.top && top < pane.bottom;
    }

    goTo(place: ViewPlace): void {
        if (!this.shows(place)) this.#at(place)?.figure.scrollIntoView({ block: "start", behavior: "smooth" });
    }

    destroy(): void {
        this.#observer.disconnect();
        this.#list.remove();
    }

    #at(place: ViewPlace): Page | undefined {
        return "page" in place ? this.#pages[place.page - 1] : this.#pages.find(({ name }) => name === place.sheet);
    }

    /** Have as many pages in the list as the document has. */
    #count(pages: number): void {
        while (this.#pages.length > pages) {
            const gone = this.#pages.pop()!;
            this.#observer.unobserve(gone.figure);
            this.#near.delete(gone);
            gone.figure.remove();
        }
        while (this.#pages.length < pages) {
            const figure = document.createElement("figure");
            const image = document.createElement("img");
            image.alt = `Page ${this.#pages.length + 1}`;
            figure.append(image);
            this.#pages.push({ figure, image, current: false, loading: false });
            this.#list.append(figure);
            this.#observer.observe(figure);
        }
    }

    /** Fetch the pages near the screen that aren't here as they are now. */
    #load(): void {
        for (const page of this.#near) {
            if (page.current || page.loading) continue;
            // Until an edit says otherwise, which then has it fetched again.
            page.current = true;
            page.loading = true;
            void this.#link
                .page(this.#pages.indexOf(page) + 1)
                .then((answer) => (answer.status === "open" ? this.#put(page, answer) : undefined))
                // The page deleted meanwhile, or the server gone: the picture there stays.
                .catch(() => {})
                .then(() => {
                    page.loading = false;
                    if (!page.current) this.#load();
                });
        }
    }

    async #put(page: Page, { pages, name, png }: Extract<ViewPage, { status: "open" }>): Promise<void> {
        this.#count(pages);
        // A `data:` URL, as the strictest sandbox shows no `blob:` one.
        page.image.src = `data:image/png;base64,${base64(await this.#link.bytes(png))}`;
        if (name !== undefined) {
            page.name = name;
            page.image.alt = name;
            page.figure.dataset["name"] = name;
        }
        await page.image.decode().catch(() => {});
        // The rest are likely this size: their places are, until they're here.
        const { naturalWidth, naturalHeight } = page.image;
        if (naturalWidth > 0) this.#list.style.setProperty("--ratio", `${naturalWidth} / ${naturalHeight}`);
    }
}
