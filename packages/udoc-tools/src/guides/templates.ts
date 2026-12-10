import type { GuideSource } from "../guide.ts";

export const templates: GuideSource = {
    name: "templates",
    description:
        "When you're asked to turn the document into a template, to change a template's variables or sample data, " +
        "or to update a document made from one with new data.",
    docTypes: ["presentation", "wordprocessing"],
    readOnly: false,
    text: [
        "# Templates",

        "A template is a document whose binding places a fill writes from data, making a new document for each " +
            "client, deal or quarter: an instance of it. A document is in one of three states, as get_structure " +
            "and list_bindings say: plain, a template, or an instance. What you do depends on which.",

        "## What varies",

        "Read the document, and decide what changes from one copy to the next: who it's for, dates, figures, the " +
            "names of funds or products, lists that grow or shrink, and sections only some readers get. What stays " +
            "is no binding: the firm's own name, its boilerplate, its headings.",

        "## Tags",

        "A binding is written as its tag. `{{client.name}}` is a variable, the text at that path in the data. " +
            '`{{client.title or "Client"}}` gives it a default, for data without one. `{{#fund in funds}}` and ' +
            '`{{/fund}}` repeat what\'s between them for each item of a list, `join ", "` and `last " and "` ' +
            "between items in a sentence. `{{#if fund.closed}}` and `{{/if}}`, or `{{#if not fund.closed}}`, keep " +
            'what\'s between them or leave it out. `{{#choose fund.rating}}`, then `{{:when "low"}}`, `{{:when ' +
            '"high"}}` and `{{:otherwise}}`, each before its part, and `{{/choose}}`, keep the part for the value.',

        "A pair's tags stand alike: both in one paragraph, around words, or each alone in a paragraph of its own, " +
            "around the paragraphs between them.",

        "Name paths for what they describe, nested: `client.name`, `deal.fee`, `funds` for a list and `fund` for " +
            "its item. Write each value in the data as it should read, `1.2%` or `10 December 2026`: a binding " +
            "does no arithmetic and no formatting.",

        "## A plain document",

        "Write each tag in its place with replace_text or find_and_replace_text: `Alice` becomes " +
            "`{{client.name}}`. A list keeps one item, between its repeat's tags. In a Word document, written with " +
            "`track`, the person accepts or rejects each tag. Then check them with list_bindings, which reads them " +
            "as making a template will and says what's wrong with any.",

        "In your reply, name each tag and the text it replaced: that's the sample data, what the template shows " +
            "its tags with. Name too what a tag can't say: a table's rows repeated, slides repeated, or a shape " +
            "shown only sometimes. Those are bound once it's a template.",

        "Make it a template with make_template, with the sample data, only when the person asks: they may want to " +
            "check the tags first, or press Template themselves.",

        "## A template",

        "In a template, braces typed in the text are only text: never type a tag. The reads show each binding " +
            "place as `<bind tag='…'>` markup. bind_text binds text, every place find_text gives in one call. A " +
            "variable's placeholder takes the place of the text it covers: put that text in the sample data with " +
            "set_sample_data. rebind changes a binding where it stands, renaming a path in every binding place in " +
            "one call; unbind takes one away, keeping what it holds. bind_table_rows binds a run of a table's " +
            "rows, a repeat writing them again for each item. A presentation's slides, and its shapes by a " +
            "condition, have bind tools of their own. add_binding_option adds a choice's options, and " +
            "delete_binding_option deletes one with what it holds.",

        "## An instance",

        "An instance was filled from data, which it keeps, and the reads show each value filled in `<bind>` " +
            "markup. Change a value through its data: take list_bindings' `data`, change the value, and refresh " +
            "with refresh_data. Editing the text inside a binding place is lost at the next refresh; an edit around " +
            "the binding places stays. New data comes from the person or from a tool that reads it: never make a " +
            "value up. refresh_data says what the data lacks, which keeps its old content, and what no binding " +
            "uses.",
    ].join("\n\n"),
};
