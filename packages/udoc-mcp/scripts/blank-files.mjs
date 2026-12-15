// Make the blank documents create_document opens, `assets/blank.*`: a Word
// document with the usual styles, a widescreen PowerPoint deck with the usual
// slide layouts and no slides, and a workbook of one sheet. Each is what a new
// document in Office starts with, less what a document here never uses.
//
// The files are committed, as the package ships them. Run `npm run blank-files
// -w @docmentis/udoc-mcp` after a change here, and commit what it writes.
import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import yazl from "yazl";

const assets = join(dirname(fileURLToPath(import.meta.url)), "../assets");

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const P = "http://schemas.openxmlformats.org/presentationml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const S = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const OFFICE = "application/vnd.openxmlformats-officedocument";

/** A `.rels` part: each relationship its type's last word and its target, `rId1` on. */
const relationships = (...targets) =>
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    targets
        .map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${R}/${type}" Target="${target}"/>`)
        .join("") +
    "</Relationships>";

/** `[Content_Types].xml`: each part's content type, by its path. */
const contentTypes = (parts) =>
    `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    Object.entries(parts)
        .map(([path, type]) => `<Override PartName="/${path}" ContentType="${OFFICE}.${type}+xml"/>`)
        .join("") +
    "</Types>";

/** Write `parts`, text by path, as the zip `name`: the same bytes each time. */
async function write(name, parts) {
    const zip = new yazl.ZipFile();
    const options = { mtime: new Date(1980, 0, 1), mode: 0o100644, forceDosTimestamp: true };
    for (const [path, text] of Object.entries(parts)) zip.addBuffer(Buffer.from(text), path, options);
    zip.end();
    await pipeline(zip.outputStream, createWriteStream(join(assets, name)));
    console.log(`[blank-files] ${name}`);
}

// --- what they share: Office's colors, and Calibri, whose metrics the engine has

const COLORS = {
    dk1: '<a:sysClr val="windowText" lastClr="000000"/>',
    lt1: '<a:sysClr val="window" lastClr="FFFFFF"/>',
    dk2: "44546A",
    lt2: "E7E6E6",
    accent1: "4472C4",
    accent2: "ED7D31",
    accent3: "A5A5A5",
    accent4: "FFC000",
    accent5: "5B9BD5",
    accent6: "70AD47",
    hlink: "0563C1",
    folHlink: "954F72",
};

const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
const line = (w) => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${fill}<a:prstDash val="solid"/></a:ln>`;
const effect = "<a:effectStyle><a:effectLst/></a:effectStyle>";
const font = (tag, typeface) =>
    `<a:${tag}><a:latin typeface="${typeface}"/><a:ea typeface=""/><a:cs typeface=""/></a:${tag}>`;

const THEME =
    `${XML}<a:theme xmlns:a="${A}" name="Office Theme"><a:themeElements><a:clrScheme name="Office">` +
    Object.entries(COLORS)
        .map(
            ([name, color]) =>
                `<a:${name}>${color.startsWith("<") ? color : `<a:srgbClr val="${color}"/>`}</a:${name}>`,
        )
        .join("") +
    `</a:clrScheme><a:fontScheme name="Office">${font("majorFont", "Calibri Light")}${font("minorFont", "Calibri")}` +
    `</a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst>` +
    `<a:lnStyleLst>${line(6350)}${line(12700)}${line(19050)}</a:lnStyleLst>` +
    `<a:effectStyleLst>${effect.repeat(3)}</a:effectStyleLst>` +
    `<a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

// --- Word

/** A paragraph style: its properties and its characters', as WordprocessingML. */
const paragraphStyle = (id, name, { based = "Normal", next, p = "", r = "", first = false } = {}) =>
    `<w:style w:type="paragraph"${first ? ' w:default="1"' : ""} w:styleId="${id}"><w:name w:val="${name}"/>` +
    (first ? "" : `<w:basedOn w:val="${based}"/>`) +
    (next ? `<w:next w:val="${next}"/>` : "") +
    `<w:qFormat/>${p ? `<w:pPr>${p}</w:pPr>` : ""}${r ? `<w:rPr>${r}</w:rPr>` : ""}</w:style>`;

const light =
    '<w:rFonts w:asciiTheme="majorHAnsi" w:hAnsiTheme="majorHAnsi" w:eastAsiaTheme="majorEastAsia" w:cstheme="majorBidi"/>';
const size = (points) => `<w:sz w:val="${points * 2}"/><w:szCs w:val="${points * 2}"/>`;

const heading = (level, before, points, color, extra = "") =>
    paragraphStyle(`Heading${level}`, `heading ${level}`, {
        next: "Normal",
        p: `<w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="0"/><w:outlineLvl w:val="${level - 1}"/>`,
        r: `${light}${extra}<w:color w:val="${color}"/>${size(points)}`,
    });

/** Word's four list styles, each on a numbering of its own. */
const LISTS = [
    ["ListBullet", "List Bullet", "bullet", 360],
    ["ListBullet2", "List Bullet 2", "bullet", 720],
    ["ListNumber", "List Number", "decimal", 360],
    ["ListNumber2", "List Number 2", "decimal", 720],
];

const border = (side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`;
const margin = (side, w) => `<w:${side} w:w="${w}" w:type="dxa"/>`;

const WORD_STYLES =
    `${XML}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr>` +
    '<w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:eastAsiaTheme="minorEastAsia" w:cstheme="minorBidi"/>' +
    `${size(11)}<w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>` +
    '<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    paragraphStyle("Normal", "Normal", { first: true }) +
    heading(1, 240, 16, "2F5496") +
    heading(2, 40, 13, "2F5496") +
    heading(3, 40, 12, "1F3763") +
    heading(4, 40, 11, "2F5496", "<w:i/><w:iCs/>") +
    heading(5, 40, 11, "2F5496") +
    heading(6, 40, 11, "1F3763") +
    paragraphStyle("Title", "Title", {
        next: "Normal",
        p: '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:contextualSpacing/>',
        r: `${light}<w:spacing w:val="-10"/><w:kern w:val="28"/>${size(28)}`,
    }) +
    paragraphStyle("Subtitle", "Subtitle", { next: "Normal", r: '<w:color w:val="5A5A5A"/><w:spacing w:val="15"/>' }) +
    paragraphStyle("Quote", "Quote", {
        next: "Normal",
        p: '<w:spacing w:before="200"/><w:ind w:left="864" w:right="864"/><w:jc w:val="center"/>',
        r: '<w:i/><w:iCs/><w:color w:val="404040"/>',
    }) +
    paragraphStyle("ListParagraph", "List Paragraph", { p: '<w:ind w:left="720"/><w:contextualSpacing/>' }) +
    LISTS.map(([id, name], i) =>
        paragraphStyle(id, name, { p: `<w:numPr><w:numId w:val="${i + 1}"/></w:numPr><w:contextualSpacing/>` }),
    ).join("") +
    paragraphStyle("Caption", "caption", {
        next: "Normal",
        p: '<w:spacing w:after="200" w:line="240" w:lineRule="auto"/>',
        r: `<w:i/><w:iCs/><w:color w:val="44546A"/>${size(9)}`,
    }) +
    ["header", "footer"]
        .map((name) =>
            paragraphStyle(name === "header" ? "Header" : "Footer", name, {
                p:
                    '<w:tabs><w:tab w:val="center" w:pos="4680"/><w:tab w:val="right" w:pos="9360"/></w:tabs>' +
                    '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>',
            }),
        )
        .join("") +
    '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/>' +
    '<w:uiPriority w:val="1"/><w:semiHidden/></w:style>' +
    '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:basedOn w:val="DefaultParagraphFont"/>' +
    '<w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>' +
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:semiHidden/>' +
    `<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar>${margin("top", 0)}${margin("left", 108)}` +
    `${margin("bottom", 0)}${margin("right", 108)}</w:tblCellMar></w:tblPr></w:style>` +
    '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/>' +
    '<w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders>' +
    `${["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("")}</w:tblBorders></w:tblPr></w:style>` +
    '<w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:semiHidden/></w:style>' +
    "</w:styles>";

const WORD_NUMBERING =
    `${XML}<w:numbering xmlns:w="${W}">` +
    LISTS.map(
        ([id, , format, left], i) =>
            `<w:abstractNum w:abstractNumId="${i}"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0">` +
            `<w:start w:val="1"/><w:numFmt w:val="${format}"/><w:pStyle w:val="${id}"/>` +
            `<w:lvlText w:val="${format === "bullet" ? "•" : "%1."}"/><w:lvlJc w:val="left"/>` +
            `<w:pPr><w:ind w:left="${left}" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>`,
    ).join("") +
    LISTS.map((_, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${i}"/></w:num>`).join("") +
    "</w:numbering>";

const word = {
    "[Content_Types].xml": contentTypes({
        "word/document.xml": "wordprocessingml.document.main",
        "word/styles.xml": "wordprocessingml.styles",
        "word/numbering.xml": "wordprocessingml.numbering",
        "word/settings.xml": "wordprocessingml.settings",
        "word/theme/theme1.xml": "theme",
    }),
    "_rels/.rels": relationships(["officeDocument", "word/document.xml"]),
    "word/document.xml":
        `${XML}<w:document xmlns:w="${W}"><w:body><w:p/><w:sectPr><w:pgSz w:w="12240" w:h="15840"/>` +
        '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>' +
        "</w:sectPr></w:body></w:document>",
    "word/_rels/document.xml.rels": relationships(
        ["styles", "styles.xml"],
        ["numbering", "numbering.xml"],
        ["theme", "theme/theme1.xml"],
        ["settings", "settings.xml"],
    ),
    // Word lays out a document that names no version as Word 2007 did, in
    // Compatibility Mode.
    "word/settings.xml":
        `${XML}<w:settings xmlns:w="${W}"><w:compat><w:compatSetting w:name="compatibilityMode" ` +
        'w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>',
    "word/styles.xml": WORD_STYLES,
    "word/numbering.xml": WORD_NUMBERING,
    "word/theme/theme1.xml": THEME,
};

// --- PowerPoint

const ROOT = `xmlns:a="${A}" xmlns:r="${R}" xmlns:p="${P}"`;

/** A placeholder: its `<p:ph>`, its box where it doesn't take the master's, and its text's own properties. */
const placeholder = (id, name, ph, { box, body = "<a:bodyPr/>", list = "<a:lstStyle/>", text } = {}) => {
    const xfrm = box
        ? `<a:xfrm><a:off x="${box[0]}" y="${box[1]}"/><a:ext cx="${box[2]}" cy="${box[3]}"/></a:xfrm>`
        : "";
    return (
        `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>` +
        `<p:nvPr><p:ph ${ph}/></p:nvPr></p:nvSpPr><p:spPr>${xfrm}</p:spPr><p:txBody>${body}${list}${text}</p:txBody></p:sp>`
    );
};

const run = (text) => `<a:p><a:r><a:rPr lang="en-US"/><a:t>${text}</a:t></a:r></a:p>`;
const TITLE_TEXT = run("Click to edit Master title style");
const LEVELS = ["Click to edit Master text styles", "Second level", "Third level", "Fourth level", "Fifth level"];
const BODY_TEXT = LEVELS.map(
    (text, i) => `<a:p><a:pPr lvl="${i}"/><a:r><a:rPr lang="en-US"/><a:t>${text}</a:t></a:r></a:p>`,
).join("");

const title = (options = {}) =>
    placeholder(2, "Title 1", options.ph ?? 'type="title"', { text: TITLE_TEXT, ...options });

/** The date, the footer and the slide number, at the foot of every layout: with boxes, the master's own. */
const foot = (first, boxes = false) => {
    const small = (align) =>
        boxes
            ? `<a:lstStyle><a:lvl1pPr algn="${align}"><a:defRPr sz="1200"><a:solidFill><a:schemeClr val="tx1">` +
              '<a:tint val="75000"/></a:schemeClr></a:solidFill></a:defRPr></a:lvl1pPr></a:lstStyle>'
            : "<a:lstStyle/>";
    const body = boxes
        ? '<a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="ctr"/>'
        : "<a:bodyPr/>";
    const empty = '<a:p><a:endParaRPr lang="en-US"/></a:p>';
    const number =
        '<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-US"/><a:t>‹#›</a:t></a:fld><a:endParaRPr lang="en-US"/></a:p>';
    const at = (x, w) => (boxes ? { box: [x, 6356350, w, 365125] } : {});
    const idx = (n) => (boxes ? n - 8 : n);
    return (
        placeholder(first, `Date Placeholder ${first - 1}`, `type="dt" sz="half" idx="${idx(10)}"`, {
            ...at(838200, 2743200),
            body,
            list: small("l"),
            text: empty,
        }) +
        placeholder(first + 1, `Footer Placeholder ${first}`, `type="ftr" sz="quarter" idx="${idx(11)}"`, {
            ...at(4038600, 4114800),
            body,
            list: small("ctr"),
            text: empty,
        }) +
        placeholder(first + 2, `Slide Number Placeholder ${first + 1}`, `type="sldNum" sz="quarter" idx="${idx(12)}"`, {
            ...at(8610600, 2743200),
            body,
            list: small("r"),
            text: number,
        })
    );
};

const tree = (shapes) =>
    '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/>' +
    `<a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree>`;

/** Text with no bullets, at `sizes` for its levels, as a subtitle's and a caption's are. */
const plain = (sizes, extra = "", inner = "") =>
    `<a:lstStyle>${sizes
        .map(
            (sz, i) =>
                `<a:lvl${i + 1}pPr marL="${i * 457200}" indent="0"${extra}><a:buNone/><a:defRPr sz="${sz}"${inner}</a:lvl${i + 1}pPr>`,
        )
        .join("")}</a:lstStyle>`;

const content = (id, idx, box, half = true) =>
    placeholder(id, `Content Placeholder ${id - 1}`, `${half ? 'sz="half" ' : ""}idx="${idx}"`, {
        box,
        text: BODY_TEXT,
    });
const label = (id, idx, box) =>
    placeholder(id, `Text Placeholder ${id - 1}`, `type="body" ${idx === 1 ? "" : 'sz="quarter" '}idx="${idx}"`, {
        box,
        body: '<a:bodyPr anchor="b"/>',
        list: plain([2400, 2000, 1800, 1600, 1600], "", ' b="1"/>'),
        text: run(LEVELS[0]),
    });

/** Each slide layout: its type, its name and its placeholders, as PowerPoint's default deck has them. */
const LAYOUTS = [
    [
        "title",
        "Title Slide",
        title({
            ph: 'type="ctrTitle"',
            box: [1524000, 1122363, 9144000, 2387600],
            body: '<a:bodyPr anchor="b"/>',
            list: '<a:lstStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="6000"/></a:lvl1pPr></a:lstStyle>',
        }) +
            placeholder(3, "Subtitle 2", 'type="subTitle" idx="1"', {
                box: [1524000, 3602038, 9144000, 1655762],
                list: plain([2400, 2000, 1800, 1600, 1600], ' algn="ctr"', "/>"),
                text: run("Click to edit Master subtitle style"),
            }) +
            foot(4),
    ],
    ["obj", "Title and Content", title() + content(3, 1, undefined, false) + foot(4)],
    [
        "secHead",
        "Section Header",
        title({
            box: [831850, 1709738, 10515600, 2852737],
            body: '<a:bodyPr anchor="b"/>',
            list: '<a:lstStyle><a:lvl1pPr><a:defRPr sz="6000"/></a:lvl1pPr></a:lstStyle>',
        }) +
            placeholder(3, "Text Placeholder 2", 'type="body" idx="1"', {
                box: [831850, 4589463, 10515600, 1500187],
                list: plain(
                    [2400, 2000, 1800, 1600, 1600],
                    "",
                    '><a:solidFill><a:schemeClr val="tx1"><a:tint val="75000"/></a:schemeClr></a:solidFill></a:defRPr>',
                ),
                text: run(LEVELS[0]),
            }) +
            foot(4),
    ],
    [
        "twoObj",
        "Two Content",
        title() +
            content(3, 1, [838200, 1825625, 5181600, 4351338]) +
            content(4, 2, [6172200, 1825625, 5181600, 4351338]) +
            foot(5),
    ],
    [
        "twoTxTwoObj",
        "Comparison",
        title({ box: [839788, 365125, 10515600, 1325563] }) +
            label(3, 1, [839788, 1681163, 5157787, 823912]) +
            content(4, 2, [839788, 2505075, 5157787, 3684588]) +
            label(5, 3, [6172200, 1681163, 5183188, 823912]) +
            content(6, 4, [6172200, 2505075, 5183188, 3684588]) +
            foot(7),
    ],
    ["titleOnly", "Title Only", title() + foot(3)],
    ["blank", "Blank", foot(2)],
];

const colored = '<a:solidFill><a:schemeClr val="tx1"/></a:solidFill>';
const fonts = (theme) =>
    `<a:latin typeface="+${theme}-lt"/><a:ea typeface="+${theme}-ea"/><a:cs typeface="+${theme}-cs"/>`;
const LEVEL_SIZES = [2800, 2400, 2000, 1800, 1800, 1800, 1800, 1800, 1800];
const textStyles =
    '<p:txStyles><p:titleStyle><a:lvl1pPr algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">' +
    `<a:lnSpc><a:spcPct val="90000"/></a:lnSpc><a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/>` +
    `<a:defRPr sz="4400" kern="1200">${colored}${fonts("mj")}</a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle>` +
    LEVEL_SIZES.map(
        (sz, i) =>
            `<a:lvl${i + 1}pPr marL="${228600 + i * 457200}" indent="-228600" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" ` +
            `latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="90000"/></a:lnSpc><a:spcBef><a:spcPts val="${i ? 500 : 1000}"/>` +
            '</a:spcBef><a:buFont typeface="Arial" panose="020B0604020202020204" pitchFamily="34" charset="0"/><a:buChar char="•"/>' +
            `<a:defRPr sz="${sz}" kern="1200">${colored}${fonts("mn")}</a:defRPr></a:lvl${i + 1}pPr>`,
    ).join("") +
    "</p:bodyStyle><p:otherStyle>" +
    LEVEL_SIZES.map(
        (_, i) =>
            `<a:lvl${i + 1}pPr marL="${i * 457200}" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">` +
            `<a:defRPr sz="1800" kern="1200">${colored}${fonts("mn")}</a:defRPr></a:lvl${i + 1}pPr>`,
    ).join("") +
    "</p:otherStyle></p:txStyles>";

const masterBody = (anchor) =>
    `<a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"${anchor}><a:normAutofit/></a:bodyPr>`;
const MASTER =
    `${XML}<p:sldMaster ${ROOT}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>` +
    tree(
        title({ box: [838200, 365125, 10515600, 1325563], body: masterBody(' anchor="ctr"') }) +
            placeholder(3, "Text Placeholder 2", 'type="body" idx="1"', {
                box: [838200, 1825625, 10515600, 4351338],
                body: masterBody(""),
                text: BODY_TEXT,
            }) +
            foot(4, true),
    ) +
    '</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" ' +
    'accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst>' +
    LAYOUTS.map((_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join("") +
    `</p:sldLayoutIdLst>${textStyles}</p:sldMaster>`;

const layoutPath = (i) => `ppt/slideLayouts/slideLayout${i + 1}.xml`;
const powerpoint = {
    "[Content_Types].xml": contentTypes({
        "ppt/presentation.xml": "presentationml.presentation.main",
        "ppt/slideMasters/slideMaster1.xml": "presentationml.slideMaster",
        ...Object.fromEntries(LAYOUTS.map((_, i) => [layoutPath(i), "presentationml.slideLayout"])),
        "ppt/theme/theme1.xml": "theme",
    }),
    "_rels/.rels": relationships(["officeDocument", "ppt/presentation.xml"]),
    "ppt/presentation.xml":
        `${XML}<p:presentation ${ROOT} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
        '<p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>',
    "ppt/_rels/presentation.xml.rels": relationships(
        ["slideMaster", "slideMasters/slideMaster1.xml"],
        ["theme", "theme/theme1.xml"],
    ),
    "ppt/slideMasters/slideMaster1.xml": MASTER,
    "ppt/slideMasters/_rels/slideMaster1.xml.rels": relationships(
        ...LAYOUTS.map((_, i) => ["slideLayout", `../slideLayouts/slideLayout${i + 1}.xml`]),
        ["theme", "../theme/theme1.xml"],
    ),
    ...Object.fromEntries(
        LAYOUTS.flatMap(([type, name, shapes], i) => [
            [
                layoutPath(i),
                `${XML}<p:sldLayout ${ROOT} type="${type}" preserve="1"><p:cSld name="${name}">${tree(shapes)}</p:cSld>` +
                    "<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>",
            ],
            [
                `ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`,
                relationships(["slideMaster", "../slideMasters/slideMaster1.xml"]),
            ],
        ]),
    ),
    "ppt/theme/theme1.xml": THEME,
};

// --- Excel

const excel = {
    "[Content_Types].xml": contentTypes({
        "xl/workbook.xml": "spreadsheetml.sheet.main",
        "xl/worksheets/sheet1.xml": "spreadsheetml.worksheet",
        "xl/styles.xml": "spreadsheetml.styles",
        "xl/theme/theme1.xml": "theme",
    }),
    "_rels/.rels": relationships(["officeDocument", "xl/workbook.xml"]),
    "xl/workbook.xml":
        `${XML}<workbook xmlns="${S}" xmlns:r="${R}"><bookViews><workbookView/></bookViews>` +
        '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": relationships(
        ["worksheet", "worksheets/sheet1.xml"],
        ["styles", "styles.xml"],
        ["theme", "theme/theme1.xml"],
    ),
    "xl/worksheets/sheet1.xml":
        `${XML}<worksheet xmlns="${S}"><sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>` +
        '<sheetFormatPr defaultRowHeight="15"/><sheetData/>' +
        '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>',
    "xl/styles.xml":
        `${XML}<styleSheet xmlns="${S}"><fonts count="1"><font><sz val="11"/><color theme="1"/><name val="Calibri"/>` +
        '<family val="2"/><scheme val="minor"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill>' +
        '<fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/>' +
        '<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1">' +
        '<cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    "xl/theme/theme1.xml": THEME,
};

await mkdir(assets, { recursive: true });
await write("blank.docx", word);
await write("blank.pptx", powerpoint);
await write("blank.xlsx", excel);
