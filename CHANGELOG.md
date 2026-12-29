# Changelog

The published packages release together, at one version: each release is
listed once, by package. Its major and minor version are those of the
`@docmentis/udoc-wasm` it is built on, and its patch is its own.

## [Unreleased]

## [0.9.10] - 2026-12-28

Built on `@docmentis/udoc-wasm` 0.9.10.

### All packages

#### Changed

- The fonts the packages ship are WOFF2, less than half the size to fetch. In
  `@docmentis/udoc-wasm`'s `dist/fonts/` each `.ttf` is now a `.woff2`, so an app
  that copies them by name or by ending has that to change. Two are new, Noto Sans
  Symbols and Noto Sans Symbols 2.

#### Fixed

- In a Word document, the footnotes of the sections sharing a page stand
  together under one line, and the text of each section ends above them, as in
  Word. Where a section went on under another on its page, its text printed over
  the footnotes.
- A Word document's footnote longer than a page runs on over as many pages as it
  takes. All but its first page went onto the next as one block, most of it off
  the top of the page, unseen.
- A Word document's text in columns with a footnote, above a section going on on
  the same page, no longer loses the rest of the document.
- A Word document's endnotes going on onto another page stand there under the
  document's continuation separator, as in Word. The page opened with no line
  over them.
- A Word document's endnotes in columns run down them as one text and end evened
  out, as in Word, and so does the text above them. Each note started again
  across all the columns, and the text was left with one column longer than the
  other.
- A Word document's right-to-left section fills its columns from the right, its
  notes too, as in Word, and a save keeps its direction. Its columns filled from
  the left, and a file saved after an edit lost the setting.
- A Word document's long footnote in columns fills every column of its page and
  of those after, and ends evened out, as in Word, the text above it ending
  level. It stood in one column alone and took more pages than in Word.
- A line stands between the columns of a Word document's footnotes where the
  page's text has one, and none beside a column no text reaches, as in Word.
- A footnote in a Word document's table stands at the foot of the page its row is
  on, as in Word. It didn't show.
- A Word document's footnotes set to start again on each page do, those in its
  tables too, as in Word. They numbered on from page to page.
- A Word document's table over the end of a long footnote in columns goes on to
  the next page where it doesn't fit, and no longer runs past the page's foot.
- An edit to a Word document's table no longer adds page after page without end
  where a merged cell in its rows is cut between pages.
- An edit to a Word document no longer adds page after page without end where a
  paragraph kept with the next one has a footnote, and the next one has too.
- A Word document opens where a paragraph kept with the next one goes on to the
  next page together with a floating picture in it, and what follows doesn't fit
  below them there. The document never finished opening.
- A Word document opens where a table row kept with the next one has footnotes
  that fill its page. The document never finished opening.
- An edit to a Word document leaves every page as opening the file would lay it
  out. Now and then a footnote stayed on the page its table row had left, or a
  floating picture on the page after its text had moved up.
- A table row of a Word document that doesn't fit above a long footnote goes on
  past the pages the footnote fills, as text does. It could print over the
  footnote.
- A Word document opens where a table's last row is hidden and kept with the
  paragraph after it, and the table goes to the next page with that paragraph
  where it doesn't fit, as in Word. The document never finished opening.
- A row of a Word document's table kept with the next stays with it where a
  hidden row stands between them, as in Word. It stayed on the page before.
- Deleting the paragraph above a table with a footnote, on a Word document's page
  in columns, lets the table take the whole column. It could break where it had
  under the paragraph until the document was opened again.
- A paragraph of a Word document that is all hidden takes no line and draws no
  list number, as in Word. It left an empty line. A table row goes where all its
  text is hidden, and one marked hidden whose text isn't stays.
- Typing in a long table of a Word document stays fast however long the table is,
  and a long table opens and takes a new row many times faster, one with
  footnotes and merged cells most of all. The whole table was laid out again for
  every page it took and for every page's footnotes, up to 40 seconds a keystroke
  in a hundred pages.
- Typing in a Word document with footnotes redraws only the pages it changes.
  Every page in view with a footnote was drawn again at each key.
- A merged cell of a Word document's table going on onto the next page keeps its
  text there when a row beside it grows shorter. The text on the next page
  disappeared.
- Merging cells in a Word document's table beside a merged cell going on onto the
  next page no longer crashes the app, lays the table out without end or loses
  the text that cell has there.
- Setting the font size of a long table or a long text, and undoing it, is
  several times faster in every document. Each cell was looked for from the
  table's top, and each stretch of text from the first, and each row of a Word
  document's table was prepared for every page after its own.
- An edit to a Word document shows the page in view first and lays out the pages
  after it once the app is idle, as an open does. Every page the edit moved was
  laid out before the first one showed, over a second for a paste into a table of
  two hundred pages.
- The first edit to a long Word document is as fast as the ones after it. It took
  0.6 seconds in a table of a hundred pages, putting the document's text in its
  edit log. The app now does that while it is idle, once the caret is in the
  text.
- Growing or shrinking the font, indenting, bold and the other toggles, and
  dragging a margin on the ruler take in the whole selection of a Word document
  still being laid out. They passed over the text on pages not laid out yet, or
  went by the ones that were. The Up, Down, Home and End keys do the same there,
  where they did nothing.
- Growing or shrinking the font and indenting go from what a Word document's
  Pageless view shows. They went from the pages as they were when the view was
  turned to, so text set to 40 points there grew to 10.5, and passed over the
  text on pages not laid out by then.
- A Word document's sections number their pages as in Word, each in its own
  format (i, ii, iii or A, B, C) and from its own start, and a save keeps the
  setting. Every page showed its place in the document, and a file saved after
  an edit lost the numbering.
- "Page 1 of 5" within a section of a Word document counts the section's pages,
  and a page number asking for Roman numerals or letters shows them. Both showed
  what Word had last saved.
- An odd-page or even-page section of a Word document goes by the page's number,
  and the blank page before it is empty, as in Word. It went by the page's place
  in the document, and the blank page repeated the header and footer.
- A page number in a Word document follows its chapter's ("2-14") where the
  section asks for it, as in Word. It stood alone.
- "See page 12" in a Word document shows the page its bookmark stands on, and a
  page number in a text box the number of its page, as in Word. Both showed what
  Word had last saved.
- Pages, lists and notes in a Word document number as "1st", "First" or "One",
  and in Chinese, Japanese, Korean, Arabic, Hebrew, Hindi, Thai, Russian and
  Vietnamese formats, as in Word, and a save keeps the format. They numbered
  1, 2, 3, and a file saved after an edit lost the format.
- A Word document with mirrored margins swaps the left and right ones on its
  even pages, and puts a blank page between two sections that would meet on
  pages of one side, as in Word. Every page had an odd page's margins.
- A Word document's gutter takes its room at the page's binding edge, as in
  Word, and a save keeps it. Its pages were laid out without one, and a file
  saved after an edit lost it.
- A Word document's list under a bullet starts its numbers again, a level the
  list skips counts as its first number, and an empty item shows its number, as
  in Word.
- A Word document's line counts the width of a page number, a reference and a
  note's number in it, and wraps inside one written in words, as in Word. Text
  ran past the margin after one, and a tab after one jumped too far.
- A word in a Word document no longer breaks across lines where a bookmark, a
  comment or hidden text stands inside it.
- A symbol put in a Word document by Word's Insert > Symbol shows. It was missing
  from the page, and from a file saved after an edit.
- A symbol in Wingdings, Webdings or another symbol font is drawn from the font
  itself where the app gives it, the file embeds it or the device has it. A
  lookalike or a bullet was drawn.
- Where Wingdings or Webdings isn't there, its symbols look closer to Office's, take
  the text's color and need nothing from Google Fonts. Some were blank, a bullet, a
  letter or a color emoji.
- A Word document's list numbers on through a table, from cell to cell and out
  below it, as in Word. It started again in every cell.
- A list number in a Word document's table cell narrower than it stays whole and
  keeps its text. It broke across lines, and its text went missing.
- What is wider than its table cell in a Word document, such as a picture, a list
  number or text indented past the edge, is cut at the cell's edge, as in Word.
  It was drawn over the next cell.
- A row of fixed height in a Word document's table stands just that high, as in
  Word, its text cut at the cell's margins. It stood higher by the line above it,
  and one taller than a page was split between two.
- A Word document's table goes on to the next page where the line under a row
  doesn't fit, as in Word. The row stayed, its line drawn past the page's foot.
- A Word document's table that goes on to another page ends the page on its
  bottom line and opens the next on its top one, as in Word, a row split between
  them clear of both. It drew the line between two rows there, thinner or
  thicker, and over the text of a split row.
- A merged cell in a Word document's table shows its last line whole. The rows it
  spans stood short by the line above it.
- A merged cell in a Word document's table goes on over the page where the row it
  starts in is split between pages. It kept all its text on the first page, the
  end of it off the page's foot, unseen.
- A row of a Word document's table made taller by the merged cell ending in it is
  split at the page's foot, as in Word. The whole row went to the next page.
- A merged cell reaching the last row of a Word document's table stands clear of
  the table's bottom line. Its last line of text stood on it.
- A merged cell in a Word document's table ends above a row with no cell of its
  columns, one with fewer cells or a wider cell there, as in Word. It ran on over
  that row, and the merged cell after it was hidden, text and all.
- A merged cell in a Word document's table split between pages goes from all of
  them when the row it starts in is hidden, as by a view of the document without
  a tracked row. Its text stayed on the pages after the first.
- A row with fewer cells than a Word document's table has columns leaves the rest
  empty, as in Word. An empty box was drawn in each.
- The text of a Word document's table cell aligned to the bottom or the centre
  goes on at the top of the next page, as in Word. It was aligned there too.
- A picture wider than its paragraph in a Word document, centred or aligned
  right, starts where the paragraph does, as in Word. It ran off to the left.
- A shape in line with a Word document's text shows whole where it, its glow or its
  shadow reaches above its line, as in Word. Its top was cut off.
- A picture taller than its line in a Word document's table cell or text box shows
  over the text above it, up to the top of the cell or box, as in Word. It was cut
  off at its line.
- A picture in the old VML format in a Word document, and an embedded object's,
  shows whole where it is larger than its line, table cell or text box, as in
  Word. It was cut off there.
- Text too tall for the first line of a Word document's text box is cut at the box's
  top margin, as in Word. It was drawn past it.
- A header or footer of a Word document that shows the heading of its page shows
  the one standing there, or its number, as in Word, and follows an edit. Every
  page showed the heading Word had last saved.
- A tall header or footer of a Word document moves the text of its own pages
  alone, as in Word. A letterhead on the first page pushed the text down on every
  page of its section.
- Text after a right-aligned or centered tab in a Word or PowerPoint file fills
  its line before it goes on to the next, and a word with no room after a tab
  takes the tab along, as in Office. Where the text was too long for the room
  left, all of it went to the next line.
- A line in a Word or PowerPoint file ends after a hyphen or a dash before a
  digit too, as in Office, in "COVID-19", "2025-03-28" or "10–20". The whole of
  it went to the next line.
- Text after a decimal tab in a Word or PowerPoint file lines up on its decimal
  point, or right after its number, as in Office. It ended at the tab stop, so a
  column of numbers with different decimals stood uneven.
- Numbers in the cells of a Word document's table line up on the cell's decimal
  tab stop with no tab typed, as in Word. They stood at the cell's edge.
- A paragraph's tab stops in a Word document add to those of its style, of the
  style that one is based on and of its list, and clearing one leaves the others,
  as in Word. One stop of a paragraph's own took all of its style's away.
- A tab stop past a paragraph's right indent in a Word document is kept, as in
  Word, so a table of contents lines its page numbers up beyond its entries.
- A paragraph's borders and shading in a Word document stand clear of its text on
  both sides and take in a hanging first line, as in Word. They sat against the
  text, and shading showed between the lines of a double border.
- Paragraphs bordered alike in a Word document share one box, as in Word: only
  their spacing stands between them, the sides and the shading run through it,
  and the box stays open over the end of a page. They stood too far apart, and
  the sides broke off in the gap.
- A bordered paragraph's last line in a Word document goes on to the next page
  where its bottom border doesn't fit, as in Word. The border was drawn in the
  page's margin.
- Typing on one page of a Word document no longer takes the shading and borders
  off the paragraphs of the pages after it.
- An edit to a Word document's table lays its cells' text out in the room they
  come to have. Some was left broken to the width or height of another piece of
  the cell.
- A Word document opens where a merged table cell with text beside a picture
  moves to the next page for a footnote. Opening it, or editing above such a
  table, added pages without end.
- A picture with text around it in a Word document's table cell that doesn't fit
  at the foot of a page goes on to the next with its text, as in Word. The text
  of a cell merged down went on alone, and the picture stayed behind, running off
  the page.
- A word with no room beside a picture in a Word document goes below the picture,
  as in Word. It was split into letters down the side of it.
- A thick-thin, thin-thick or triple border in a slide's table shows its separate
  lines, as in PowerPoint. It was drawn as one thick line.
- The borders of a slide's table run on from cell to cell as one line and meet
  square at the corners, as in PowerPoint, and a double one shows both its lines.
  Dashes started again at every cell, and the corners had notches. Where two cells
  set the border between them, the upper or left one's shows, not the wider, and a
  table that names no style has PowerPoint's plain grid.
- A picture that fills a cell of a slide's table shows. It wasn't drawn, and a saved
  file could lose it.
- A line set to draw inside its shape's edge does, as in PowerPoint and Word. It
  was drawn over the edge, half of it outside.
- A line that doesn't say how its corners join rounds them, as in PowerPoint, round a
  shape, a picture or text and in a chart. They came to a point, and a thick line's
  sharpest ones to a spike.
- A horizontal or vertical line with a radial, rectangular or path gradient shows. It
  wasn't drawn.
- A glow, a shadow and soft edges follow what a shape shows, as in PowerPoint: the
  line of one with no fill, dashes and all, the opaque part of a picture, a group's
  shapes together. A shape with no fill had a solid box of its glow's color behind it.
- Soft edges leave a shape's glow and shadow whole, as in PowerPoint. They faded with
  the shape. A glow and a shadow on one shape are no longer cut off.
- A shadow or a reflection set not to turn with its shape stays as it is on the page,
  as in PowerPoint. It turned and flipped with the shape.
- Reflections, and text with soft edges or an inner shadow, show in an exported PDF
  opened in macOS's Preview. They were cut off, solid or missing.
- A double, thick-thin or triple line round a picture shows its separate lines,
  and round a shape its corners are Office's: every line in it turns about the
  same point. Round a picture it was drawn as one thick line.
- A box drawn by an older Word keeps its square corners under a thick line. They
  were rounded.
- A shape, a picture or text with one of the twenty preset shadows casts it as in
  PowerPoint and Word: leaning, larger or smaller as its number says, sharp, and
  with a second, lighter one for three of them. Most were out of place or blurred.
  A group casts none.
- The scaled or skewed shadow of an arrow, or of any line with two ends, and its
  reflection land where PowerPoint puts them. They sat too close to the line.
- An open arrowhead ends in a sharp point and has PowerPoint's proportions. Its
  point was rounded, and a long one was too long.
- A line joins its stealth arrowhead, whose notch is as deep as PowerPoint's. There
  was a gap between the two. A curved line is no longer cut too short before an
  arrowhead of any kind.
- No thin seam shows between a line and its triangle, dot or diamond end, and a
  see-through line is no longer darker where it runs under its arrowhead.
- A shape, a picture or text in 3-D stands as one solid, as in PowerPoint. Its
  line follows its bevel, its depth takes the line's color and begins behind the
  bevel, a contour runs along every edge in sight, and each side is shaded by the
  way it faces. The line lay flat over the bevel, and text's depth was all one
  color.
- Every 3-D light and material looks as in PowerPoint, wireframe included. All
  but a few lights had the wrong color or side, and several materials looked like
  plastic.
- A group turned in 3-D turns as one, its shapes, pictures and text together. It
  was drawn flat.
- A gradient of two colors in an Office document eases from one to the other, as
  in PowerPoint, Word and Excel. It ran straight, and looked darker through the
  middle. An Excel cell's gradient still runs straight, as Excel's does.
- A theme color made more saturated than it can be is as bright as in PowerPoint.
  It was too pale, most of all in the gradients of PowerPoint's themed table
  styles.
- The header row of a slide's table in Themed Style 1 no longer has faint lines
  between its cells.
- A diagonal border of a slide's table cell runs from corner to corner, over the
  borders it meets. Its ends were cut off, and in a right-to-left table the lines
  of a thick-thin one were the wrong way round.
- A gradient on a shape in a Word, PowerPoint or Excel 97–2003 file keeps its
  direction, its bands and its spread from a corner or the center, as in Word and
  PowerPoint. Most ran as a plain blend, often the wrong way round.
- An indented paragraph beside a picture in a Word document starts where Word
  starts it, and a list's text at the same tab stop. The indent was added on to
  the picture's edge.

### udoc-viewer and udoc-editor

#### Added

- `renderPage()` and `exportPageToBytes()` take a `sheet`, the 0-based index of
  the sheet of a workbook to draw, without showing it. A hidden sheet draws too,
  which `goToSheet()` rejects for.
- `exportPageToBytes()` takes a `rect`, the part of the page to export as a PNG,
  in the page's own space. A sheet too large for an image exports in parts.

#### Changed

- The View menu is at the toolbar's left, after the side panel's button and
  before the page and zoom controls where they're docked there. Present stays on
  the right.
- A page that loads the packages through an import map, with no build step, maps
  `@docmentis/udoc-tools/internal` too, to the package's `dist/internal.js`.

#### Fixed

- `exportPageToBytes()`, `exportToBytes()` and `print()` wait for the fonts
  already being fetched when they're called. One that arrived while a page was
  being drawn left the page in a stand-in.
- A slide show's first slide arrives by its transition whichever it is, from
  black as in PowerPoint. Uncover, Comb, Page Curl, Curtains, Airplane and others
  that move the slide before showed the first slide at once.
- A slide show puts a shape back once an animation set to rewind when done playing ends,
  as PowerPoint does. It left the shape as the animation did.
- A shape that fades or wipes in and, set to auto-reverse, back out shows once the
  animation ends, as in PowerPoint. It stayed hidden.
- An animation a file has repeat for a time, with no count, plays until that time is up.
  It played once. One with a time of 0, which PowerPoint takes for none, plays in full. It
  was over as it started.
- A slide show dims a shape to a color or hides it after its animation, then or on the
  next click, where a PowerPoint file says to. It left the shape as it was.
- Line Color and the other animations of a color play on a line or a connector.
- A slide show or preview frees the graphics memory it drew with as it ends.
  After some sixteen in a row the browser logged an error for each more.
- The document has the keyboard after a slide show started from the Present menu, and
  after Set Up Presentation. Page Down, Cmd+Z and other keys did nothing until a click.
- A menu row that opens a fly-out, as a line's Weight and Dashes do, opens it at the
  first tap on a touch screen. The tap closed it again.
- A click on a menu row that opens a fly-out leaves it open. The mouse opened it by
  pointing at the row, and the click closed it.
- The fly-outs of a color menu stay inside the viewer on a narrow screen, and one opened
  by keyboard closes the one before.

### udoc-editor

#### Added

- A Format panel beside the page sets the fill, line, shadow, glow, reflection and
  soft edges of the shapes selected, or takes them away, each change showing as
  it's made. More Fill Options…, More Line Options… and More Effect Options… open
  it, as Format Panel at the end of the Shape tab does, and it follows the
  selection to the cells of a slide's table or a workbook, or to the slide's
  background. A drag of a slider is one undo step.
- Several shapes are formatted together in it: what they differ in shows as mixed,
  and a change to one part, such as a color, keeps the rest of each.
- A color has an opacity, and so has each of a gradient's stops, on a shape or a
  slide's background. What's see-through shows over checks.
- A shape's or a slide's gradient can be Rectangular, or Path, which follows
  the shape's outline, and a shape's can stay put as the shape turns: Rotate
  with Shape.
- A picture that fills a shape, a slide's background or a slide's table cell
  takes an opacity, which a shape's Fill menu sets too, and can be tiled, at a
  scale. A shape's can stay put as the shape turns.
- A shape's line takes a color with an opacity, a gradient or a pattern, eleven
  kinds of dashes, compound lines, caps and joins, and an open line's arrowheads
  and their sizes.
- Effects, beside Fill and Line on the Shape tab, gives the selected shapes,
  pictures and groups an outer or inner shadow, a glow, a reflection and soft
  edges from its menu, and the Format panel sets each one's color, opacity and
  measures.
- Shapes, pictures and connectors can be made 3-D. The Effects menu gives them a
  bevel or a 3-D rotation, and the Format panel sets a bevel's size, the angles of
  a rotation and its perspective, a depth and a contour, and the material and the
  light they show in.
- The Line menu sets the arrowheads of a connector, or of any open line: Start
  and End.
- The color menus of a gradient or a pattern list the recent colors and ring the
  one in use.
- The Shading menu of a slide's table sets the color's opacity, and More Fill
  Options… gives cells a gradient, a pattern or a picture.
- A slide's text color takes an opacity, from its menu.
- Headers and footers in a Word document, as in Word. A double-click in a
  page's top or bottom margin puts the caret in the header or footer that page
  shows, and Header and Footer on the Text tab, after Page Setup, do so on the
  current page. Where the page shows none, it makes one, empty, which every
  section with none shows; that's one undo step. In it, typing, deleting,
  pasting and formatting edit it, and Page Setup sets its section. A
  double-click in the body leaves it, at the click; Escape, and Close Header
  and Footer on the Text tab while the caret is in one, return the caret to
  where it was in the body. While the caret is in a header or footer, the
  body shows dimmed, and a line marks each page's header and footer, tagged
  as Word tags it: Header, First Page Header, Even Page Footer and so on,
  with the section's number where the document has more than one, and Same
  as Previous where a section shows the one above's. The rulers then measure the header or
  footer: its paragraph's indents and tab stops, and down from its edge at
  the page's edge to the body's, dragging the first moving the header or
  footer and the second resizing the body.
- Page Number on a Word document's Text tab puts a page number at the caret,
  each page showing its own. While the caret is in a header or a footer, the
  Text tab shows Remove Header or Remove Footer, which empties it, and Link to
  Previous, in any section but the first: turned off, the section gets a header
  of its own, a copy of the one it showed; turned on, it shows the section
  above's again. Track Changes doesn't record Link to Previous, so it isn't
  offered while recording. Page Setup's Different odd and even gives the
  document's even pages a header and footer of their own. Each is one undo
  step.
- A click in a Word document's footnote or endnote puts the caret in it, as in
  Word, and a click in the body goes back. In it, typing, deleting, pasting
  and formatting edit it, and a footnote's area grows up the page with its
  text.
- Footnote and Endnote on a Word document's Text tab, after Page Number, put a
  numbered note's reference at the caret and the caret in the note, as Word's
  Insert Footnote and Insert Endnote do; the document's first makes its notes
  part. It's one undo step, and Track Changes records the reference. Deleting
  a reference takes its note out of the saved file; pasting a copied one pastes
  a copy of its note.
- A Footnote and Endnote dialog after them sets how the caret's section's notes
  stand and number, as Word's does: footnotes at the page's foot or under its
  text, endnotes at the end of each section or of the document, and each
  kind's number format, the number it starts at, and whether it starts again
  each section, or for footnotes each page. Its Convert makes every footnote
  an endnote, every endnote a footnote, or swaps them, as Word's Convert Notes
  does. Each is one undo step.
- A right-click in a Word document's footnote offers Convert to Endnote, and in
  an endnote Convert to Footnote, as Word's does: that note alone becomes the
  other kind, and the caret goes on in it.
- An Animation tab on a deck sets how a slide show arrives at a slide: the
  transition, from PowerPoint's gallery, its direction and other options, how
  long it takes, and whether the show moves on at a click, after a time or
  both. It goes to the slides picked in the thumbnails or the current one, or to
  all of them, and plays once as it's picked.
- The Animation tab animates a slide's shapes, too, with every entrance, emphasis,
  exit and motion path PowerPoint offers. It sets an animation's direction and other
  options, the color Fill Color and its like bring, how often it repeats, what it
  starts on, how long it takes and its delay.
- Effect Options sets what an emphasis changes a shape to: the font, size or style of
  Change Font, Change Font Size and Change Font Style, and any size, turn or transparency
  for Grow/Shrink, Spin and Transparency, typed where PowerPoint's steps have none. A
  repeat count can be typed too.
- Smooth Start and Smooth End, in Effect Options, set how long an animation speeds up and
  slows down for. A motion path does both unless told.
- Auto-Reverse, in Effect Options, has an animation play back again each time. Rewind When
  Done Playing, in Timing and in the Animation Panel, has its shape go back to how it was
  before it.
- After Animation, in Effect Options, has a shape turn a color picked on the click after
  its animation, as points already talked through do, or hides it, then or as the
  animation ends.
- Animate Text, in Effect Options, has an animation play its shape's text word by word or
  letter by letter, with the delay between them, as PowerPoint's does, or in reverse order,
  the last first. By Paragraph has In Reverse Order too, for the last paragraph to come in
  first, and Advance Automatically, for each to follow the one before it without a click,
  after the delay typed. Group Text sets how many levels of its paragraphs come in on their
  own, and Animate Attached Shape whether the shape's own fill and outline come in ahead of
  them.
- Repeat can have an animation play again and again for a time typed in seconds, which
  PowerPoint plays but has no field for. An animation a file already repeats that way shows
  its time.
- Its Animation menu has the animations selected play another, or, with a shape selected,
  adds one to it. Add Animation, there and in the Animation Panel, always adds one, beside
  those the shape has.
- A shape's text comes in as one object, all at once or by paragraph, and goes on so
  as it's edited: a new paragraph plays as the one before it does. A click on another
  shape of the slide can play an animation instead of the show's next click.
- A shape copied or cut brings its animations where it's pasted. They play after the
  slide's own, each starting as it did, and one undo takes both away.
- An Animation Panel, beside the slide, lists its animations in the order they play, each
  by the text of what it plays on, with a bar of when it plays after its click. It plays
  those picked, adds and removes them, moves them by a drag, and has a field for each of
  their start, duration, delay, repeat and trigger. While it or the tab is open, each
  animated shape, and each paragraph of a text built by them, shows the clicks its
  animations play at; pressing a number picks them. An animation is selected apart from
  its shape: selecting a shape selects none of its animations, and Delete takes an
  animation selected and leaves its shape, which is outlined.
- The path a motion path takes its shape along is drawn on the slide. Its handle turns
  and stretches it, a closed one's make it larger or smaller, and Effect Options has
  Reverse Path.
- Custom Path, in Animation and Add Animation, draws a motion path on the slide: a line,
  a curve through each point clicked, or a free form of corners and lines drawn by hand.
- Set Up Presentation has Loop continuously for a deck in edit mode: its slide show
  starts again after the last slide. The file keeps it, as PowerPoint's Set Up Slide
  Show does. The `translations` key `slideShowSetup.loop` is new.

#### Changed

- The Format panel takes the place of the Fill and Format Background dialogs,
  whose changes showed only once applied. Reset Background and Apply to All are in
  the panel.
- A gradient's stops are added by the Add Stop button alone, beside Remove Stop.
  A press on the bar between them no longer adds one.
- `translations` no longer takes the `paintOptions.*` strings, of a dialog that
  was never shown, or those of the Fill dialog alone: `background.title`,
  `fill.apply`, `fill.formatCells`, `fill.formatShape` and `fill.pictureHint`.
- `execute` resolves with `headerInserted` and `footerInserted` for the Word
  commands `createHeader` and `createFooter`, named as every other outcome of
  something put in is. They were `headerCreated` and `footerCreated`.
- The Word command `setSectionProperties` is `patchSectionProperties`, as it keeps what
  it isn't given. It takes the same, and the section's footnote and endnote settings.

#### Fixed

- A new weight, dash or arrowhead for several shapes whose lines differ keeps the
  rest of each line. It gave them all one color.
- A change to a gradient keeps the rest of it. The Fill dialog turned a
  rectangular or path gradient radial, changed the direction of one scaled to its
  shape, rounded its angle and its stops' positions, and set it to rotate with its
  shape.
- A new color for a gradient's stop keeps the stop's opacity.
- A new fill for a slide's table cell shows at once. It showed only once the page
  was zoomed.
- A deck with notes made a template keeps its notes master. It was left out of the
  saved file.
- A section started by a section break has its header and footer linked to the ones
  before in the saved file, Same as Previous in Word, as one made there has. They
  weren't linked.
- A slide duplicated or pasted keeps its animations, which played on nothing in
  the copy, and its connectors stay joined to its shapes.
- Deleting a shape takes its animations with it. The others start as they do once
  PowerPoint deletes it, and an undo brings them all back. They stayed on the slide
  and in the saved file, playing on nothing.

#### Removed

- The Word command `setSectionPageMargins`: `patchSectionProperties` sets a
  section's margins as its `pageMargins`, with the rest of its page setup.

### udoc-node, udoc-cli, udoc-server and udoc-mcp

#### Changed

- Documents open faster: of the fonts the packages ship, only those a document
  uses are read, not all of them for each one.

### udoc-tools

#### Added

- The text, table and picture tools edit a Word document's footnote or
  endnote at `[{ footnote }]` or `[{ endnote }]`, by the id its reference
  gives, each edit the engine's `editFootnoteText` or `editEndnoteText`, a
  tracked change with `track`. They only read a note before.
- An agent sets how a slide show arrives at a presentation's slides and moves on, and
  animates their shapes, by PowerPoint's names for the effects. `read_slides` gives
  each slide's transition, which `patch_slide_transition` sets. `read_animations` gives
  what each slide plays, in order, with the click it plays at, how long after that it
  starts and where a motion path takes its shape, and `list_animation_presets` what
  there is to play.
- `create_animations` adds animations, a text's paragraphs one by one too and one that
  recolors a shape in any color, and `replace_animations` has shapes play one and nothing
  else. `set_animation_preset`,
  `patch_animations`, `set_animation_trigger`, `set_animation_text_build`,
  `reorder_animations` and `delete_animations` change those there are. An `animations`
  guide says how to pace a slide with them.
- `create_animations` and `patch_animations` take a `setting`: the font, size or style an
  emphasis changes text to, how large a shape becomes, how far it turns or how much shows
  through. `read_animations` gives it back the same way.
- `create_animations` and `patch_animations` take an `easing`: how much of its duration an
  animation speeds up over from its start, and slows down over to its end; an `autoReverse`,
  which plays it back again; and a `rewind`, which puts its shape back as it ends. Their
  `repeats` can be `{ seconds }`, to play again and again for that long.
- `create_animations` and `patch_animations` take a `textUnit`, which plays a text word by
  word or letter by letter, from the last if it goes `backwards`. `read_animations` gives it
  back, and says how long an animation `lasts` in all. A text built `byParagraph` comes in
  from its last paragraph with `textBackwards`, without a click for each with
  `textAdvanceAfter`, and over its shape, there already, with `textWithShape` false.
- `create_animations` and `patch_animations` take an `afterEffect`: a color the shape dims
  to on the next click, or that it hides, then or as the animation ends. `read_animations`
  gives it back the same way.
- `create_animations`, `replace_animations` and `patch_animations` take a motion path of
  the agent's own: the points it goes through, in lines or a curve, closed or not, from
  where the shape stands, to it, or on from where another path left it. `read_animations`
  gives it back the same way.
- `get_editor_state` tells the animations a person has selected on a slide, by the ids
  the animation tools take, so "make this slower" is about the one they picked.
- `patch_slide_show` has a presentation's slide show start again after its last slide,
  for a screen that plays on by itself, and `get_structure` says where it does.

## [0.9.9] - 2026-12-21

Built on `@docmentis/udoc-wasm` 0.9.9.

### udoc-viewer and udoc-editor

#### Fixed

- An app built for production with webpack 5.114 or later loads. webpack's
  new built-in minifier wrote an assignment to `void 0` into the packages'
  code, so the page stopped on "Invalid left-hand side in assignment" before
  the engine loaded.
- `create(null)` outside a browser, as in Node or server-side rendering,
  rejects with a `UDocError` whose `code` is `"unsupported"` again. In 0.9.8
  it threw a `ReferenceError`, "document is not defined".

## [0.9.8] - 2026-12-21

Built on `@docmentis/udoc-wasm` 0.9.8.

### All packages

#### Added

- Apple's Pages, Numbers and Keynote files open, from the apps since 2013,
  and save in the matching Office format: a Pages document (`.pages`, a
  template `.template`) as a Word document, laid out as Word lays it out,
  saving as `.docx` (a template as `.dotx`); a Numbers spreadsheet (`.numbers`,
  a template `.nmbtemplate`) as an Excel workbook, a sheet to each table, as
  Numbers' own Excel export makes it, saving as `.xlsx` (a template as
  `.xltx`); and a Keynote presentation (`.key`, a theme `.kth`) as a
  PowerPoint presentation, saving as `.pptx` (a theme as `.potx`). Their
  tables, charts, comments and presenter notes open, and a spreadsheet's
  conditional highlighting and pop-up menus. A file protected by a
  password opens once its password is given, and saves as `.docx`, `.xlsx`
  or `.pptx` protected by the same password. A presentation's transitions
  and builds play, each as PowerPoint's nearest effect, but for a bounce,
  flip or pop action. A file from iWork '09 opens too, as today's apps open
  it: its tables, charts, comments and tracked changes, a Pages document's
  text wrap, the objects a section repeats on each page and the pictures
  placed on a page, and a presentation's transitions and builds. Its
  comments open without their dates or replies. An '09 file protected by a
  password doesn't open, nor a file from iWork '08 or earlier.

#### Fixed

- A presentation's shape in PowerPoint 97–2003's 3-D, in a `.ppt` or a
  `.pptx`, is lit and put in perspective as PowerPoint draws it, a wireframe
  as its edges alone, and its text stays flat over the solid. Its faces and
  sides took the wrong shade, some of them black.
- Text in a presentation spaced wider than single lines up as PowerPoint sets
  it, a centred title included. Its lines sat lower, the further the wider the
  spacing.
- A presentation's table takes the deck's and its cell's own default text
  styles, as PowerPoint does, kerning included, where a header's word such as
  "Approval" could break in two.
- A document's columns balanced before a continuous section break keep the
  split a column break makes in them. Their lines overlapped, and the rest of
  the document didn't show.
- A word too wide for the gap beside a picture that text wraps tightly around
  moves on whole, past the picture or to the next line, where it broke inside
  the word.

### udoc-viewer and udoc-editor

#### Added

- `ribbonTabStyle: "auto"`, now the default, shows the ribbon's tabs by name
  while they all fit the toolbar and as icons when they don't. It was `"icon"`;
  pass that to keep the icons in a wide window.
- A click on a schedule's selected row, in its table or the Gantt beside it,
  clears the selection, as Escape on the rows does. A click on one row of a
  run still selects that row alone.
- The loading overlay covers a viewer's or an editor's container while it
  starts, its bar running over "Preparing…", and on through the document
  opened as it starts, toolbar included. On a first visit the engine takes
  longer to load than any document, and nothing showed until it had.
- `preload()` fetches and compiles the engine as a page loads, ahead of its
  first viewer or editor, given the `wasm` option they will be created with:
  `UDocViewer.preload()`, `UDocEditor.preload()`. The page keeps it.

#### Changed

- The ribbon's tabs, the side panel's and a workbook's sheet tabs are plain
  buttons, the open one marked by a bar on the line between it and what it
  shows, and each square on that side. The ribbon's and the sheet tabs were
  drawn as folder tabs, and the panel's open tab was filled. A coloured sheet's
  tab is tinted with its colour while closed, its name in the full-strength
  text colour, and filled with it while open, the other way round from before.
- The View and Present tabs left the ribbon, which keeps the tabs that edit
  the document. Both are menus on the toolbar's right, before Search: Present,
  the ways to start the show, then View, each choice (Pages or Pageless, how
  the pages scroll and pair up) a row of buttons and each setting a switch. A
  schedule's View tools always show under the toolbar, with no tab, and its
  column titles and timescale are 40px tall, as a side panel's header is,
  where they were 36px.
- A page fetches and compiles the engine once, however many viewers, editors
  and local collaboration services it starts; each still runs an engine of its
  own. Each used to fetch and compile the binary itself, so where the
  browser's cache couldn't keep it, as in a private window, every new viewer
  downloaded it again, and opening a document in a fresh viewer took seconds.
- The loading overlay's wordmark is in the brand's colours, a slate "doc" and
  an indigo "Mentis", as the "Powered by docMentis" mark is, in either theme.
  It was in the UI's greys.

#### Fixed

- The Pan and Zoom pointer tools work on a schedule's Gantt and usage views,
  beside its table, where a press under either selected rows. Pan drags them
  across and the rows up and down. Zoom zooms the timescale in on a click, out
  with Alt, and fits it to the days a sweep spans.
- With a license, `showLoadingOverlay: false` and `hideAttribution` hold from
  the first open on. Where the engine took over 300ms to check the license,
  that open showed the overlay, wordmark and all.

### udoc-editor

#### Added

- Links in a Word document's and a deck's text. Link on the Text tab, or
  Ctrl/Cmd+K, opens a dialog of the link's text and address: a web address,
  completed with `https://` where it has no scheme, or an email address,
  completed with `mailto:`. It links the text selected, or at a caret the link
  the caret is in; text typed in it replaces that text, and at a caret in no
  link goes in there, the address where no text is typed. A right-click offers
  Link, and in a link Edit Link, Open Link, Copy Link and Remove Link. A Word
  document's link takes its Hyperlink style, or the theme's link colour and an
  underline where it has none. Text typed at a link's end isn't linked. A Word
  document doesn't offer a link while Track Changes records.
- Pictures in a Word document. Image on the Text tab, and `insertImage`, put
  the picture at the caret, in the line, at its own size scaled down to fit
  the width of the text it's in and the height of the page's. A selection is
  replaced. It's one undo step with its image.
- Page and column breaks in a Word document. Breaks on the Text tab offers Page
  Break and Column Break, and Ctrl/Cmd+Enter and Ctrl/Cmd+Shift+Enter put them
  in, as in Word: at the caret in the body's text, ending the paragraph there,
  so the text after it starts the next page or column. Track Changes records
  them.
- Section breaks in a Word document. Breaks on the Text tab offers Section
  Break (Next Page), (Continuous), (Even Page) and (Odd Page), as in Word: at
  the caret in the body's text, ending the paragraph and its section there, the
  next section starting as the row says. Both keep the page setup, headers and
  footers of the section they were split from. It's one undo step.
- Backspace or Delete across a section break in a Word document takes it out,
  as in Word: its two sections join, keeping the setup of the one after, in one
  undo step. Track Changes records it; accepting joins the sections and
  rejecting keeps both. A break on a paragraph of its own goes with a Backspace
  after it.
- A Paragraph dialog for text in a Word document, a deck or a shape, as in
  Word and PowerPoint: Line Spacing Options at the foot of the Line & Paragraph
  Spacing dropdown opens it, and so does Paragraph in the right-click menu over
  text. It sets the paragraphs' alignment, left indent, first-line or hanging
  indent, space before and after in points, and line spacing (Single, 1.5
  lines, Double, Exactly or Multiple). In a Word document it also sets the
  right indent, At least spacing, mirror indents, no space between paragraphs
  of the same style, and Widow/Orphan control, Keep with next, Keep lines
  together and Page break before. A field the paragraphs disagree on opens
  blank and, left so, changes nothing.
- A Page Setup dialog for a Word document's sections. Page Setup on the Text
  tab, after Breaks, opens it on the section the caret is in: its margins, its
  orientation and paper size (Letter, Legal, Tabloid, A3, A4, A5 or a width
  and height of its own), in inches, millimetres or points, where it starts
  (Continuous, New column, New page, Even page or Odd page), Different first
  page, and how far its header and footer stand from the page's edges. It's
  one undo step, and Track Changes records it.
- A right-click on text outside the range selected puts the caret where it
  landed, as a click does, so the menu acts on what was clicked. On the range
  it keeps the range.

#### Changed

- The mode switch offers Viewing, Suggesting and Editing, in that order. It
  offered View, Edit and Review. The modes' ids, `"view"`, `"review"` and
  `"edit"`, are unchanged.
- A schedule opens in Viewing alone, whatever mode is asked for: it has nothing
  yet to edit, so the mode switch doesn't show for it.

#### Fixed

- Shift+Enter breaks the line within its paragraph in a Word document's and a
  deck's text, as in Word and PowerPoint. It started a new paragraph, as Enter
  does.

### udoc-tools

#### Changed

- A Word document's body is one text, every section's, as the engine now holds
  it. A path's first step to it is `{ body: true }`, which takes the place of
  `{ section: id }`, and a range runs across a section break as it runs across
  a paragraph's end, so `end` no longer names a section. `get_structure` lists
  each section by its number, `n`, from 1, with its part of the body as a
  range, and no id; `set_section_page_margins`, `create_header` and
  `create_footer` take that number as `section`, and `get_editor_state` tells a
  header's or a footer's text with it. A collaborator's selection in the body is
  `bodyText`, and one across sections is no longer told apart.

#### Removed

- `insert_comment_between`: `insert_comment` puts a comment on a range across
  sections, which is now one range of the body.

### udoc-demo

#### Changed

- A sample opens from its address, which the viewer or the editor
  downloads, its loading overlay showing how far. The demo used to download
  it first, with nothing on screen until it had.

## [0.9.7] - 2026-12-18

Built on `@docmentis/udoc-wasm` 0.9.7.

### All packages

#### Added

- An equation copied as plain text, or saved as text, is its LaTeX between `$`s,
  `$\frac{a}{b}$`, or `$$`s on a line of its own. It was a placeholder
  character.
- A Markdown file's equations, `$x^2$` and `$$x^2$$`, open as equations, and save
  back as LaTeX. A price's `$` stays text.
- An HTML file's equations, its `<math>`, open as equations, those of a page
  that KaTeX or MathJax drew too, and a document saved as HTML writes each as
  `<math>`, which browsers draw.
- An OpenDocument file's formulas open as equations: in their line of text, or
  as a box of the formula's frame on a slide, a sheet or a page. They drew
  nothing.
- An RTF file's equations open as equations. They were pictures, the ones Word
  saves beside each equation for programs that can't read it.
- Search looks inside equations: for what they read as on a line, `a/b`, or for
  LaTeX, `\frac{a}{b}`. A match in part of an equation selects all of it, with
  `partial: true`, and Replace passes over it.
- On a `@docmentis/udoc-wasm` session, the edit `insertMath` puts an equation at
  the selection, or in place of the equation selected, and `convertTypedMath`
  makes one of each `$…$` that the text an `insertText` just put in closed.
  `mathFromLatex` reads one from LaTeX, saying what is wrong and where if it
  doesn't read, `mathLatex` writes it back, and `renderMathPreview` draws one on
  its own.
- A selected equation's LaTeX is in the selection's properties, as
  `text.equation`, and a double-click on an equation selects it alone.

#### Fixed

- A tracked change lists the equation it put in or took out, as it reads on a
  line. It listed none.
- In a Word document, an equation's letters drawn bold or italic by their run's
  own bold or italic are so, as Word draws them, where the equation's style
  says upright. They drew upright.
- In a Word document, a numbered equation shows its number at the right of the
  column, a long equation breaks inside its brackets as well as between them, and
  a highlighted or shaded part of an equation is marked, as Word draws them.
- A table whose header rows repeat on each page, in a Word 97–2003 document or
  one kept in compatibility mode for Word 2010 or earlier, runs over its pages as
  that Word lays it out.
- A Word 97–2003 document's footers stand where Word puts them, where they were a
  line too high, a header that fills the top margin no longer pushes the text
  down a line, and the rule over the footnotes has no empty line under it.
- An OpenDocument chart that sets no fill of its own is white, as LibreOffice
  draws it, where a sheet's gridlines showed through, and a line chart whose
  points stand between the axis's ticks draws them there.

### udoc-editor

#### Added

- The Text tab's Equation puts an equation in a Word document or a presentation,
  written in LaTeX in a dialog that shows it as it's typed and says what is wrong
  with it. A double-click on an equation, or Edit Equation in its context menu,
  opens it there to change it.
- `$x^2$` typed, or pasted as plain text, into a Word document or a presentation
  becomes an equation once its second `$` is in, and `$$x^2$$` alone on its
  lines display math. An undo right after gives back what was typed, and a
  price's `$`s, as in `$5 to $10`, stay text.

### udoc-tools

#### Added

- An agent reads and writes equations. Every text of a Word document and a
  presentation gives one as its LaTeX between `\(` and `\)`, and the tools that
  write text make one of what stands between those. An equation that's written
  back unchanged is kept as it was. LaTeX that isn't an equation fails with
  `bad_equation`, which says what is wrong and where, and changes nothing.

### udoc-mcp

#### Fixed

- A commercial license covers the view too, in the client and in the browser. With
  `UDOC_DISABLE_TELEMETRY` set, the view showed only pictures of the pages. It is
  now the same editor as in free mode, and reports nothing. Without it, the view
  opened documents in free mode, with a permit and usage reported, and no longer
  does.

## [0.9.6] - 2026-12-17

Built on `@docmentis/udoc-wasm` 0.9.6.

### All packages

#### Added

- A Word document and a presentation show their equations, inline or on lines of
  their own: fractions, roots, scripts, sums and integrals, brackets, matrices and
  aligned rows, laid out as Word and PowerPoint do. They were left blank. An
  equation is selected, copied and deleted whole. Where Cambria Math is missing,
  they are set in STIX Two Math, which comes with the engine's other fonts.
- A document that names a font Google Fonts has added since October 2026, such as
  Redaction, shows in it.

#### Changed

- On a `@docmentis/udoc-wasm` session, `project.toggleRow` takes the viewer first,
  as `project.collapseSelectedRows` does.

#### Fixed

- A Word document or a presentation saved after an edit keeps its equations. A
  Word document lost all of them, and a presentation those on the slides edited.

### udoc-viewer and udoc-editor

#### Added

- A schedule shows its work over time, by resource or by task. The View tab's
  Resource Usage, or `setProjectView("resourceUsage")`, lists each resource with
  the tasks it is assigned to under it, beside its hours in every day, week,
  month, quarter or year, as the Timescale menu or Ctrl+wheel picks. Hours past
  what the resource can work on a day, by its units and calendar, are red. Task
  Usage, or `setProjectView("taskUsage")`, lists each task with the resources
  assigned to it under it, its hours adding up to its groups' and its project's.
  Resource Histogram, or `setProjectView("resourceHistogram")`, shows each
  resource's hours as bars, those past what it can do in red, with a line at what
  it can do. All three print and export to PDF as the other views do, by `view` or
  the print dialog's View, fitted to one page wide in the finest unit whose numbers
  fit, or as shown across pages.
- A schedule shows how its tasks depend on each other: the View tab's Network
  Diagram, or `setProjectView("networkDiagram")`, draws each task as a box with its
  number, duration, name and dates, and an arrow for each dependency. Critical
  tasks are red and lie along the top. Selecting a task marks its arrows, and the
  arrow keys move between boxes. On paper, the diagram is cut between its boxes.
- A schedule shows its tasks month by month: the View tab's Calendar, or
  `setProjectView("calendar")`, draws each task as a bar over the days it runs, and
  a milestone as a diamond. Critical tasks are red and days off shaded. A month
  prints on a sheet of its own, or on more where it holds too much.

#### Changed

- The View tab picks a schedule's view in one dropdown, named for the view on
  screen, where Tasks and Resources were a button each.
- The notice shown when free mode can't start reads "Free Mode Unavailable" or
  "Cannot Activate Free Mode" in English, where it said "Free Usage".

#### Fixed

- In a narrow window, a Word document's Review tab keeps every tool there is room
  for. One could go into the More tools menu though it fitted.

### udoc-node, udoc-cli, udoc-server and udoc-mcp

#### Added

- A PDF of a schedule can hold the hours of work over time of its tasks or its
  resources, `view: "taskUsage"` or `"resourceUsage"`, the resources' as bars,
  `"resourceHistogram"`, its network diagram, `"networkDiagram"`, or its calendar,
  `"calendar"`, with `--view task-usage` on the command line or `?view=taskUsage`
  on the server.

### udoc-node

#### Added

- `setProjectView()` shows a schedule's new views too, whose pages `pageCount()`
  and `exportPageToBytes()` then go by.

## [0.9.5] - 2026-12-16

Built on `@docmentis/udoc-wasm` 0.9.5.

### All packages

#### Added

- `stageImage` on a `@docmentis/udoc-wasm` session, for a host of its own,
  takes a Word document too: the next edit brings the image in, in one undo
  step.

#### Changed

- A project schedule prints and exports on paper: landscape pages with its
  task table beside its Gantt chart, under the column titles and the
  timescale, its rows running on down the pages and its whole timescale fitted
  to one page wide. The paper is US Letter, Tabloid, A4 or A3. Each page ends
  in the schedule's name, the date and its page number. A PDF of a schedule
  held two pages, the whole table and the whole Gantt chart, each as tall as
  the schedule.
- On a `@docmentis/udoc-wasm` session, a worksheet's paper, which its Page
  Layout view shows, is a plane of its own, so a workbook's `planeCount` is
  twice its sheets: their grids in tab order, then their paper in the same
  order. `spreadsheet.sheetPlane` gives the one a sheet shows on.
  `spreadsheet.cellRects` and `project.collapseSelectedRows` take the viewer
  first, and `project.columns`, `project.fitColumn`, `project.setColumnShown`
  and `project.setColumnWidth` the view, `"task"` or `"resource"`.

#### Removed

- `spreadsheet.setSheetLayoutMode` and `spreadsheet.sheetLayoutMode` on a
  `@docmentis/udoc-wasm` session: go to the plane of a sheet's grid or its
  paper with `goToPlane` instead. `spreadsheet.printPageCount` and
  `spreadsheet.renderPrintPageToRgba` are the session's own `printPageCount`
  and `renderPrintPageToRgba`, for every type of document.

#### Fixed

- A workbook's formula saved with no value, as openpyxl and other scripts
  write one, shows its result, and a chart of such cells draws them. The cell
  was blank, and the chart empty. A formula that can't be calculated, or that
  depends on itself, still shows blank.
- An SVG file with comments before its drawing, or declarations in its
  doctype, as Adobe Illustrator writes one, opens. It was refused as an image
  of no known format.
- An SVG put in a presentation is saved as PowerPoint saves its own. It was
  written as a PNG or a JPEG is, where PowerPoint doesn't look for an SVG.

### udoc-viewer and udoc-editor

#### Added

- A schedule prints as it's shown: with the columns, baseline and formats
  picked, and without the rows collapsed. The print dialog asks for the Paper
  Size, opening on US Letter or A4 by the browser's language, and for the
  Timescale, which fits it to one page wide or, with As Shown, keeps the Gantt
  chart's zoom and runs on across pages.
- A schedule can show the pages it prints on. The View tab's Page Layout, or
  `setProjectLayout("pageLayout")`, shows them in place of the table and the Gantt
  chart, with page navigation and fits, as the paper, columns, formats and
  baseline picked have them. There the tab's Paper Size picks the paper, and its
  Timescale fits the Gantt chart to one page wide, as it opens, or shows it in
  hours to years across as many pages as it takes, for a print and a PDF too.
  Pages that run on across sit side by side, as a worksheet's do.
  Normal goes back. `pageCount`, `goToPage()`, `renderPage()` and
  `exportPageToBytes()` go by the pages while they show. `projectLayout` is
  the layout on screen, and `"projectLayout:changed"` fires when it changes.
- A schedule shows its resources. The View tab's Resources, or
  `setProjectView("resource")`, shows them in a table in place of the tasks and
  their Gantt chart: each one's type, units, rates, calendar, work and cost, and
  with the Columns menu its group, role, code, notes and custom fields. Page
  Layout takes the view shown, and so do search and the Details panel. Tasks, or
  `"task"`, goes back. Each view keeps its own columns and collapsed rows.
  `projectView` is the view on screen, and `"projectView:changed"` fires when it
  changes. The print dialog's View picks which of the two prints, opening on the
  one shown.
- A deck can print its notes pages, each slide with its notes under it: the
  print dialog's Print Layout picks them or the slides.
- `print()` and a PDF of `exportToBytes()` take the `view` to print, whichever is
  on screen: a deck's slides, `"normal"`, or its notes pages, `"notesPage"`, and a
  schedule's tasks, `"task"`, or its resources, `"resource"`. Without one, a deck
  prints its slides and a schedule its tasks.
- `print()` and a PDF of `exportToBytes()` take the sheets of a workbook to
  print, `sheets`, by index: one, several, or every sheet when it's left out. The
  print dialog's Sheets picks the current sheet, as it opens, or all of them.
- `setPrintSetup()` sets how a schedule goes on paper: its `paper` and
  `timescale`. `print()` and a PDF of `exportToBytes()` both follow it. A pick in
  the print dialog sets it too, and stays if the print is cancelled, so a PDF
  exported next is laid out the same. Both calls also take `paper` and
  `timescale`, for that print or PDF alone.
- `onDownload` receives the file that Download makes of the document, in place
  of its being handed to the browser: for a page the browser lets download
  nothing, as in a sandboxed iframe, or to name the file or send it somewhere
  else.

#### Changed

- `renderPage()` and `exportPageToBytes()` draw a page of the view on screen,
  the pages `pageCount` and `currentPage` count. They drew the first view's: a
  deck's slides in Notes Page and Slide Master views, a Word document's pages in
  Pageless view, and a workbook's first sheet whichever was shown. To draw a page
  of another view, show that view first. A Word document's Pageless view is one
  page, which can be too tall for an image.
- `print()` given options, or with no UI, prints every sheet of a workbook unless
  its `sheets` names some. It printed the sheet on screen.
- `renderPage()` draws a worksheet's grid, the part of it in use, as
  `exportPageToBytes()` does. It rejected.
- A copy, a checkpoint or a fill that udoc-server's host denies rejects with
  a `UDocError` whose code is `io`, as opening a document it denies does, its
  message giving the HTTP status. A host's own gate that answered
  `forbidden` or `unauthenticated` had that as the code, which is none of
  `UDocErrorCode`'s.

#### Fixed

- A Word document in Pageless view prints every page, and so does a Markdown,
  HTML, text or email file, which opens in it. It printed one.
- `print()` waits for the fonts the document names, as a PDF does, so the two
  break pages alike and nothing prints in a stand-in font. A workbook's PDF waits
  for those of every sheet, where it waited for the sheet on screen's.
- A worksheet fitted to the pane in Page Layout goes back to its own zoom in
  Normal. It kept the fit's zoom until the first scroll, then jumped.
- Going to a search match from a worksheet's Page Layout shows it on its cell, in
  Normal. It was marked off its cell, on the first page.
- In a worksheet's Page Layout, the arrow keys and `selectCells()` bring the cell
  selected into view on any page. They did on the first page alone.
- A sheet or a view gone to from another is drawn exactly in place. It could be
  a pixel off.
- `pageCount` is right once `goToSheet()` or `setSheetView()` resolves. It could
  still read `0`, and stayed so on an empty sheet.
- `search()` called right after `setPageSubset()` or an edit resolves with its
  matches. It could resolve with none.
- `setSheetView()`, `setPresentationView()` and `setWordprocessingView()` reject a
  view there isn't. `setSheetView()` took it as `"normal"`, and the others kept
  it, so `presentationView` and `wordprocessingView` then read a view that
  doesn't exist.
- Download has what's still being typed into a cell, and for a document opened
  with `openRemote`, the last edits made in it. It could miss them, as they
  reach the server by another connection. So could `requestRemoteCopy`.
- In an iframe, the viewer and the editor no longer take the keyboard from the
  page around them. With text or a cell selected, or in edit mode, a click
  into a field of that page went nowhere, as the document took the keyboard
  back at once. The same went for an iframe beside the viewer, such as a
  support chat's. An editor opened in an iframe now has the keyboard once
  it's clicked, or the page focuses the iframe.

### udoc-editor

#### Fixed

- `insertImage()` takes an SVG, an EMF or a WMF for a presentation with its
  content type left empty, as the Image button does with a file whose type the
  browser doesn't know. It rejected, where a PNG or a JPEG went in.

### udoc-node, udoc-cli and udoc-server

#### Added

- A PDF of a workbook can hold some of its sheets: name them with the `sheets`
  option of `exportToBytes()`, from 0, with `--sheets 1,3` on the command line,
  from 1, or with `?sheets=0,2` on the server's `pages.pdf`. It holds every sheet
  otherwise, as before.
- A PDF of a deck can hold its notes pages, each slide with its notes under it, in
  place of its slides: `view: "notesPage"`, `--view notes-page` or
  `?view=notesPage`.
- A PDF of a schedule takes its paper: `paper`, `--paper` or `?paper=`. It can
  hold the schedule's resources in place of its tasks: `view: "resource"`,
  `--view resource` or `?view=resource`.

#### Changed

- An image of a page is one of the view the document opens in, which the page
  count counts. A workbook's is of the sheet it was saved on, where it was of the
  first. A Markdown, HTML, text or email file's is one page as tall as its text,
  where it was the first of its pages on paper.

#### Fixed

- A workbook's PDF waits for the fonts of every sheet, where it waited for one
  sheet's, so none is drawn in a stand-in.

### udoc-node

#### Added

- `callTool`'s context takes `readFile`, as udoc-tools' does.
- A session shows another sheet or view, whose pages `pageCount()` and
  `exportPageToBytes()` then go by: `goToSheet()`, `setSheetView()`,
  `setPresentationView()`, `setWordprocessingView()`, `setProjectView()` and
  `setProjectLayout()`.
- `UDocSession` has `opaquePartsSince` and `mergeOpaqueParts`, as the viewer
  and the editor do: the content of the pictures an edit put in, which its
  patch names but doesn't carry, for a copy that keeps up by patches.
- `UDocSession` has `refreshPresence`, which keeps the session present to its
  peers, and forgets each one that went quiet more than 30 seconds ago.

### udoc-server

#### Added

- `createUDocServer` takes `authorize`, which is asked whether a request may do
  what it asks before the server does any of it, for HTTP and a collaboration's
  WebSocket alike. It is given an `Access`, to `create`, `read`, `edit` or
  `delete`, with the ids of the document, branch or version the server acts on,
  and answers an `Authorization`: `{ effect: "allow" }`, or
  `{ effect: "deny", code }`, answered `401`, `403` or `404`. A collaboration
  it denies is closed with `4004`, `4005` or `4000`, after which an editor
  doesn't rejoin. Without it, every request is allowed, as before.
- The `udoc-server` command's `--origin`, and `origin` in its config file: the
  origin browsers reach it at.

#### Changed

- The `udoc-server` command refuses an upload, an edit or a join from a web
  page of another origin, by the `Origin` a browser sends: any page open on
  the same machine could make one. Its own origin is the one the request's
  `Host` names. Behind a proxy that changes `Host`, as nginx does by default,
  have the proxy pass it on or give `--origin`, or the service's own pages are
  refused too. A server embedded with `createUDocServer` isn't changed.

#### Fixed

- A client whose connection was reset as it joined a collaboration, before it
  was let in, ended the server's process.
- A copy of a Word, Excel or PowerPoint document that was uploaded with its
  password, as an editor's Download asks for, failed. It's now a new file,
  which opens with no password, as a PDF's was already.

### udoc-tools

#### Added

- `insert_picture` puts a picture on a slide or in a Word document's text: a
  PNG, a JPEG, a GIF, an SVG, a TIFF, a BMP, a WebP, an EMF or a WMF. It goes
  in at its own size, scaled down to fit the slide, the page's margins, the
  cell or the text box it's in, or as big as it's told. In Word it stands in
  the line, or with `ownParagraph` in a paragraph of its own, in the body, a
  header, a footer, a cell or a text box, and as a suggestion with `track`.
- `insert_objects` takes a picture, of kind `image`, for a PDF's page: any of
  those but an SVG, an EMF or a WMF, reading upright on a page that's turned.
- A picture is given as `{ path }`, a file the host reads, or as `{ data }`,
  its bytes in base64, whose `mimeType` can be left out.
  `set_slide_background`'s is too.
- `ToolContext` takes `readFile`, with which a host reads the files an agent
  names by path. Without it, a tool given a path says to give the bytes.
- `get_editor_state` gives the text selected in a PDF, in an editor the agent
  shares with the person. It gave only the pages the text is on. A
  collaborator's is given too, from the first five pages it's on.
- The `version` an answer carries no longer changes when someone only clicks in
  a text or selects some of it, which had looked like an edit.

#### Changed

- A Word document's tools render and count its pages in the view it shows in: in
  Pageless view, which a Markdown file opens in, one page as tall as its text.
  `render_slides` and `render_rect` draw a deck's notes pages in Notes Page view.
  They drew the pages of Print Layout and the slides in every view.

### udoc-mcp

#### Added

- In a client that shows MCP Apps, such as Claude Desktop, the person sees the
  document beside the conversation, in the docMentis Editor. It goes to each
  edit as the agent makes it, until they scroll or click in it, and then offers
  to. What they select there, the agent knows as "this".
- The person can edit the document there while the agent does, with each one's
  undo their own, save it to its file, and download a copy with the edits of
  both. Nothing is written to the file unless one of them saves. The agent is
  told they've edited it with what it reads next. This takes a client that lets
  the view reach the server on the person's computer: elsewhere they watch.
  ChatGPT's desktop app asks them first, and the pages show as pictures until
  they allow it. Where the client doesn't let the engine run, or a license has
  usage reporting turned off, the pages show as pictures.
- A client may run several copies of the server from one entry, as ChatGPT's
  desktop app does, one for the agent and another for the view. The view gets
  the document from the copy that has it.
- A plugin for ChatGPT's desktop app sets the server up: add this repository
  there as a plugin marketplace. In a Codex task it also has docMentis offered
  to open a Word, PowerPoint, Excel, OpenDocument or PDF file from its card.
- `show_document` shows the document again there, at a page, or a sheet and its
  cells. In a client that shows no MCP Apps, such as Claude Code, it gives a
  link instead, which opens the same view in the person's browser, to edit and
  save in too. The link works on the computer the server runs on, until the
  document is closed.
- A document the person has been shown keeps its edits past the end of the
  server, saved or not, in a folder of the user's that only they can read. In a
  chat they come back to, the view and the agent go on with it as it was left. It
  goes once it's closed or its file has everything, and after a year otherwise. A
  file that takes a password isn't kept.
- `list_documents` gives `others` too: documents the person was shown before,
  which may have edits that were never saved.
- An agent can put a picture in a deck, a Word document or a PDF by its
  file's path.
- `export_document` takes what a PDF holds: some of a workbook's sheets, `sheets`,
  from 1; a deck's notes pages or a schedule's resources, by `view`; and a
  schedule's `paper`.

#### Changed

- The server gives its name as `docMentis`, as its setup instructions now do,
  and tells the agent it's also called udoc, so a person can ask for it by
  either. A server set up under another name keeps it.
- A call refused for its input gives the input the tool takes, so the agent's
  next call can be right without a `describe_tools` in between.
- The agent is told that its client may show the tools under longer names,
  such as `mcp__docMentis__read_document`, and that a document's handle is for
  the tools alone, not a name or a number to give the person.
- `export_document` writes a page of a workbook from the sheet it was saved on. It
  was from the first.

### udoc-demo

#### Added

- Two project schedules, as samples under Project: Office Tower
  Construction, a made-up project, as a Primavera P6 XER and as Microsoft
  Project XML. Its 70 tasks are shown part way through, the foundations
  behind their baseline, with resources, costs, float and custom fields.

## [0.9.4] - 2026-12-15

Built on `@docmentis/udoc-wasm` 0.9.4.

### All packages

#### Added

- The Word commands `createHeader` and `createFooter` give a section a
  header or a footer of its own, in its `default`, `first` or `even` slot, as
  Word's Edit Header makes one, and `execute` resolves with the id of the one
  made. A slot the section fills already is left as it is.

#### Removed

- `insertImage`, `insertTable`, `setSlideBackgroundImage` and
  `setShapeFillImage` on a `@docmentis/udoc-wasm` session, for a host of its
  own. `stageImage` takes an image file in their place and gives an id and
  the image's size in points: the next edit brings the image in, in one undo
  step, and shows it by that id, as a picture, a slide's background or a
  shape's fill. A Word document's table is the selection edit `createTable`,
  and a slide's is inserted with `insertShapes`. The editor's own
  `insertImage` is unchanged.

### udoc-viewer and udoc-editor

#### Fixed

- A slide show started before the deck's fonts have loaded waits for them,
  up to a second, so its first slide plays in them. Text an animation brings
  in a word at a time showed words cut off or missing where a font landed
  just after the show started. A font that lands later, as the show plays,
  has the slide drawn again in it, where text already shown kept its
  stand-in.
- A shape wider or taller than the slide that a motion path pans across it,
  as a panorama is, is drawn whole in a slide show. It showed a gap where its
  far end should have been.

### udoc-editor

#### Changed

- The Fill dialog's gradient stops sit on a larger bar and are dragged along
  it, or moved with the arrow keys and removed with Delete. Clicking the bar
  adds a stop there. A stop added there or by Add Stop takes the color the
  gradient has at that point, where it repeated the color of the stop before
  it. A linear gradient's direction is picked from eight tiles, beside the
  box for any other angle.

### udoc-mcp

#### Added

- A new package, an MCP server: an AI agent in Claude Code, Claude Desktop,
  Cursor, VS Code or any other MCP client opens, reads, renders, edits, creates
  and saves documents on your computer, with the tools of udoc-tools. A client
  starts it with `npx -y @docmentis/udoc-mcp`. It doesn't replace a file, save
  over one that changed since it was opened, or drop unsaved edits unless the
  agent says to.

### udoc-tools

#### Added

- `agentBriefing` takes `files`, for a host whose own tools open, save and
  export documents: the briefing then doesn't tell the agent it can't.
- `toolContent` takes `sources: false`, for a host whose model can't cite a
  source, as over MCP: each text stays in the JSON.
- `create_header` and `create_footer` give a Word document's section a
  header or a footer of its own, in its default, first-page or even-page
  slot, as Word's Edit Header makes one: an empty paragraph in Word's header
  or footer style. Where the section showed the one of a section before it,
  it shows its own after, as turning off Link to Previous does.
- `insert_field` puts a field in a text that the pages work out: in a Word
  document the number of the page it's on (`PAGE`) or how many pages there
  are (`NUMPAGES`), so `Page 2 of 9` in a footer is the words around two
  fields; on a slide, the slide's number. Each page shows its own, and with
  `track` it's a revision.

#### Fixed

- An agent opened on a presentation is told it can give slides a background
  of their own, with `set_slide_background`, where it was told it couldn't.

### udoc-demo

#### Added

- A second PowerPoint sample, Destination Mars: NASA's Perseverance
  mission, made to be presented. It plays morphs (a globe into an orbit
  diagram, a picture's crop zooming in, a title's words, a 3-D model's
  view), animations (motion paths, a turntable of the rover's 3-D model, text
  built by word and by letter, markers that reveal their notes when clicked)
  and PowerPoint's showier transitions, such as Vortex, Airplane, Honeycomb
  and Origami. In View mode its slide show starts as it is picked, over
  the viewer's own box.

## [0.9.3] - 2026-12-14

Built on `@docmentis/udoc-wasm` 0.9.3.

### All packages

#### Added

- In a project schedule, the View tab's Details opens a panel of the
  selected row's text in every column, hidden ones too. The Columns menu
  adds twelve columns: Successors, Free Float, Critical, Actual Start and
  Finish, Baseline Start, Finish and Duration, Constraint, Deadline,
  Calendar and Notes, and Resource Names gives each resource's units, as MS
  Project does (`Bob[50%]`). Each of the file's custom fields is a column
  too, titled by its name: MS Project's custom fields and P6's user-defined
  fields and codes. The Columns menu groups the columns in submenus, the
  custom fields in one of their own. Work, Actual Work, Remaining Work,
  Cost, Actual Cost and Remaining Cost show a task's, a group's and a
  project's totals, the costs in the file's currency. Each task's name
  stands beside its bar, and a line marks today. Selecting a row in the
  table, or moving to it with the arrow keys, scrolls the Gantt across to
  its bar where none of it shows. Numbers, dates, durations and costs sit at
  the right of their cells. A Yes, as in Critical or a custom flag, shows as
  a check mark, and a No as nothing. The View tab's Format writes the
  table's dates in another pattern, such as `2025-01-28`, `Jan 28, 2025` or
  with the time, shows every duration in one unit, from minutes to months,
  work keeping hours, and writes costs whole or compact (`$1.2K`, `$3.4M`).
  % Complete draws a progress bar beside its percent, and Status sits on a
  grey, blue or green pill, in the table and the Details panel alike, which
  leaves a No out.
- An OpenDocument file protected by a password opens once its password is
  given, encrypted as LibreOffice encrypts one today or as its older
  versions and OpenOffice.org did, and saves as `.docx`, `.xlsx` or `.pptx`
  protected by the same password.
- An OpenDocument text document's comments open, and its tracked
  insertions and deletions show as tracked, where they showed accepted. A
  presentation's comments open, and its transitions and animations play as
  PowerPoint plays them, without their sounds. A cropped picture shows
  cropped, and LibreOffice's fontwork bends its text as PowerPoint's
  WordArt does, in any OpenDocument file.
- The slide command `setSlideBackground` gives slides a fill of their own,
  or takes it off so their layout's shows again. `setSlideBackgroundImage`
  fills slides' backgrounds with a picture, and `setShapeFillImage` the
  selected shapes, the picture brought in with the fill in one undo step.
  `presentation.model.slide(id).background()` reads the fill a slide shows,
  its layout's or its master's where it has none of its own, and
  `presentation.model.image(id).bytes()` and `.contentType()` a picture's
  file.
- A schedule's `project.setDateFormat`, `project.setDurationUnit` and
  `project.setCostFormat` set how its table writes dates, durations and
  costs, as the View tab's Format does. Its selection's properties give
  `cells`, the focus row's cell in every column, hidden ones too, each with
  the progress bar, check or pill the table draws in it.

#### Changed

- A schedule's Gantt has taller rows, task bars with rounded corners, and
  baselines with round ends, tinted from their bar's color. A summary is a
  thin grey pill, and links turn round corners. The selection's frame is
  rounded as its bar is, and takes in the bar's baseline, where it ran over
  it.

#### Fixed

- A document with a paragraph whose lines are exactly no height in a table
  cell, as an OpenDocument text document can hold, opens. Laying it out
  asked for more and more pages until memory ran out.
- A workbook cell's gradient fill draws, linear at its angle or out in
  rectangles from its center or a corner, stretched over each cell, or over
  a merged range whole. It drew nothing.
- More of an OpenDocument file draws as LibreOffice draws it. Shape text in
  the automatic color is white or black against what's behind it, a picture
  fill included, and text takes the color its own style sets, automatic or
  not, over one it inherits. An axial gradient's colors are the right way
  round. A spreadsheet keeps more of its cells' number formats, a General
  cell's color and text, a format's fill character (`*`) and blank digits
  (`?`), justified and distributed alignment, an indent's width, and the
  gridlines its settings show. A text document numbers its footnotes and
  endnotes as it sets them, draws a page's footnote separator, starts a
  page at a section that names a page style, and grows a header or a footer
  into its spacing where it lets it. A list's number takes the style of text
  covering its whole paragraph.
- Text or a paragraph in a Word document (`.docx`) given no shading over one
  it would otherwise take on, as a list's number over its paragraph's, saves
  with none. The saved file showed the shading underneath.

### udoc-viewer and udoc-editor

#### Added

- A DASH stream (`.mpd`) plays in the media document, on dash.js in
  Video.js's player, as an HLS stream plays on hls.js. One opened as media
  before, but a `<video>` can't play it, so it showed an error. One that
  fails, its manifest not found, say, shows the player's error dialog.
  dash.js is bundled into `@docmentis/udoc-ui` with the rest of Video.js, in
  a chunk only a DASH stream loads, and `dist/THIRD-PARTY-NOTICES.md` lists
  it and the packages it bundles.

#### Changed

- The media document plays on Video.js 10.9, up from 10.2. Its video
  controls are reworked for a small player and show only a play button until
  playback starts, and a right-click in the player opens Video.js's own
  menu. A failed HLS stream's error dialog says what went wrong in the
  player's language, where it showed hls.js's message in English, and a
  stream's playlist is retried for longer before it fails.

### udoc-editor

#### Added

- Background, on a deck's Slide tab, opens Format Background over the
  current slide, or the slides or sections picked in the thumbnails. It
  fills them with a color, a linear gradient or a radial one spreading from
  the center or a corner, one of PowerPoint's 48 patterns, or a picture
  stretched over the slide, shown in its preview until Apply gives it to
  them, or Apply to All to every slide, in one undo step. Reset Background
  gives the slides their layout's background again.
- More Fill Options…, at the foot of a shape's Fill menu, opens the same
  dialog as Format Shape over the shapes selected: a color, a gradient, a
  pattern or, on a deck, a picture stretched over each shape, applied when
  Apply is pressed.
- More Fill Options…, at the foot of a workbook's Fill Color menu, opens
  the dialog as Format Cells over the cells selected: a color; a gradient,
  linear at an angle or rectangular out from the cell's center or a corner,
  stretched over each cell; or one of Excel's 17 patterns in a foreground
  color over a background color.

### udoc-tools

#### Added

- `set_slide_background` gives slides a background of their own: a color, a
  gradient, a pattern, or a picture, its bytes in base64. `layout` gives them
  their layout's again. `read_slides` gives the background each slide shows.

#### Changed

- Every tool that sets a fill takes one shape for it, and every read gives a
  fill back in that shape: a color, `none`, `{ gradient }` (linear at an
  angle, or radial or rectangular from the center or a corner), `{ pattern }`
  (one of DrawingML's preset patterns, by name) or `{ picture }`, as what it
  fills can hold each. `set_shape_fill` and a slide's table's cells now take
  gradients and patterns, and a sheet's cells gradients and the theme's
  colors. `read_shape_properties` and `read_sheet_cell_properties` read a
  gradient and a pattern whole, where they read only its kind before.
- A sheet cell's pattern is now `{ pattern: { pattern, color, background } }`
  and named by its DrawingML preset, `pct20` for Excel's `gray125`, in what
  `patch_sheet_cell_properties` takes and `read_sheet_cell_properties` gives.

## [0.9.2] - 2026-12-13

Built on `@docmentis/udoc-wasm` 0.9.2.

### All packages

#### Added

- An OpenDocument text document (`.odt`, a template `.ott`, a flat file
  `.fodt`) opens, as a Word document, laid out as Word lays it out, and
  saves as `.docx` (a template as `.dotx`). Its comments don't open yet,
  and its tracked changes show accepted.
- An OpenDocument spreadsheet (`.ods`, a template `.ots`, a flat file
  `.fods`) opens, as an Excel workbook, laid out as Excel lays it out, and
  saves as `.xlsx` (a template as `.xltx`), with its formulas, comments,
  validations, conditional formats, pictures, shapes and charts. A pie
  chart turns clockwise, as Excel draws it, where LibreOffice turns its own
  counterclockwise.
- An OpenDocument presentation (`.odp`, a template `.otp`, a flat file
  `.fodp`) opens, as a PowerPoint presentation, and saves as `.pptx` (a
  template as `.potx`), with its masters, backgrounds, footers, notes,
  tables, pictures, shapes and charts. An OpenDocument drawing (`.odg`,
  `.otg`, `.fodg`) opens as a presentation too, a slide to a page. Their
  transitions and animations don't play yet.
- A shape's shadow and pattern fill in a Word, PowerPoint or Excel 97–2003
  file are drawn where the file keeps them in its own records alone, as one
  saved by Office 97–2003 or another program does. A file Office 2007 or
  later saved drew them already.
- WordArt in a Word, PowerPoint or Excel 97–2003 file is drawn, its text
  bent to the shape its type names (an arch, a wave, a can and the rest),
  and filled, outlined and shadowed as the shape is. It drew as a filled
  box. A Word document's (`.docx`) VML WordArt takes its type's shape too,
  where it drew straight whatever the type.
- A freeform shape in a Word, PowerPoint or Excel 97–2003 file draws its
  arcs and curves, its points where its formulas place them, and its text
  in the rectangle the shape sets. It drew as a rectangle, or as its type's
  built-in shape.
- A shape in 3-D in a Word, PowerPoint or Excel 97–2003 file is drawn in
  3-D, extruded and seen from where it was set to be seen, as PowerPoint
  converts it. It drew flat. Its faces aren't yet lit as PowerPoint lights
  them.
- A slide animated by PowerPoint 97 alone (a presentation PowerPoint 97
  saved, or one that keeps no later animations) plays its animations, as
  PowerPoint 2002 and later convert them: each shape, or each paragraph or
  word of its text, appears on a click or after the one before, with the
  entrance effect it was given, then dims or hides. It didn't animate.
- An Excel 5.0/95 workbook's drawings show: its rectangles, ovals, lines,
  arcs, polygons, text boxes, pictures, charts and groups, as Excel
  converts them when it saves the workbook as a `.xlsx`. They were left
  out.
- An Excel 5.0/95 workbook's notes load as comments, their text as Excel
  reads it, with no author. They were left out.
- An Excel 5.0/95 workbook's formulas that read another workbook, or call
  an add-in's function (Excel 95's Analysis ToolPak, `EOMONTH`,
  `NETWORKDAYS` and the rest), load as formulas, and the other workbooks as
  links, with their sheets, their names and the values last read from them,
  as Excel reads them. Each such formula kept its value alone, and the
  links were left out.
- Project schedules open, view only: Microsoft Project's `.mpp` (Project 98
  and later) and XML, and Primavera P6's XER and XML. A schedule shows its
  tasks in a table beside a Gantt chart, its zoom control in the top toolbar.
  The Gantt scrolls sideways on its own, and Ctrl+wheel over it zooms its
  timescale. A splitter between the two sets the table's width. A click in
  either selects a row, a drag or Shift+click a run of rows, and the arrow
  keys move it, in edit mode too. Co-editing, each collaborator's rows show
  in their color in both panes. The triangle before
  a group's name collapses or expands the rows under it, as do the Left and
  Right arrow keys on the selected rows. The Gantt draws a split task in
  pieces, critical tasks and the links between them in red, manually
  scheduled tasks in teal, and each task's baseline, deadline and constraint
  dates. Schedules are read in a wasm of their own, which loads only when one
  opens. An `.mpp` protected by a password opens once its
  password is given, apart from one that Project 2007 or later protected with
  a password to open, which doesn't open yet. The Search panel finds text in
  a schedule's table, apart from rows a collapsed group hides. An `.mpp`
  opens with its summary tasks collapsed as Project saved them. The View
  tab's Baseline picks which baseline the Gantt draws: none, a P6 project's
  planned dates, or any of the file's baselines. The View tab's Columns shows
  or hides the table's columns, and adds Predecessors, Resource Names,
  % Complete, Total Float and Status to ID, Name, Duration, Start and Finish.
  Dragging a column title's right edge resizes the table's column, and a
  double-click on it fits the column to its text. The View tab's Timescale
  shows the Gantt's timescale in hours, days, weeks, months, quarters or
  years, its weeks named by their ISO number. A schedule saves as a udoc
  package, so udoc-server keeps an uploaded one and a viewer opens it from
  there part by part. Download gives back the schedule's own file, an XML
  one named `.xml`, as udoc-server's copy of it in its own format does. It
  can't be edited, or saved back to its own format, yet.
- The Word commands `editHeaderText` and `editFooterText` edit a header's or
  a footer's text, as `editSectionText` edits a section's body: a taller
  header pushes the body down, a tracked edit there is a revision, listed
  after the body's and settled by `acceptAllRevisions` and
  `rejectAllRevisions`, and co-editors' edits to one merge. The editor's
  selection doesn't reach into a header or a footer yet.

#### Changed

- A command that builds what it puts in is a `create…` command, and one
  handed what it puts in an `insert…` command. The slide commands
  `addSlideBindingOption` and `addSlideBindingOtherwise` are
  `createSlideBindingOption` and `createSlideBindingOtherwise`, the table
  commands `insertRowBindingOption` and `insertRowBindingOtherwise` are
  `createRowBindingOption` and `createRowBindingOtherwise`, the shape command
  `addShapeText` is `createShapeText`, and the PDF command `addStandardFont`
  is `insertStandardFont`.
- More commands are renamed to follow the same naming as the rest:
    - The slide commands `removeSlideBindingOption` and
      `removeSlideBindingOtherwise` are `deleteSlideBindingOption` and
      `deleteSlideBindingOtherwise`.
    - `setSlidesLayout` is `setSlideLayout`.
    - The sheet commands `setSheetsState` and `setSheetsTabColor` are
      `setSheetState` and `setSheetTabColor`.
    - The worksheet command `setMerges` is `setCellMerges`, and its
      `GridMergeWrite` is `GridCellMergeWrite`.
    - The table command `replaceRow` is `updateRow`.
    - The text commands `bind`, `unbind` and `unwrap` are `bindText`,
      `unbindText` and `unwrapMarkup`.
    - A drawing in text's `setPlacement`, `setExtents`, `setWrapDistance` and
      `setLocks` are `setDrawingPlacement`, `setDrawingExtents`,
      `setDrawingWrapDistance` and `setDrawingLocks`.
    - The PDF object commands `setNonstrokingStyle` and `setStrokingStyle` are
      `setObjectNonstrokingStyle` and `setObjectStrokingStyle`.
    - A deck's and a Word document's `automation` command is `editAutomation`.
      The top-level `automation` command is unchanged.
- A choice's options and its otherwise are now created and deleted the same
  way in text, in a table's rows and on slides, by commands and selection
  edits of the same names:
    - The text command `insertBindingOption` is `createTextBindingOption`,
      taking `option: { id, binding }`, for an option, and
      `createTextBindingOtherwise`, taking `otherwise: { id }`, for an
      otherwise. `deleteBindingOption` is `deleteTextBindingOption` and
      `deleteTextBindingOtherwise`, and `reorderBindingOption` is
      `reorderTextBindingOption`.
    - The table command `deleteRowBindingOtherwise` takes an otherwise out,
      which `deleteRowBindingOption` no longer does.
    - Deleting an option by an otherwise's id, or an otherwise by an option's,
      is an error.
    - The text selection edits `bind`, `rebind` and `unbind` are `bindText`,
      `rebindText` and `unbindText`; `insertBindingOption`,
      `insertBindingOtherwise`, `deleteBindingOption`, `deleteBindingOtherwise`
      and `rebindOption` are `createTextBindingOption`,
      `createTextBindingOtherwise`, `deleteTextBindingOption`,
      `deleteTextBindingOtherwise` and `rebindTextBindingOption`.
    - The table selection edits `insertRowBindingOption` and
      `insertRowBindingOtherwise` are `createRowBindingOption` and
      `createRowBindingOtherwise`.
    - The slide selection edits `addSlideBindingOption`,
      `addSlideBindingOtherwise`, `removeSlideBindingOption` and
      `removeSlideBindingOtherwise` are `createSlideBindingOption`,
      `createSlideBindingOtherwise`, `deleteSlideBindingOption` and
      `deleteSlideBindingOtherwise`.
- A slide says whether it is hidden, where it said whether it is shown:
    - The slide command `setSlidesShow { ids, show }` is
      `setSlideHidden { ids, hidden }`, and the selection edit
      `setSlidesShow { show }` is `setSlideHidden { hidden }`.
    - `presentation.model.slide(id).show()` is
      `presentation.model.slide(id).hidden()`.
    - A package or edit log saved by an earlier version opens with its hidden
      slides shown.
- More selection edits and a worksheet command are renamed to follow the
  same naming as the rest, and the edit gates with them:
    - The slide selection edit `setSlidesLayout` is `setSlideLayout`.
    - The PDF object selection edits `setNonstrokingStyle` and
      `setStrokingStyle` are `setObjectNonstrokingStyle` and
      `setObjectStrokingStyle`.
    - The selection edits `rotateEachShape`, `scaleEachShape`,
      `rotateEachObject` and `scaleEachObject` are `rotateShapes`,
      `scaleShapes`, `rotateObjects` and `scaleObjects`.
    - The worksheet command `setCells` is `setCellContent`.
- An RTF file opens in the second wasm,
  `wasm/udoc_format_office_binary_bg.wasm`, as a Word, PowerPoint or Excel
  97–2003 file does, fetched the first time one of them opens. It opened in
  the first wasm.

#### Fixed

- A list in a Word document (`.docx`) numbered through a list style (one
  made with Word's Define New List Style) draws its numbers and indents. It
  drew as plain paragraphs. A save that writes the document from scratch
  keeps the list style, so Word shows the numbers too. It dropped the style,
  and Word showed no numbers either.
- An emphasis or a motion path in a PowerPoint 97–2003 presentation plays
  as PowerPoint plays it. A motion from one point to another moved a hundred
  times too far, and a turned path turned by the wrong angle. An effect
  repeated for a length of time stopped a thousand times too soon, and one
  run a word or a letter at a time, a set time apart, ran them all at once.
  A color change lost its color space and direction, and its color where
  that was an HSL one, and Transparency lost its amount.
- A shape's outline in a PowerPoint or Excel 97–2003 file that names no
  corner style draws sharp (mitered) corners, as PowerPoint and Excel draw
  it. It drew round corners. A Word 97–2003 document's keep theirs round, as
  Word draws them.
- Text in an Excel 5.0/95 workbook reads in the workbook's code page: the
  Mac's, which Excel for Mac wrote, and Central European, Cyrillic, Greek,
  Turkish, Hebrew, Arabic, Baltic, Thai, Vietnamese, Japanese, Chinese and
  Korean. It read as Western European (Windows-1252), so a letter outside
  that came out as another, and Japanese, Chinese or Korean as nonsense.
- The title, author and other properties of a Word, PowerPoint or Excel
  97–2003 file read in the code page they were saved in, Japanese, Chinese
  or Korean among them. They read as Western European unless saved as
  Unicode.
- A link in an Excel 97–2003 workbook to a file on the workbook's own drive,
  from its root, keeps its path as Excel writes it, `/Folder/Book.xlsx`. It
  loaded as `file:///\Folder\Book.xlsx`, and saved so in a `.xlsx`.
- A formula in an Excel 97–2003 workbook writes a sheet's name bare where
  Excel does: one of letters in any script (`Café!A1`), but not `TRUE` or a
  name that reads as a cell. It quoted any name with a letter outside ASCII,
  and didn't quote `TRUE`.
- A slide in a PowerPoint 97–2003 file whose animations PowerPoint 97 or
  2000 changed after a later PowerPoint saved it plays them as changed, as
  PowerPoint does. It played them as the later PowerPoint saved them.
- A paragraph's tracked formatting change in a Word 97–2003 document that
  Word 2002 or later saved loads as a change, with what the paragraph was
  before. It loaded as the paragraph's formatting alone.
- A tracked formatting change in a Word 97–2003 document that keeps nothing
  of what the formatting was is no change, as Word reads it. It loaded as a
  change from no formatting, which rejecting it would have cleared.
- Japanese, Chinese and Korean text in an RTF document reads in its code
  page, as Word reads it, where the file keeps it in that alone and not also
  as Unicode, as Word writes it. Each character read as an unknown one (�).
- Download in a document opened from a local collaboration service gives
  back the file the service was started on while no one has edited it, as
  Download does in a document opened from its file. It saved a copy, a
  Word, Excel or PowerPoint 97–2003 file in its 2007 format.
- Column width in a Word table's Table Properties, and the `setColumnWidth`
  command, changes the column. It changed nothing on a table whose cells
  state their own widths, which is nearly every one Word saves: the width
  each cell states is set too now, as Word sizes a column by those first.
- Merging a block of a table's cells that cuts into a merged cell takes that
  cell in whole, as unmerging does. It left a cell hidden under a merge that
  no longer reached it.
- A picture cropped to an outline with adjust values, a rounded rectangle
  say, takes them from `setShapeAdjustValues` and `adjustShapeHandle`, as a
  shape does. Both refused a picture.
- `setCellContent` refuses to write part of an array formula and not the
  whole of it, and `setCellMerges` a merge that takes in part of one or the
  top-left cell of a larger one, writing nothing, as Excel refuses them. Only
  the editor's typing, Paste and Merge refused them, so a command could leave
  half an array.

### udoc-viewer and udoc-editor

#### Fixed

- A workbook's row and column headings, and the editor's ruler over a Word
  document, stay sharp while a panel or a splitter is dragged or the window
  resizes. They stretched until the document drew again at its new size.

### udoc-tools

#### Added

- `set_sheet_cell_content` writes a block of a workbook sheet's cells, each as
  the text typed into it in Excel: values, text and formulas, `null` leaving a
  cell and empty text clearing it, as one step to undo. Each cell keeps its
  format, the formulas reading the cells are calculated again, and it answers
  with the block as `read_sheet_cells` reads it; a formula is written as
  typed, one Excel wouldn't take included. It's the first tool that changes a
  workbook's cells: the agent could only comment on them before.
- `create_sheet_rows`, `create_sheet_columns`, `delete_sheet_rows` and
  `delete_sheet_columns` insert and delete a workbook sheet's rows and
  columns, as Excel's Insert and Delete Sheet Rows and Columns do, formulas
  following the cells they read.
- `patch_sheet_cell_properties` sets how a block of a workbook sheet's cells
  look, as Excel's Format Cells does: their number format, font, fill, borders
  and alignment, in the fields `read_sheet_cell_properties` reads, laid over
  each cell's own format. `clear_sheet_cell_properties` takes them back to the
  workbook's default, as Clear Formats does. Each answers with the block as
  `read_sheet_cell_properties` reads it.
- `resize_sheet_columns` and `resize_sheet_rows` set a workbook sheet's columns'
  width and rows' height in points, as Excel's Column Width and Row Height
  do, or take them back to the sheet's, and answer with the sizes after.
- `merge_sheet_cells` and `unmerge_sheet_cells` merge a block of a workbook
  sheet's cells, as Excel's Merge Cells, Merge Across and Merge & Center do,
  and take merges away, as Unmerge Cells does.
- `create_worksheet`, `rename_sheet`, `reorder_sheets`, `set_sheet_state` and
  `delete_sheets` insert, rename, move, hide and delete a workbook's sheets, as
  Excel's sheet tab does, formulas following a renamed sheet and referring
  to `#REF!` for a deleted one.
- `insert_table` inserts a table in a presentation or a Word document, its
  cells holding the text given, as the editor's Insert Table makes one: on a
  slide where it's told or centred, and at a place in a Word document's
  body, as a tracked change with `track`. Before, the agent could only change
  the tables a document already had.
- `insert_text_box`, `insert_shape` and `insert_line` insert a text box, a
  preset shape and a line on a slide, on top of its shapes, the shape and the
  line styled from the deck's theme as PowerPoint styles one it inserts: a
  caption, a callout, or a diagram of boxes and arrows. Before, the agent
  could only fill a layout's placeholders and insert tables.
- `set_table_column_width`, `merge_table_cells`, `unmerge_table_cells`,
  `patch_table_cell_properties`, `patch_table_cell_borders`,
  `patch_table_row_properties` and `patch_table_properties` set how a table in
  a presentation or a Word document looks: its columns' widths, merged cells,
  its cells' fill, margins and borders, its rows' height, and the parts its
  style marks out, as the editor's Table tab does. In a Word document all but
  merging are tracked changes with `track`. Before, every table kept the look
  Insert Table gave it.
- A table read, in `read_slides` and `read_text`, gives its merged cells as
  `merges`.
- A tool for each edit command the engine has, named after it, so the agent
  can make every edit the editor makes:
    - Tables: `set_table_cell_properties`, `set_table_row_properties` and
      `set_table_properties` set a table's look whole;
      `clear_table_cell_text`, `replace_table_cells` and `update_table_row`
      empty cells, paste a block of cells and copy a row.
    - Shapes: `translate_shapes`, `scale_shapes`, `rotate_shapes`,
      `flip_shapes`, `reorder_shapes`, `group_shapes`, `ungroup_shapes`,
      `align_shapes`, `distribute_shapes` and `set_shape_placeholder` arrange a
      slide's shapes, and all but the last the shapes in a Word drawing's
      group; `set_shape_adjust_values`, `adjust_shape_handle`,
      `set_text_warp_adjust_values` and `adjust_text_warp_handle` tune an
      outline's shape and a WordArt warp, on a slide or a Word document's
      drawings.
    - Word drawings: `set_drawing_placement`, `set_drawing_extents`,
      `set_drawing_wrap_distance`, `set_drawing_locks`, `move_drawing` and
      `move_drawing_anchor` set how one stands in the text, its size, its
      distance from the text and its locks, and move it or its anchor.
    - Text: `step_font_size` makes text a size bigger or smaller.
    - Slide sections: `create_slide_section`, `rename_slide_section`,
      `reorder_slide_sections` and `delete_slide_sections`.
    - Word documents: `set_section_page_margins`, `set_track_revisions`;
      content controls with `list_content_controls`, `wrap_blocks`,
      `wrap_spans`, `set_markup` and `unwrap_markup`; and a comment's range with
      `insert_comment_between`, `insert_comment_range`,
      `insert_comment_range_start`, `insert_comment_range_end` and
      `delete_comment_range`.
    - Comments: `set_comment_body` rewrites one, in every document that has
      them.
    - Workbooks: `set_sheet_tab_color`.
    - Templates: `make_plain` makes a template an ordinary document again, its
      places written back as tags, and `reorder_text_binding_option` orders a
      choice's options.
    - PDFs, which no tool edited before: their pages (`create_page`,
      `duplicate_pages`, `reorder_pages`, `rotate_pages`, `resize_page`,
      `delete_pages`); their text (`replace_text`, `split_text_block`,
      `resize_text_box`, `transform_text_box`, `insert_standard_font`); what a
      page is drawn with (`list_objects`, `insert_objects`,
      `translate_objects`, `rotate_objects`, `scale_objects`,
      `transform_objects`, `align_objects`, `distribute_objects`,
      `reorder_objects`, `group_objects`, `ungroup_objects`,
      `set_object_nonstroking_style`, `set_object_stroking_style`,
      `delete_objects`); their annotations (`insert_annotations`,
      `set_annotation_rich_contents`, `update_annotations`,
      `translate_annotations`, `resize_annotations`, `reorder_annotations`,
      `delete_annotations`); and their forms (`list_form_fields`,
      `fill_acro_form_fields`, `update_acro_form_fields`).
    - Images, which no tool edited before: `duplicate_pages`,
      `reorder_pages`, `rotate_pages`, `flip_pages`, `crop_page`,
      `resize_page` and `delete_pages`.
- The table and text tools reach a table shape in a Word drawing, as a
  slide's table pasted in is, and `read_text` gives its cells, each by the
  path the text tools take.
- `undo` and `redo` work in a PDF and an image too.
- `find_text` gives a PDF match's boxes on its page, which a highlight
  takes; `read_pages` gives each annotation's id, color, fill, opacity, line
  width and lock, and each reply's id.
- `get_structure` gives a presentation's sections' ids, a workbook sheet's
  tab color, and an image page's size as it shows, turned and cropped.
- `copy_of` and `paste_at` copy part of a document and paste it elsewhere in
  it, as the editor's Copy and Paste do, without moving the selection: a
  range of a text with its formatting, a table's cells, shapes or slides in
  a presentation or a Word document; a block of cells in a workbook, its
  formulas moving as Excel moves them; pages, objects and annotations in a
  PDF; and a multi-page image's pages. Each is named by the address the
  other tools take, and a paste answers with where it went. What's copied
  stays on the tools' own clipboard for the session, not the person's.
- A Word document's headers and footers are edited as its body is: the text,
  table and shape tools take `at: [{ header }]` or `[{ footer }]`, by the id
  `get_structure` gives, and a header or a footer shared by sections changes
  on every page it's on. With `track`, an edit there is a revision, which
  `list_revisions` lists after the body's and the settling tools settle.
  `find_and_replace_text` replaces in them too. `paste_at` doesn't paste in
  them yet, and a header or a footer can't be added where a section has none.
- An agent opened on a project schedule is told what one is and that no tool
  reads it yet, so it says so when asked.

#### Changed

- A tool that runs one engine command is named after it now, and the old names
  are gone: `add_slide` is `create_slide`, `move_slides` `reorder_slides`,
  `set_slides_hidden` `set_slide_hidden`, `set_slides_layout`
  `set_slide_layout`, `bind_shapes` `set_shape_binding`, `set_shape_box`
  `set_shape_transform`, `set_shapes_hidden` `set_shape_hidden`,
  `set_shapes_fill` `set_shape_fill`, `patch_shapes_line` `set_shape_line`,
  `patch_shapes_text_body_properties` `patch_shape_text_body_properties`,
  `set_shapes_geometry` `set_shape_geometry`, `add_table_rows`
  `insert_table_rows`, `add_table_columns` `insert_table_columns`,
  `bind_table_rows` `bind_rows`, `refresh_data` `apply_data`,
  `set_paragraph_style` `apply_paragraph_style`, `add_comment`
  `insert_comment`, `add_comment_reply` `insert_comment_reply` and
  `set_comment_resolved` `set_comment_status`. A tool composing several
  commands keeps a name for what it does.
- A sheet's and a table's row, column and cell tools name their domain, so
  no name stands for both: the table tools' `patch_cell_character_properties`
  is `patch_table_cell_character_properties` and
  `patch_cell_paragraph_properties` `patch_table_cell_paragraph_properties`;
  a workbook's `read_cells` is `read_sheet_cells` and `read_cell_properties`
  `read_sheet_cell_properties`.
- The binding tools name their domain, as the engine's commands do, a tool
  for each:
    - `rebind` is `rebind_text`, `rebind_rows` and `rebind_slides`.
    - `unbind` is `unbind_text`, `unbind_rows` and `unbind_slides`.
      `set_shape_binding` takes `tag: null` to take a shape's condition off,
      and binds a shape bound already anew.
    - `add_binding_option` is `create_text_binding_option`,
      `create_row_binding_option` and `create_slide_binding_option`, and a
      choice's otherwise is made by `create_text_binding_otherwise`,
      `create_row_binding_otherwise` and `create_slide_binding_otherwise`.
    - `delete_binding_option` is `delete_text_binding_option`,
      `delete_row_binding_option` and `delete_slide_binding_option`, and an
      otherwise is deleted by `delete_text_binding_otherwise`,
      `delete_row_binding_otherwise` and `delete_slide_binding_otherwise`.
    - Each refuses a binding place of another domain, naming the tool that
      takes it. The slides' tools are a deck's alone.
- A Word document's shape tools take `shapes`, as a slide's do, in place of
  `drawings`: a drawing's id for the drawing whole, or the id of a shape in
  its group, which they reach now. `read_shape_properties` and
  `render_shapes` answer with `shapes` in Word too. The tools setting how a
  drawing stands in the text, `set_drawing_*`, `move_drawing` and
  `move_drawing_anchor`, keep `drawings`.
- `set_shape_transform` answers with `shapes`, the shape as the read gives it,
  in place of `shape`, and places a shape in a Word drawing's group too. The
  tools arranging shapes refuse a Word drawing whole as `whole_drawing`: the
  text places it.
- A Word document's tracked changes are revisions in the tools' names and
  fields, as the engine calls them; their descriptions say both words:
    - `list_tracked_changes` is `list_revisions`, its `changes`
      `revisions`.
    - The tools settling them are named after the engine's commands, one
      for each: `accept_tracked_changes` is `accept_revisions`, taking
      `ids`, and `accept_all_revisions`, in place of `all: true`;
      `reject_tracked_changes` is `reject_revisions` and
      `reject_all_revisions`. An id no revision holds is refused as
      `no_revision`, not `no_change`.
    - `get_editor_state`'s `trackChanges` is `trackRevisions`, and
      `get_structure`'s count `trackedChanges` is `revisions`.

### udoc-node

#### Added

- The OpenDocument file formats `odt`, `ott`, `fodt`, `ods`, `ots`, `fods`,
  `odp`, `otp`, `fodp`, `odg`, `otg` and `fodg`, each detected from a file's
  bytes.
- The file formats `mpp`, `mspdi`, `xer` and `pmxml`, each detected from a
  file's bytes, and the doc type `project`. MS Project's XML is `mspdi`, and
  P6's is `pmxml`.

## [0.9.1] - 2026-12-11

Built on `@docmentis/udoc-wasm` 0.9.1.

### All packages

#### Added

- Excel 5.0 and 95 workbooks (`.xls`) open, protected by a password too, and
  an Excel 97–2003 workbook's gradient fills are read. A workbook from Excel
  4 or earlier doesn't open yet.
- A Word 97–2003 document under Word's weak XOR protection opens once its
  password is given, as one under its RC4 encryption does.
- An Excel 97–2003 workbook encrypted with Excel's default password,
  `VelvetSweatshop`, which Excel tries before it asks for one, opens with
  none asked, as in Excel. It asked for a password nobody had set.
- A PowerPoint 97–2003 presentation's speaker notes and comments are read,
  and its slide transitions, hidden slides, animations, embedded objects, and
  what a click on a shape or a hover over it does, which a save as `.pptx`
  keeps. Its movies and sounds aren't read yet.
- A Word 97–2003 document's tracked changes, formatting changes too,
  bookmarks and table styles are read. Its numbering styles aren't read yet.
- Word, PowerPoint and Excel 97–2003 templates (`.dot`, `.pot`, `.xlt`) and
  PowerPoint 97–2003 slide shows (`.pps`) open as `.doc`, `.ppt` and `.xls`
  do, and save as `.dotx`, `.potx`, `.xltx` and `.ppsx`. A `.pot` or `.pps`
  is told from a `.ppt` by its name, so one opened with no format, in
  udoc-node or udoc-server, opens as a `.ppt`. An instance of a `.pot` or
  `.dot` saves as `.pptx` or `.docx`, and in udoc-server an instance of an
  `.xlt` as `.xlsx`.
- An RTF document (`.rtf`) opens, as a word document, and saves as `.docx`.
  Its frames, Word 6 numbering, table styles and equations don't open yet,
  nor does text in a Chinese, Japanese or Korean code page that the file
  doesn't also give as Unicode, as Word writes it.

#### Changed

- A Word, PowerPoint or Excel 97–2003 file opened with its password saves as
  `.docx`, `.pptx` or `.xlsx` protected by the same password, where it saved
  without one.

#### Fixed

- A Word document that doesn't turn OpenType features on, as no `.doc`
  does, kerns only a font with a legacy kerning table and forms no optional
  ligatures, as Word does, so its lines break where Word breaks them. Such a
  document was kerned in every font, which set some lines a word longer.
- An empty content control's or binding place's prompt takes up room on its
  line, so the text around it wraps, and a prompt longer than the line wraps
  onto the lines after it, as text does. Its paragraph ran on past its width,
  the text after the prompt off the page, and a prompt in a narrow table cell
  ran out of the cell.
- Text with no formatting of its own stays that way when a document is made
  a template, filled with data or made plain again. Next to a bold tag or a
  bold variable, it turned bold, its paragraph's mark too.

### udoc-tools

#### Added

- `read_text_properties`, in a presentation or a Word document, reads the
  properties of a text the text tools edit, by their address and range: each
  paragraph's, and each run's of like properties, by the names and in the
  vocabulary `patch_paragraph_properties` and `patch_character_properties`
  take, each value in effect as laid out, with `set` naming those set on the
  text itself, which the `clear_` tools take back.
- `read_shape_properties` reads shapes on a slide, or drawings in a Word
  document's text, by the ids the shape tools take: each one's fill, outline,
  text body properties, and outline's shape with its adjust values, in
  effect, as the shape tools take them, with those set on it. An adjust value
  the shape doesn't set reads as its preset's default.
- `set_shapes_geometry` changes the outline's shape of shapes on a slide, or
  drawings in a Word document's text, to a preset's, as the editor's Change
  Shape does, keeping each one's place, size, fill, line and text: a
  rectangle to a rounded one, an ellipse or an arrow, a picture cropped to
  it. `adjust` tunes it by the preset's names for its adjust values, such as
  how round a rounded rectangle's corners are, the rest at its defaults.
- `list_styles`, in a Word document, lists its paragraph and character
  styles: the style each is based on, what it sets of its own in the patch
  tools' vocabulary, and how much of the body is in it; and the document's
  defaults.
- `render_shapes`, in a presentation or a Word document, draws shapes on a
  slide, or drawings in a Word document's text, by the ids the shape tools
  take: each cropped to what it paints on its slide or page, its shadow and
  outline included, with 12 points around it, given back with its rect and
  scale.
- `render_text` draws a text the text tools edit, by their address and
  range: each slide or page showing some of the range, cropped to the lines
  of the paragraphs and tables it runs through, ten pages a call, saying
  where to go on.
- `read_cell_properties`, in a workbook, reads how a range of a sheet's cells
  look: each format in effect, a table's style and conditional formats laid
  on, once with the cells that draw with it; the columns' widths and the rows'
  heights; and where a cell's text shows `####`, runs on, is cut off or
  wraps.
- An agent suggests edits to a Word document as tracked changes, under its
  name, for the person to accept or reject. Each editing tool Track Changes
  can record takes `track`, and answers `tracked`; while the editor tracks
  changes, which `get_editor_state` says as `trackChanges`, every edit is one,
  and the tools it can't record, a table's columns and a drawing's fill,
  outline, outline's shape, visibility and how its text sits, refuse with
  `untrackable`,
  changing nothing. `list_tracked_changes` lists the tracked changes as a review pane
  groups them, each with who made it and when, its text and where it is, an
  author's or a range's alone; `accept_tracked_changes` and
  `reject_tracked_changes` settle them by id, or all of them.
- An agent works with a Word document's or a presentation's automation, in
  each of its three states. `list_bindings` lists its bindings, the data they
  need and the data it keeps: a template's or an instance's binding places,
  each with its id, tag, path, where it is and what's wrong with it, or the
  tags written in a plain document's text, as making a template will read
  them. In a plain document the agent writes tags with the text tools, and
  `make_template` makes it a template, with its sample data, refusing while a
  tag is in a tracked change. In a template, `bind_text` binds text as a
  variable, a repeat, a condition or a choice, `bind_table_rows` a run of a
  table's rows, and in a presentation `bind_slides` a run of slides and
  `bind_shapes` a shape by a condition; `rebind` binds a binding place
  by a new tag of its kind, `add_binding_option` and `delete_binding_option`
  add and delete a choice's options, `unbind` takes binding places away,
  keeping what they hold, and `set_sample_data` gives its sample data. In an instance,
  `refresh_data` fills it again from new data. Each tag the agent gives is
  read by the engine's own parser, and refused with its error. In a Word
  document, a tracked bind around text, or a tracked unbind, is a change of
  its own, `tagInsertion` or `tagDeletion`, which `list_tracked_changes`
  lists and the settle tools settle by its id. The guide `templates` says
  how, state by state.

#### Changed

- The reads show a template's or an instance's binding places, as they show
  tracked changes: `<bind tag='{{client.name}}'>` around a binding place's
  text, `<bind tag='…'/>` for an empty one, `bindings` on the paragraphs and
  tables a binding place holds whole, `rowBindings` on a table, `binding` on a
  slide's shape and `bindings` on a slide. `get_editor_state` gives a selected
  range the binding places it's in. The table tools count the rows a binding
  place holds, which they skipped.

- `replace_text`, `find_and_replace_text` and `set_table_cells` write only
  what differs, word by word, in a presentation and a Word document alike:
  the words they keep stay as they were, with their format, links, comments
  and fields, and new text takes the format where it lands. They typed over
  the whole range.

- An edit of text, a table or shapes answers with what it changed, as
  `read_slides` or `read_text` reads it, once the fonts and pictures it asks
  for have arrived, with the fonts that stood in for others as
  `substitutions`, so the agent checks an edit without another call. A text
  edit gives `text`, the paragraphs it changed, with how their text fits its
  box or the pages they're on, and `find_and_replace_text` gives `texts`, each
  text it changed; a long answer stops short and says where they go on. The
  table tools give `table` in place of its `cells`: on a slide the table's
  shape, with its box, and in Word the table's block, with its pages.
  `set_shapes_hidden`, `set_shapes_fill`, `patch_shapes_line`,
  `set_shapes_geometry` and `patch_shapes_text_body_properties` give the
  shapes, `shapes` on a slide
  and `drawings` in Word, where they gave nothing, and `set_shape_box` gives
  the shape as `shape` in place of its box. Where the fonts and pictures
  haven't arrived in 30 seconds, an edit fails with `layout_not_ready`, saying
  it's made.

### udoc-viewer and udoc-editor

#### Fixed

- The review pane lists a tag put around text, or taken off it, with Track
  Changes on: a binding place's, a template's condition say, or a content
  control's. Its card, Inserted tag or Deleted tag, is on the text the tag
  holds, and accepts or rejects it alone. It wasn't listed, and only Accept
  All or Reject All settled it.
- A viewer or editor in a frame its page writes, a `srcdoc` or `about:blank`
  iframe, opens documents. It took the frame's domain to be empty, so the
  permit, issued for the page's domain, was refused.
- `create` rejects as `unsupported` where a Content Security Policy blocks
  its render worker, saying the policy must allow `blob:` workers. It never
  settled.

### udoc-editor

#### Fixed

- Accept and Move to Next, with the caret in a replacement's deleted text,
  goes on to its inserted text beside it. It skipped that to the change
  after.

### udoc-demo

#### Changed

- The demo opens a Word document, NASA Artemis Status Report, where its
  address names no document. It opened the Hubble fact sheet PDF.

#### Fixed

- A citation in Co-edit with AI of text an edit has since changed still
  shows where that text is: clicking its chip highlights what the document
  says there now, found by the most of the text's start and end still
  there, and its tooltip says the text has changed. Where less than half of
  it is left, the chip is struck through, as before, and a caret's mark
  shows where the text was. Clicking either did nothing.

## [0.9.0] - 2026-12-09

Built on `@docmentis/udoc-wasm` 0.9.0.

### All packages

#### Added

- Excel 97–2003 workbooks (`.xls`) open, with their values, formulas, cell
  formats, row heights and column widths, merged cells, frozen panes, defined
  names, tables, conditional formats, charts, pictures, shapes, notes,
  hyperlinks, data validations, protection and page setup. They are read in a
  wasm of their own, which loads only when one opens. A workbook saves as
  `.xlsx`, not `.xls`. One from Excel 95 or earlier doesn't open yet, and its
  form controls aren't read yet.
- PowerPoint 97–2003 presentations (`.ppt`) open, with their masters, layouts,
  themes, shapes, pictures, tables, text with its fields, charts, diagrams and
  embedded fonts. They are read in the same wasm as `.xls`. A presentation
  saves as `.pptx`, not `.ppt`. Its notes, comments, animations, transitions,
  media and embedded objects other than charts aren't read yet.
- Word 97–2003 documents (`.doc`) open, with their text, styles, character
  and paragraph formatting, lists, tables, headers and footers, fields,
  footnotes and endnotes, comments and their replies, pictures, shapes,
  horizontal lines, text boxes (linked ones too), sections and fonts. They
  are read in the same wasm as `.xls` and `.ppt`. A document saves as
  `.docx`, not `.doc`. One from Word 95 or earlier doesn't open yet.
- A Word, PowerPoint or Excel file protected by a password opens once its
  password is given, as a protected PDF does, and saves in its own format
  protected by the same password. In udoc-node, one opened with no format
  has no `docType` or `sourceFormat` until `authenticate` unlocks it.
- A Word, PowerPoint or Excel 97–2003 file protected by a password opens once
  its password is given too, and saves as `.docx`, `.pptx` or `.xlsx` without
  one. A Word 97–2003 document under Word's weak XOR protection doesn't open
  yet.

#### Changed

- A text body (`TextBody`) holds its story under `content`, as
  `{ story }`. The first box of a chain of linked text boxes holds
  `{ chainStart }`, and a box continuing a chain holds
  `{ chainNext: { story, sequence } }`, naming the first box's story and
  holding none of its own. A body used to hold its story as `story`.

#### Fixed

- A Word document's linked text boxes show their text running on from one
  box to the next, and stay linked when the document is saved. The boxes
  after the first showed nothing, and were saved unlinked. A click in a box
  after the first selects the box; the text is edited in the first.
- A search in a Word document straight after an edit, with nothing drawn in
  between, as a script's or an AI agent's is, finds the matches on the page
  the edit changed, which it missed. Going to a bookmark, a comment, an
  outline entry or a tracked change on that page puts the caret there too.
- An Excel workbook's dynamic array formulas, such as a `FILTER`, `SORT` or
  `SEQUENCE` that spills, save as dynamic arrays, where Excel opened them as
  legacy `{=…}` array formulas; only a legacy array formula shows in braces.
- A `"rewrite"` save keeps an Excel workbook's hyperlinks, data validations,
  sheet and workbook protection and calculation settings, and a Word
  document's, deck's or workbook's document properties, its title, author and
  the like, where it dropped them.
- A deck's custom XML parts that its presentation relates without listing
  them, as a SharePoint library's are, are kept by a `"rewrite"` save and in a
  `.udoc` package, where they were dropped.
- A PowerPoint shape's reflection that starts opaque, saved without its start
  opacity as PowerPoint saves one, shows, where it drew nothing.
- A deck's paragraph spacing set as a share of the text size, as a list style
  sets it, follows the paragraph's own text size, and a save keeps it a share,
  where it was fixed at the size its level states, spacing larger or smaller
  text wrongly, and saved in points.
- A chart's axis labels sit on the low side of the axis that crosses theirs,
  as Office draws them, where a category axis crossing above the middle of
  the plot, at zero or at the top of values all negative, had its labels above
  its line.

### udoc-tools

The first release: the tools an AI agent or a script reads and edits a
document with, which the viewer, the editor and udoc-node list and run on
their open document. `listTools(docType, options)` lists those for a document
type, each with its name, a description written for a model and the JSON
Schemas of its input and output, `options.readOnly` leaving out those that
edit; `callTool(session, name, input, context)` runs one on a
`@docmentis/udoc-wasm` session, for a host of its own. `toolContent`,
`parseSource`, `textRangeOf`, `agentBriefing`, `listGuides`, `readGuide` and
`ToolError` are those udoc-node exports.

### udoc-viewer and udoc-editor

#### Added

- `listTools()` lists the tools of `@docmentis/udoc-tools` for the open
  document, to hand an AI agent, and `callTool(name, input, context)` runs one
  on it, as the agent or a script calls it, `context`'s `agentName` the name
  its comments are signed with and its `mode` how the agent is handed the
  viewer or editor: `shared`, the person's own, which the agent works with
  them as two people at one keyboard and mouse, or `dedicated`, one of its
  own, such as a headless editor joined to theirs, resolving with what the
  tool returns, typed by its name, and rejecting with a `ToolError`,
  exported, for the tool's own failure. A tool that edits the document does
  so as `execute` does, so its edit undoes, saves and reaches collaborators as
  any other. The tools so far: `get_editor_state` says what's open, its
  format and the name it was opened under, the mode the agent is in, in
  shared mode the editor it shares, where its view is and what's selected in
  it, and who else is editing it, each in an editor of their own, where they
  are and what they've selected, told level by level as the editor nests it,
  by the ids the editing tools take, with a slide's number or a shape's name
  beside them and the text selected: in a presentation slides, sections, or
  shapes, a shape's text or a table's cells on a slide, in a Word document
  text in a section, down through its tables and text boxes, a header or a
  footer, or across sections, in a workbook the sheet and the cells, by A1
  address, in a PDF pages, text, annotations or what's drawn on a page, and
  in an image pages or the shapes marked up on one;
  `get_structure` gives the document's structure without its content: a
  presentation's slides in order, by number and id, each with its title, its
  slide layout and whether it's hidden, its themes' fonts and colors, its
  sections, custom shows and slide size, a Word document's page count, laid
  out whole once its fonts are in, its sections, each with how it starts,
  its pages' size, margins and columns and the headers and footers it
  names, by id, its headings as the Navigation pane lists them, each with
  its page and its part, the range of what's under it, and how many tables,
  pictures, charts, other drawings, comments and tracked changes it holds,
  and, from either one's automation, whether
  it's a template or an instance made from one, a workbook's sheets, each
  with its used range, its frozen panes, its tables with their header rows,
  whether it has pivot tables, and its charts, pictures and shapes with
  where the file anchors each, and the names it defines, a PDF's page count,
  its pages' sizes, its bookmarks with the page each goes to, and whether it
  has a form, layers or tags, and an image's pages with their sizes and
  resolution; in a presentation,
  `list_slide_layouts` lists its slide layouts by name,
  slide master by slide master, as `add_slide` and `set_slides_layout` take
  them, each with the placeholders a slide built on it gets, and
  `read_slides` reads a range of slides: each one's
  shapes back to front, with their names, kinds, placeholders, where they
  stand on the slide as laid out and their text, a table's cells and a
  picture's alternative text, the shapes its slide layout and master show
  beneath them, and its speaker notes, each text, a shape's, a cell's or the
  notes', as `read_text` reads a Word document's, with its address and its
  paragraphs, each with its range, its list level and where it is as a
  `source`, a shape's and a cell's paragraphs with their bullet or number and
  lines as laid out, a shape's text with how it fits its box, and `render_slides`
  draws a range of slides as pictures, PNGs 1,024 pixels on their long
  side, or 512 as thumbnails, for the agent to see how they look, each read
  and drawn once the fonts and pictures they ask for have arrived, failing with
  `layout_not_ready` where they haven't in 30 seconds, and says in
  `substitutions` which fonts the deck names that
  aren't here, what stood in for each and whether it's made to the font's
  measure, as Carlito is to Calibri's; in a Word document,
  `read_text` reads any text of it by its address, the body by default,
  running on across sections, a range of it such as a heading's part, the
  body's text on a range of pages, a header, a footer, a footnote or an
  endnote, a cell or a text box: each paragraph and table with its range,
  which the tools that take one take as given, each paragraph's text with
  its tracked changes as markup, who made each and when, its style and a
  list item's level, a table's id and cells, the pictures and text boxes in
  the text, inline or floating, and a note's text after the paragraph that
  refers to it, a cell's, a text box's and a note's text read as any text
  is, with its own address, each paragraph with where it is as a `source`;
  the body's text, its cells' and its text boxes' laid out as `read_slides`
  gives a slide's, each block with the page it starts on and the one it ends
  on, each paragraph with its bullet or number as shown and how many lines
  it takes, a text box's text with how it fits its box, and each picture and
  text box, and the shapes in them, with where it stands on its page, once
  the fonts and pictures it asks for have arrived, with its `substitutions`;
  in a workbook,
  `read_cells` reads a range of a sheet's cells, row by row, each as it
  displays, and beside it its formula, its value where the display rounds or
  formats it, and the comment on it, with the merged areas among them; in a
  PDF, `read_pages` reads pages' text in reading order, or that a page has
  none to read, a scan's, their links with the page or the address each goes
  to, and their annotations with who made each and what it says, each with
  its box on the page as it shows;
  `render_pages` draws a Word document's or a PDF's pages as `render_slides`
  draws slides, a Word document's as Print Layout shows them and a PDF's
  turned as they're turned, and `render_image` an image's, never with more
  pixels than it has; `render_range` draws a range of a sheet's cells as the
  sheet shows it, with the charts and pictures over it, whichever sheet is
  shown, one picture in Normal view or one a printed page in Page Layout
  view, and a chartsheet whole; `render_rect` draws a rect of a slide, a
  page or an image, in its points or the image's pixels, as a picture 1,024
  pixels on its long side, zoomed in up to 8 to a point or to one of the
  image's pixels, and gives back the rect it drew and its scale;
  `find_text` finds text in a PDF, a presentation, a Word document or a
  workbook, each match with its page and the words around it, and the path to
  its text and its `source`, or in a workbook its sheet and its cell;
  `list_comments` lists the comment threads in a presentation, a Word
  document or a workbook, each with its replies and what it's on, the text
  it's on quoted with the path to it or the cell it's on;
  `find_and_replace_text` types new text over every match in a presentation
  or a Word document, as Replace All does, as one step to undo, leaving the
  selection as it was, and leaving a match no path reaches, such as one in a
  Word document's header, but counting it; `insert_text`, `delete_text` and
  `replace_text` insert, delete and replace text as paragraphs, where a path
  reaches, as pasting and typing over it do, each in
  the format where it goes or, in a Word document, the style it names;
  `patch_character_properties` and `patch_paragraph_properties` set the
  properties given of text and its paragraphs, as the Text tab sets each,
  `clear_character_properties` and `clear_paragraph_properties` take them back
  to what the text inherits, and `indent_paragraphs` indents or outdents
  paragraphs; in a Word document, `set_paragraph_style` puts paragraphs in a
  paragraph style, as the style gallery does; in a presentation or a Word
  document, `set_table_cells` sets a table's cells' text, `add_table_rows`,
  `add_table_columns`, `delete_table_rows` and `delete_table_columns` add and
  delete a table's rows and columns, each giving back the table's cells after
  as the reads give them, `patch_cell_character_properties` and
  `patch_cell_paragraph_properties` set the properties given of the text of
  its cells, and `delete_shapes`, `set_shapes_hidden`, `set_shapes_fill`,
  `patch_shapes_line` and `patch_shapes_text_body_properties` delete, hide,
  fill and outline shapes and set how their text sits in them, in a Word
  document the drawings in a text; in a presentation,
  `set_shape_box` moves, sizes and turns a shape to a box as `read_slides`
  gives one, a shape in a group too, `add_slide` adds a slide on a slide
  layout, its placeholders empty to fill,
  `duplicate_slides`, `move_slides`, `delete_slides` and `set_slides_hidden`
  copy, move, delete and hide slides, and `set_slides_layout` puts slides on
  another layout; `add_comment`, `add_comment_reply`, `set_comment_resolved`
  and `delete_comments` comment on text, or in a presentation on a slide or a
  shape, or in a workbook on a cell, answer a thread, resolve it and delete
  comments; and in a presentation, a Word document or a workbook `undo` and
  `redo` undo and redo the editor's own edits a step at a time, as its Undo
  and Redo do, never another collaborator's. Text is addressed by `at`, the
  path to it, a step a level, each by ids, as the commands the tools run
  nest: a slide or its speaker notes, then a shape or a table cell; a section
  of a Word document, then a table cell or a shape in a drawing, and so on
  down, a table in a cell too. Beside it go the engine's own pointers into
  the text, `start` and `end`, as the reads and `find_text` give them, with a
  `quote` of the text meant there: a tool checks it before it changes
  anything, finding it again where a collaborator's edit has moved it. The
  table and shape tools take `at` to what holds the tables and shapes they
  act on. Every tool's answer carries `version`, a token of the state of the
  document it reflects, which changes with every edit, the agent's and
  others'.
- `toolContent(output)` turns what a tool returned into content for a
  model, as MCP's and the Claude API's tool results take it: its JSON as
  text, each picture in it, such as `render_slides` gives, marked there and
  given as an image after it, and each text of the document a read or
  `find_text` gives with its `source`, marked there and given as a source
  after it, `{ type: "source", source, title, text }`, which a host hands
  the Claude API as a search result its replies cite, after a turn's tool
  results, numbering each result's sources on from the last's with
  `toolContent(output, { firstSource })`. A `source` is a
  `udoc:text` URI naming the story the text is in by id, the range of it, its
  page or slide, and whether it's in the slide's speaker notes;
  `parseSource(uri)` reads it, and `textRangeOf(selection)`
  gives the text range a selection of any doc type ends in, as
  `searchMatchSelection` makes one of a match, for a host to find a cited text
  again with `find` and show it.
- `agentBriefing(docType, options)` is what a model is to know with the
  tools `listTools()` lists, given the same options, for its system prompt or
  MCP's `instructions`: that it's working in docMentis, not an office suite;
  how its tools see the document and change it as others edit it too; and
  what they can't do yet, so it says so. `listGuides(docType, options)` lists
  guides to doing a kind of task well across the tools, `slide-design`,
  `building-slides`, `word-styles` and `comments` so far, each by its name and
  when to read it, and `readGuide(name)` gives one whole, for a host to offer
  the model to read when it needs one. Both are markdown.
- `getCellRects(range, { anySheet: true })` measures a range on a sheet that
  isn't shown too, where it stands on its own sheet, which is laid out for
  it; without the option, such a range has no rectangles, as before.

#### Changed

- Download gives the file the document was opened from, byte for byte, until
  something changes it, a PDF's and an Office document's too. Once changed, a
  Word, Excel or PowerPoint 97–2003 file, or a text, Markdown, HTML, email,
  CSV, TSV or PSV file, downloads as `.docx`, `.xlsx` or `.pptx`, which can
  hold the change, and its name takes the new extension.
- Word, PowerPoint and Excel 97–2003 files open in a second wasm,
  `wasm/udoc_format_office_binary_bg.wasm`, fetched from beside the first the
  first time one opens. To serve the engine yourself, the folder
  `wasm.baseUrl` names needs it beside `udoc_bg.wasm`, as copying the
  package's whole `dist/` gives it.

#### Fixed

- A Word, Excel or PowerPoint document's download in the viewer keeps the
  comments made in it. The viewer downloaded the file as it was opened.
- The editor downloads a Word, Excel or PowerPoint 97–2003 file. Its download
  failed, since no 97–2003 format is written.
- The viewer downloads a document opened from a `.udoc` package, which keeps
  no original file. Its download failed.

### udoc-node

#### Added

- `UDocSession.listTools()` lists the tools of `@docmentis/udoc-tools` for the
  document, and `callTool(name, input, context)` runs one on it, resolving
  with what the tool returns, typed by its name, and rejecting with a
  `ToolError`, exported, for the tool's own failure, as the viewer and the
  editor do, with their tools: `get_editor_state`, `get_structure`,
  `list_slide_layouts`, `read_slides`, `render_slides`,
  `read_text`, `read_cells`, `read_pages`, `render_pages`, `render_image`,
  `render_range`, `render_rect`, `find_text`, `list_comments`,
  `find_and_replace_text`,
  `insert_text`, `delete_text`, `replace_text`, `patch_character_properties`,
  `clear_character_properties`, `patch_paragraph_properties`,
  `clear_paragraph_properties`, `indent_paragraphs`, `set_paragraph_style`,
  `set_table_cells`, `add_table_rows`, `add_table_columns`,
  `delete_table_rows`, `delete_table_columns`,
  `patch_cell_character_properties`, `patch_cell_paragraph_properties`,
  `set_shape_box`, `delete_shapes`, `set_shapes_hidden`, `set_shapes_fill`,
  `patch_shapes_line`, `patch_shapes_text_body_properties`, `add_slide`,
  `duplicate_slides`, `move_slides`, `delete_slides`, `set_slides_hidden`,
  `set_slides_layout`, `add_comment`, `add_comment_reply`,
  `set_comment_resolved`, `delete_comments`, `undo` and `redo` so far.
  `context` gives what the session doesn't know: `{ fileName, agentName }`,
  the name of the document's file, which `get_editor_state` tells the model,
  and the agent's, which its comments are signed with; the agent is always in
  `dedicated` mode, as `get_editor_state` tells it, a session being no one's
  screen. Every answer carries the `version` of the document it reflects, and
  a tool that draws pages, as the render tools do, fetches the fonts they ask
  for first. `toolContent(output)`
  turns what a tool returned into content for a model, its pictures as images
  and the document's text it read, with its `source`, as sources a model
  cites; `parseSource(uri)` reads where a source is.
- `agentBriefing(docType, options)`, `listGuides(docType, options)` and
  `readGuide(name)`: what a model is to know with the tools, and guides to
  doing a kind of task well with them, as the viewer and the editor export
  them.

### udoc-demo

#### Added

- Co-edit with AI chats with Claude, on the visitor's own Claude API key,
  which reads and edits the document through its own editor, co-editing with
  the visitor's. Its replies show formatted, from their markdown, and each
  tool call it makes folds to a line, unfolding to its input, its output and
  the slides it drew, which Claude sees as pictures. The comments it leaves
  are signed Claude. The document takes the room, the chat docked beside it
  at 400 pixels, wider or narrower by dragging the bar between them, or its
  arrow keys, and kept so for the next visit; a double click puts it back.
- Co-edit with AI asks for the visitor's Claude API key in a dialog over the
  chat, which links to the Claude Console to create one and says the key
  goes from their browser to the Claude API alone, never to docMentis. They
  keep it in the tab, forgotten when it closes, or in the browser, until
  Forget key; a key Claude turns down brings the dialog back.
- Claude in Co-edit with AI is briefed on working in docMentis and on the
  document open, and reads a guide before a task one covers, such as
  changing how slides look, with a `read_guide` tool of the demo's own.
- Claude in Co-edit with AI cites the document: what its reads give comes to
  it as search results, and a reply marks the text it cites with a numbered
  chip. Clicking one brings the cited text into view in the visitor's editor
  and highlights it for a moment, or, for a slide's speaker notes, opens them
  under their slide; a chip whose text the document no longer says is struck
  through. Asked to review the document, it does so in its reply, citing what
  each point is about, and leaves comments only when asked to.

## [0.8.32] - 2026-12-06

Built on `@docmentis/udoc-wasm` 0.8.35.

### All packages

#### Fixed

- A scanned PDF whose pages are Group 3 fax (CCITT) images shows them where
  the image data has end-of-line codes its parameters don't declare. Its pages
  were blank.
- Cells merged down a Word table's rows lay out right where the table breaks
  across pages or columns, and after an edit moves them: their text stays
  inside the merged cell, which it could run past; a row that ends one merge
  and starts another leaves no gap under it; and a row starting a merge that
  is too tall for a page, and may not break, is cut at the page's foot rather
  than running off it.

### udoc-editor

#### Changed

- Undo takes back a run of typing, or of deleting at the caret, in one step.
  Moving the caret, switching between typing and deleting, or any other edit
  starts the next step. It took back one character at a time.
- Formatting or deleting many paragraphs of a long Word document at once,
  with changes tracked or not, takes about half the time it did, and so does
  undoing it.

#### Fixed

- A double or triple press in a table cell's text selects the word or the
  paragraph, in Word documents, decks and image documents, as it does in a
  shape's text.
- In a Word text box, inline or floating, a drag or a Shift press selects
  text, the pointer past the box's edge too, a double or triple press selects
  a word or a paragraph, and a click on an empty variable's placeholder takes
  it whole, as in a table cell.

## [0.8.31] - 2026-12-04

Built on `@docmentis/udoc-wasm` 0.8.34.

### All packages

#### Added

- Filling a template fills the row binding places in its tables: a repeat
  around whole rows writes them once for each item, a condition while its
  value holds, and a choice the rows its value picks, each row's text filled
  from the item it was written for. An instance keeps the rows it was filled
  from, so a refresh writes them again.
- A Word template's content controls around whole rows of a table, tagged
  with a binding, open as row binding places, a repeat as Word's repeating
  section, and save as them.

#### Fixed

- Filling a template fills a table inside a Word table's cell, its rows and
  its text, which kept the template's.

### udoc-editor

#### Added

- Row binding places: in a PowerPoint template, whole rows of a table
  selected are made a repeat, a condition or a choice by the Automation tab's
  Repeat, Condition and Choice, as whole slides are. Each shows as a [ and a ]
  beside its rows, one inside another a step further in, and a choice's
  options and otherwise each their own inside it. A binding bar names each one
  the selection is in, and its popover binds it otherwise, takes it away, and
  adds and removes a choice's options and otherwise.

#### Changed

- Select ▸ Row, Column and Table select every cell of the rows, the columns or
  the table the selection is in, shown as any block of cells is, with no bar
  outside the table. They selected whole rows, columns or the table, marked by
  bars. A Word table's row that starts or ends short of the table's edge is
  still selected whole, and copies as a row.
- Delete and Cut on cells selected in a table clear their text, however many
  rows or columns they cover, as Word and PowerPoint do. They deleted whole
  rows or columns, and the table when all of it was selected; the Table tab's
  Delete Rows, Delete Columns and Delete Table still do.
- A binding bar, and the prompt an empty binding place shows, name its kind
  as the Automation tab does, then what it binds as its tag writes it:
  `Repeat · fund in funds`, `Condition · not closed`, `Choice · rating`,
  `Option · "low" "high"`. The prompt said "If", "If not", "Choose" and
  "When", and the bar wrote ∈ and ¬ for `in` and `not`.
- The Data panel's Generate Sample Data, and Preview where the sample data
  lacks a value, number what they make up for each item of a list, titled by
  what follows the item: "Item 1", "Item 2" and "Item 3" for a list of text,
  and "Name 1" for the first fund's name. Every item was the same, "Items" or
  "Funds Name".
- A repeat the Automation tab's Repeat makes within a paragraph separates its
  items as a list in the editor's language does: "A, B and C" in English,
  "A、B和C" in Chinese. Its popover changes or clears them. It ran its items
  together. A repeat around whole paragraphs still takes no separators.

#### Fixed

- A binding place bound otherwise in its popover — a new path, say — shows
  its new binding at once: its binding bar names it, and its placeholder
  prompts for it. The bar went on naming the old binding until the caret
  moved into another binding place, and the placeholder showed the old
  prompt until its text was edited.
- A caret in a PowerPoint table's cell has a binding bar for each binding
  place in the cell's text, as in a shape's text and a Word table's cell, and
  a click on an empty variable's placeholder there puts the caret in it. The
  cell showed no bar for them.
- An edit inside a table in a Word table's cell, or a drawing in one, is
  kept. It was lost, and a save went without it.
- Accepting a tracked deletion of a row's first cell in a Word table gives
  its width to the cell after it, as Word does. That cell kept its own width.

## [0.8.30] - 2026-12-03

Built on `@docmentis/udoc-wasm` 0.8.33.

### All packages

#### Changed

- Making a template and filling one need a feature of their own,
  `automation`, in place of `editing`: making a document a template or plain
  again, giving it sample data, and filling a template or refreshing an
  instance (`{ automation: … }` commands). Placing binding places is still
  `editing`. A license lists `automation` beside `editing`, or alone to fill
  templates without editing, and `editing` no longer includes it: a key
  issued before this release needs `automation` added to keep making and
  filling templates. Without it, these commands reject with `notEntitled`.
- The API reference says `exportToBytes("pdf")` exports a spreadsheet, as it
  already does: every sheet goes in, a worksheet on paper as Excel's Page
  Layout view lays it out. It said a spreadsheet was refused with
  `unsupported`, and udoc-server's `layout/pages.pdf` with a `422`.

### udoc-viewer and udoc-editor

#### Changed

- The Search panel's search field has no magnifier icon.

#### Fixed

- `viewControlsPlacement` and `setViewControlsPlacement` place a
  spreadsheet's zoom controls too, which stayed in the status bar beside its
  sheet tabs whatever they said. Left unset, they still do there, and float
  for every other document, as before; `setViewControlsPlacement(null)` goes
  back to that.

### udoc-editor

#### Added

- Find and replace: in a Word document or a PowerPoint deck, edit and review
  mode's Search panel has a Replace row under the search field. Replace
  (Enter in the Replace field) types the replacement over the current match
  and moves to the next, and Replace All (Ctrl+Enter, Cmd+Enter on macOS)
  types it over every match as one undo step, then says how many it replaced.
  Each replacement takes the format of the first character it replaces, and
  an empty one deletes the matches. In review mode they are tracked changes.
  `replaceMatches` does the same with matches from `search` or `find`.

#### Changed

- The Automation tab is offered only to a session entitled to `automation`.
  Without it, the Data panel shows a template's or an instance's data read
  only, and `generateToBytes` rejects with `notEntitled` before making a
  copy.

#### Fixed

- `generateToBytes` fills a template called straight after `open` resolves,
  or straight after the edit that makes the document a template, where it
  rejected with `invalidRequest`, saying the document wasn't a template,
  until the editor had read the document again a moment later.

### udoc-cli

#### Added

- `udoc` reads `UDOC_DISABLE_TELEMETRY`: `1` or `true` stops usage being
  reported. The engine honors it only with a license (`UDOC_LICENSE`), and
  ignores it in free usage. A value other than `1`, `true`, `0` or `false`
  is an error.

#### Fixed

- `udoc --help` lists `.eml` among the extensions a file's format is read
  from, as it already was. It left `.eml` out.

### udoc-server

#### Added

- The `udoc-server` command reads `UDOC_DISABLE_TELEMETRY`: `1` or `true`
  stops usage being reported, as `disableTelemetry` does for a server built
  with `createUDocServer`. The engine honors it only with a license
  (`UDOC_LICENSE`), and ignores it in free usage. A value other than `1`,
  `true`, `0` or `false` stops the server from starting.

#### Changed

- `POST /documents/:id/fill` and `POST …/instances` answer `403 notEntitled`
  when the server's license, or its permit, doesn't entitle it to
  `automation`.

## [0.8.29] - 2026-12-02

Built on `@docmentis/udoc-wasm` 0.8.32.

### All packages

#### Added

- A Word document can be a template, as a PowerPoint deck can, and an
  instance filled from one. Its binding places are saved as content
  controls, each with its binding as the control's tag, a template's showing
  its prompt in the Placeholder Text style, beside a custom XML part that
  says whether the document is a template or an instance. Opened again,
  they are binding places again. An instance's controls are hidden, as Word
  hides a control whose appearance is None, and its binding places keep what
  fills them again. Binding places fill in the body, in its tables' cells and
  in its text boxes.

#### Changed

- The docs say the `.udoc` format is in beta and still changing: a later
  release may not open a `.udoc` file an earlier one saved. Keep
  documents in their own format, and don't rely on udoc-server's versions and
  branches lasting across an upgrade.

### udoc-viewer and udoc-editor

#### Added

- The Data panel opens on a Word template or instance, as on a deck: the
  names its text binds, as a form of its data, and the tags that are wrong.
  Choosing a name selects its binding places one by one, and scrolls to
  each.

### udoc-editor

#### Added

- A Word document's edit mode has an Automation tab, after the Review tab,
  with a deck's commands. Template turns a plain document's `{{…}}` tags into
  binding places, and a template's binding places back into tags. Variable,
  Repeat, Condition and Choice make a binding place of the text selected or at
  the caret. Binding Markup, Data, Preview, Generate and Refresh work as they
  do for a deck. Generate downloads a `.docx`, and `generateToBytes` saves a
  Word template (`.dotx`, `.dotm`) as a document (`.docx`, `.docm`). Track
  Changes records no binding place edit, so these commands are off while it
  is on.

#### Fixed

- In a Word table's cell, clicking a content control that shows its
  placeholder text selects the placeholder, so typing fills the control, and
  a click at a control's edge puts the caret on the side clicked, as they do
  in the body.

### udoc-node

#### Changed

- `UDocSession.automation()` and `UDocSession.bindings()` read a Word
  document's automation part and bindings too. `bindings()` resolves with a
  `BindingReport<PresentationBindingEntry | WordprocessingBindingEntry>`.
  `WordprocessingBindingEntry` and `WordprocessingBindingPlaceRef` are
  exported.

### udoc-server

#### Changed

- `GET /documents/:id/automation` reads a Word document's automation and
  bindings, `POST /documents/:id/fill` fills a Word template or instance, and
  `POST /documents/:id/instances` fills a copy of a Word template, a `dotx`
  saved as a `docx`.

## [0.8.28] - 2026-12-01

Built on `@docmentis/udoc-wasm` 0.8.31.

### All packages

#### Fixed

- A Word table's cell merged down several rows keeps a line's height in each
  row it spans, as Word does, where a row only the merged cell stood in took
  no room: a one-column table so merged lost its text, and one cut across
  pages could lay out page after page.
- A cell merged down a Word table's header rows, which repeat atop each page,
  is drawn as tall as the rows it spans on every page, where its lines ran on
  past them, and a merge whose span runs past the table's last row ends at
  it.
- A Word table row cut across pages beside a floating picture or shape breaks
  where Word breaks it, the same however much of the document has been laid
  out, and one whose cell's text a float sends on whole to the next page no
  longer lays out page after page.

### udoc-viewer and udoc-editor

#### Added

- `goToRect(page, rect, options)` brings a rectangle on a page into view, as
  choosing a comment brings its annotation, keeping the zoom: by default the
  least scroll that shows it. Its `rect` is a `PageRect`, in the page's own
  space whatever turn it is shown at, as an annotation's `rect` and a search
  match's quads are, so a label's `rect` from `annotation:inserted` passes
  straight in.
- `enableTextSelection` and `setEnableTextSelection(enabled)` turn the user's
  text selection in view mode off and back on, as 0.7's
  `disableTextSelection` and `setTextSelectionEnabled` did: say while a
  host's own drawing over the page is on. Off, a drag over text selects
  nothing and no I-beam shows, while a click still follows a link, picks an
  annotation or runs a form field's action; a workbook's cells and a deck's
  shapes still select, as do the Annotate tab's text markups and
  `setSelection`. Turning it off drops a text selection the user made.
- `selectCells(ranges, { activeCell })` selects a workbook's cells by A1
  text, as typing them into Excel's Name Box does: `"Calculations!B3:D7"`,
  `"'Q1 Sales'!C:E"`, or a range naming no sheet for the sheet shown. It
  shows the sheet the cells are on and scrolls them into view, and rejects
  for a name no sheet has, a hidden sheet, or an address past the sheet. One
  range for now.
- `selectedRanges` and `activeCell` give a workbook's selection as A1 text,
  each naming its sheet; a block reads grown over the merged cells it meets,
  as Excel's selection does.
- `"selection:changed"` now says what changed: `selection`, the selection by
  ids as `selection()` reads it; a workbook's `ranges` and `activeCell` as A1
  text; and `dragging`, `true` while a drag is still choosing the selection
  and `false` once it is released, so a host can act when the user has
  finished.
- `GridRangeAddress` and `GridCellAddress` name the A1 text these take and
  give.
- `getCellContent(range)` reads a workbook's cells by A1 text, row by row,
  each a `GridCellContentPlain`: its value as a plain value, its text as the
  cell displays it, and its formula as the formula bar shows it. A hidden
  sheet reads too; whole columns or rows read as far as a cell is used, and a
  read of more than a million cells rejects.
- `getCellRects(range)` gives where a workbook's cells stand on the sheet
  shown, for an overlay to draw over them: the range grown over the merged
  cells it meets, and its rectangles in page points, as `setOverlay` and
  `goToRect` take them — one in Normal view, one per printed page in Page
  Layout view.
- `SheetInfo.kind` says whether a sheet is a `"worksheet"` or a
  `"chartsheet"`, a chart with no cells; like `color`, it is `undefined`
  until the sheet has loaded, and `"sheets:changed"` fires as it becomes
  known.
- `getPageText(page)` reads a PDF page's text as search reads it, its lines
  in reading order joined by `"\n"`, as 0.7's did, and
  `getPageTextQuads(page, start, end)` the highlight of a range of it, its
  offsets as `indexOf` counts them: quads in page points, a highlight
  annotation's `quadPoints` as they are. Together they find and mark a
  quotation with nothing showing but the mark. Other document types reject,
  `unsupported`, for now.
- `find(query, options)` searches as `search` does, out of sight: it resolves
  with every match and shows none, moves nothing and leaves a search standing
  as it was.
- `setPageSubset(pages)`, and `open`'s `pageSubset` option, show only
  some of a document's pages: any set of 0-based indices, a range being one,
  or every page again with `null`; `pageSubset` reads it. A page left out
  stays in the document, `pageCount` and every page index and event its own,
  so indices stored against the whole document need no offset, and a save or
  download keeps it. But nothing shows or reaches it: the view and thumbnails
  stack the pages shown, search and the view controls pass it by, print
  prints the pages shown, and `goToPage`, `goToRect`, `renderPage`,
  `exportPageToBytes` and `getPageText` reject for it. A PDF, an image and a
  deck take a subset; a workbook and a Word document reject, `unsupported`.

#### Changed

- `goToPage` on a Word document whose pages are still being laid out, as
  just after it opens, goes to the page asked for, laying the pages out up to
  it, where it stopped at the last page laid out so far; a page past the
  document's end goes to its last page.
- A workbook's selection in `UDocSelection`, as `selection()` and
  `"selection:changed"` give it and `setSelection` takes it, is held as Excel
  holds it, one shape for every selection of cells: `spreadsheet.cells` holds
  its `sheet`, `ranges`, `activeRange`, `activeCell` and the `entry` typed
  into it, where it held an `anchor` and a `focus`, and `columns`, `rows`,
  `all` and `entry` stood apart. A host that built the old shape selects by
  A1 text with `selectCells` instead.

#### Fixed

- Going to a page or a place while a document's later pages are still being
  laid out, just after it opens, by `goToPage`, a link, an outline item or a
  search result, stays there, where in a document whose pages differ in size
  the view could go back to where it was, often its first page.
- Going to a place while zoomed in past the pages' width lands there across
  the page too when the view is scrolled, resized or laid out again before it
  shows, where it went back to the side it was scrolled to.
- `setOverlay` with another source under an id already set replaces the
  overlay's elements at once, where those on screen stayed as the old
  source made them until their page scrolled away.
- An annotation drawn with the Annotate tab's tools, and a reply to a
  comment, gets a name (`/NM`) of its own, as one `addPageAnnotation` adds
  without a name does, so `patchPageAnnotation` and the other page-annotation
  calls find it. It had none, so a call naming `null` found the first
  annotation on the page without a name, not the one drawn.
- A tap on a touch screen, or a click with no pause after the pointer
  reached the spot, as browser automation sends one, does what a click does
  there: on a PDF form field's widget it opens the field's input or toggles
  its check box, and in edit mode on text it drops a caret. It acted as if it
  had landed on nothing, because the canvas knew what was under the pointer
  only once a hover had asked the engine; such a press now waits for the
  engine's answer.
- A PDF link or outline item to another page that names only the page, no
  place on it, goes to that page, where the view stayed where it was.
- In spread mode at a fit zoom, going to a page of another size, a large
  drawing after an A4 page say, fits the spread it shows, where it kept the
  zoom the spread before needed and overflowed the view.
- In a document of mixed page widths, zoomed in so its widest pages overflow
  the view, going to a narrower page brings it into view across, where the
  view could stay scrolled to the side and show none of it. The page shown
  stays in view across, too, as wider pages are laid out after the document
  opens, and when a scroll comes as a jump lands, where it slid off to the
  side.

### udoc-editor

#### Fixed

- Editing a long Word document is much faster: typing in a table cell,
  inserting and deleting a table's rows and columns, accepting or rejecting
  tracked changes over many paragraphs, pasting many paragraphs, and undo,
  which took a quarter of a second in an ordinary document and many seconds
  in one of a thousand pages.
- Merging, unmerging or deleting a Word table's cells or rows draws the table
  as opening it afresh would: the text of the cells a merge covers no longer
  shows under the merged cell, and a merge in a table cut across pages, or in
  its header rows, keeps no box it no longer has.
- A content control or a binding place around whole paragraphs, pasted just
  before a table or another such block, or made by Template from `{{…}}` tags
  just before one, leaves no empty paragraph after it; nor does accepting a
  tracked replacement that ends one.

## [0.8.27] - 2026-11-30

Built on `@docmentis/udoc-wasm` 0.8.30.

### All packages

#### Added

- Filling a deck's template writes the runs of slides a repeat, a condition
  or a choice binds: a run's slides once for each item, while the condition
  holds, or for the option its value picks, else its otherwise, their text,
  shapes and notes filled for the item they're written for. An instance
  keeps the slides it was filled from, in its PPTX too, so filling it again
  writes them anew, even after PowerPoint has saved it or added, deleted or
  moved its slides, and a run its data left empty stays where it stood.

#### Fixed

- A Word paragraph that keeps with the next sends only its last line on to
  the next page with what follows, with the lines its own keeps ask for, as
  Word does, where it went on whole and could leave a page empty.
- A Word table row that keeps with the next goes on to the next page whole
  where it doesn't fit, as Word does, where it was split at the page's foot,
  and a table of header rows alone that keeps with what follows goes on
  with it.
- A Word document whose rows or paragraphs keep with a block that never fits
  under them, or carry a floating picture or shape grown past them, no
  longer lays them out page after page, each page left empty.

### udoc-viewer and udoc-editor

#### Added

- The slide commands `bindSlides`, `rebindSlides` and `unbindSlides` bind a
  run of a template's slides, bind it otherwise and take its binding off,
  and `addSlideBindingOption`, `addSlideBindingOtherwise`,
  `removeSlideBindingOption` and `removeSlideBindingOtherwise` add and take
  out a choice of slides' parts. `createSlide`, `insertSlides`,
  `duplicateSlides` and `reorderSlides` take a `bindingLevel`, a
  `SlideBindingLevel`, naming the runs of slides they land in.
- Slides added to a template land in the runs of slides likeliest meant: a
  new slide in those of the slide before it, a duplicate beside its
  original, and slides moved or pasted in those both sides share. A copy
  takes along only the runs it holds every slide of, deleting or moving
  slides keeps an empty run where it stood, in the same undo step, and a
  section can't start inside a run.

#### Changed

- A click on a deck's slide where no shape is selects the slide, as a click
  on its thumbnail does, where it cleared the selection.

#### Fixed

- Going to a page just after a document opens, by `goToPage` or a PDF's
  link or bookmark, lands on it, where a page shorter than the view, such as
  a landscape page among portrait ones or any page zoomed out, ended pages
  before it.

### udoc-editor

#### Added

- Dragging an object's rotation grip shows the angle it turns the object to
  beside the pointer, in degrees clockwise as PowerPoint gives a shape's
  rotation, and the angle it snaps to with Shift.
- In a deck's template, Repeat, Condition and Choice bind the slides
  selected in the thumbnails as a run of whole slides: a slide for each
  item, slides kept on a condition, or one of several runs of slides. The
  thumbnails bracket each such run, and its label opens the popover that
  binds it otherwise or takes it off; a repeat over slides asks for no
  separators, as nothing stands between two slides.
- In an instance whose binding markup shows, the thumbnails mark a run of
  slides that its data left empty, such as a condition that is false, with
  a dashed line across the gap where its slides would be written, and its
  label outlined.
- The thumbnails and the canvas draw each run of slides alike: brackets
  around the cards, or the slides, it holds, a run around another 5px
  further out on every side, and its binding bar on its bracket's top-left
  corner, stacked over those inside it, its bracket reaching up to it, which
  opens the run's popover. On the canvas a bracket spans every slide it
  holds that shows, and the bars show for the current slide; the thumbnails
  open room between the cards for theirs.
- A choice of slides' popover lists its options and its otherwise, as a
  choice in text's does: picking one goes to its slides, and Add option, Add
  otherwise and each row's bin add and take out runs of slides, each one
  undo step.
- A drag of slides in the thumbnails lands them in the runs of slides its
  drop line shows: the line indents for each run it lands them inside, the
  pointer's distance from the strip's left edge picks how deep, and its side
  of the line picks the run above or below.
- A view of one slide at a time closes each run's bracket on the canvas
  around the slide it shows, ticked at both ends.

#### Changed

- A binding bar, in text and on runs of slides, on the canvas and in the
  thumbnails, stands over its bracket's top-left tick and takes its
  bracket's colour, the stronger one where the bracket stands out. A text
  bar stacked off its binding place is joined to it by a line down the
  bracket's edge, and only the bar of the binding place the caret is in is
  bold.

#### Fixed

- After an edit in a Word document whose tracked deletions don't show, a
  word that now fits on the line above moves up to it, where a hidden
  deletion's space kept it below.

### udoc-node

#### Added

- `UDocSession.execute` takes the slide commands as the editor's `execute`
  does (see above).
- `UDocSession.bindings()` lists each run of slides bound, its place a
  `PresentationBindingPlaceRef` of `slides`, with its `slideCount`, 0 for a
  run an instance's data left empty, and resolves its slides' bindings in
  its scope.

#### Removed

- `UDocNodeOptions.wrapper`. A `UDocNode` always reports itself as udoc-node
  to the docMentis service; only the docMentis packages built on it,
  udoc-server and udoc-cli, report their own names.

### udoc-server

#### Added

- `GET /documents/:id/automation`'s `bindings` lists runs of slides, as
  `UDocSession.bindings()` does.

#### Changed

- `createUDocServer` opens documents on an engine of its own, which reports
  udoc-server as the component running it, so its options are
  `UDocNodeOptions`, as `UDocNode.create` takes them — `license`, `domain`,
  the fonts and the rest — with its own, in place of `udoc`, a `UDocNode` the
  embedder built.

## [0.8.26] - 2026-11-29

Built on `@docmentis/udoc-wasm` 0.8.29.

### All packages

#### Fixed

- Text in a line of exact height in a Word document sits where Word puts it,
  its baseline four fifths of the way down the line whatever its font, and so
  does a picture alone in such a line, which sat on the line's foot.
- A Word table starts a new page before a row only where the first paragraph
  of the row's first cell asks for one, as Word does, where any paragraph in a
  cell asking for a page cut its row there.
- A table row whose first paragraph keeps with the next goes on to the next
  page with the row after it, as in Word, and a table's last row that keeps
  with the next goes on with what follows the table.
- A floating picture or shape whose own wrap pushes its paragraph onto the
  next page goes on with it, as Word does, where it stayed behind and the text
  it left wrapped around nothing.

### udoc-viewer and udoc-editor

#### Added

- A dragged object, shape or annotation snaps to the sides and centre lines
  of its page and of the objects around it, with a guide on each line it lines
  up with. Shift holds the drag to one axis, and Alt drags it freely. The
  `--udoc-canvas-snap-guide` variable colors the guides.
- The text command `reorderBindingOption` moves a choice's option before the
  one `before` names, or to the end of its options. It can't be recorded as a
  tracked change.
- A command the document can't take as it stands, such as a `wrapSpans` that
  covers only part of a content control, rejects with a `UDocError` of the new
  code `refused`, and leaves the document as it was.

#### Changed

- The Present tab's From Beginning and From Current Slide (a PDF's From
  Current Page) are one Present dropdown.
- The text commands `replaceMarkup`, `addBindingOption`,
  `addBindingOtherwise`, `removeBindingOption` and `removeBindingOtherwise`
  are gone. `setMarkup` sets a container's payload under its own id;
  `insertBindingOption` puts an option or an otherwise into a choice, under
  the id it carries, before the option it names or else before the otherwise;
  `deleteBindingOption` takes one out; and `bind` and `unbind` make and
  dissolve a binding place.
- The selection edits `addBindingOption`, `addBindingOtherwise`,
  `removeBindingOption` and `removeBindingOtherwise` are
  `insertBindingOption`, `insertBindingOtherwise`, `deleteBindingOption` and
  `deleteBindingOtherwise`, named as the text commands they issue, and so are
  the selection capabilities that allow them.
- `unbind` of a choice keeps the option or otherwise it shows and deletes the
  rest, where it kept every option's content.
- `rebind` and `rebindOption` keep the binding place's or the option's
  `TextBindingId`.
- With Track Changes on, making a binding place, unbinding one, adding or
  taking out a choice's option or otherwise, and deleting a drawing picked
  whole are recorded as tracked changes. A rebind is not.
- What is typed or pasted over a selection lands right after the last
  character it replaces, in the container around that character: over text
  running into a content control or a binding place, it lands inside it.
- A comment place's `range` in a slide's text, and a document's
  `insertComment` command's, is a range of `TextStoryPointer`s, each end
  naming the markup its comment mark goes in.
- The text commands `insertCommentRange`, `insertCommentRangeStart` and
  `insertCommentRangeEnd` take `TextStoryPointer`s where they took offsets,
  each naming the markup its comment mark goes in, and so do `moveDrawing`'s
  and `moveDrawingAnchor`'s `to`, naming the markup the drawing lands in.
- A PDF's `StructureContent` names its marked sequence by an `id`, a
  `StructureContentId`, where it carried the sequence's `mcid`.

#### Removed

- `OverlayManager`, the class that draws the overlays. `setOverlay` and
  `removeOverlay` add and remove them, with the `OverlaySource`,
  `OverlayFrame`, `OverlayItem` and `OverlayOptions` types, as before.
- The types `DocumentLayout`, `Viewport`, `Size` and `ViewLength`, which no
  call takes or returns.

### udoc-editor

#### Changed

- Text typed into a paragraph whose text was all deleted takes the formatting
  of the text the delete took, as in PowerPoint.

#### Removed

- `pageActions` and `pageInserts`, edit mode's page controls, with
  `PageActionsCallbacks`, `PageInsertsOptions` and `PageSizeInfo`, and
  `createI18n`, `I18n` and `MessageKey`, which served them. The
  `showPageControls` option shows the controls, and `removeOverlay` takes
  them away; `Messages` still keys the `translations` option.

#### Fixed

- A workbook's New Sheet button, beside its sheet tabs, adds a tab for the
  sheet it inserts and shows that sheet. The sheet went in, but no tab showed
  it until an undo.
- A sheet deleted, by an edit, an undo or a co-editor, takes its tab with it,
  where it left a tab with no name.
- Typing, deleting and replacing text in a long Word document are faster.
- An edit, an undo or a co-editor's change to a Word document lays out its
  footnotes, tables and tracked changes, and the text around its floating
  pictures and shapes, as opening the document afresh would.
- Undoing a delete in a Word document brings back its footnote references,
  fields, equations, bookmarks and moved-text marks, where they came back as
  blank characters; a paragraph it brings back before a table lays out above
  the table, and undoing a delete beside a break no longer fails.
- The caret in a Word table row that runs across pages shows in its line,
  where on any page but the row's last it drew as an empty box.
- Backspace at the start of a PDF paragraph after an empty one joins the two,
  where the text stayed on its own line and nothing seemed to happen.
- Two people editing a PDF's text at once each keep their new paragraphs: one
  person's no longer drop the other's out of the document's tags, and two they
  add no longer run together as one paragraph.

### udoc-node

#### Added

- A command the document can't take as it stands rejects with a `UDocError`
  of the new code `refused`, as the editor's does.

#### Changed

- The text commands, the binding edits, Track Changes and comment places
  change as the editor's do (see above).

### udoc-server

#### Added

- A command the document can't take as it stands answers `409 refused`, and
  leaves the document as it was.

## [0.8.25] - 2026-11-23

Built on `@docmentis/udoc-wasm` 0.8.28.

### All packages

#### Fixed

- An empty content control in a Word document shows its prompt greyed, as
  Word does — the prompt the document gives it, or Word's own for its kind —
  where it showed nothing, and one within a paragraph is kept, where opening
  the document dropped it. Text, HTML and Markdown exports write the prompt
  in its place.

### udoc-viewer and udoc-editor

#### Changed

- `execute` resolves with what its command did, a `UDocOutcome`, now
  exported: what it inserted, deleted, reordered or changed, and the ids it
  minted — a new slide's, say — or `undefined` where it found nothing to act
  on.
- `execute` leaves the selection where it was: it no longer selects a PDF's
  inserted objects and annotations.
- A `groupShapes` command no longer names its `group`, nor an `addShapeText`
  its `story`: the engine makes the group and the text body, so it mints
  their ids.
- The commands `insertPage`, `insertSlide` and `insertSlideSection` are
  `createPage`, `createSlide` and `createSlideSection`, and a worksheet's
  `insertRows` and `insertColumns` are `createRows` and `createColumns`, each
  taking a `count`. A worksheet's `deleteRows` and `deleteColumns` no longer
  carry a `refill`: the engine makes it.
- The paste commands are gone, a paste being an insert: a `replaceText`
  pastes text and an `insertShapes` shapes, and a table's `pasteCells` is
  `replaceCells`, which writes over the cells there rather than inserting
  them.
- A command's `revision`, for Track Changes, holds only its `author` and
  `date`: the engine makes the records, so it mints their ids.
- A text selection's `anchor` and `focus`, and the ends of a `replaceText`'s,
  a `wrapSpans`' or a `wrapBlocks`' `range`, are pointers,
  `{ offset, markup? }`, where they were offsets: where markup begins or ends
  at the offset, `markup` names the innermost the position is in. A text
  selection no longer names a `bindingPlace`, nor do `wrapSpans` and
  `wrapBlocks` take an `around`.
- `setShapeBinding` takes a condition alone, `{ condition }`, the one binding
  a shape holds.
- The workbook command `insertWorksheet` is `createWorksheet`: it makes the
  sheet it puts in, as `createPage` and `createSlide` do.
- A binding choice holds its options and an optional otherwise, each a
  binding but neither a binding place of its own. A `Binding` is one of
  `variable`, `repeat`, `condition`, `choice`, `option` and `otherwise`: an
  option is `{ option: { values: [...] } }`, a `BindingOption`, and the
  otherwise `{ otherwise: {} }`, a `BindingOtherwise`. A `bind` edit by
  either is declined: the `addBindingOption` edit, carrying a
  `BindingOption`, and the new `addBindingOtherwise` add one to a choice,
  `removeBindingOption` and the new `removeBindingOtherwise` take one out,
  and the new `rebindOption` keeps an option for other values, each naming
  the choice, the option or the otherwise by its `TextBindingId`. `rebind`
  keeps a binding place's kind.
- `bindingChoice` and `BindingChoice` are gone. A choice's entry in a deck's
  binding report lists its `options`, each by a `PresentationBindingOptionRef`
  and its `binding`, and names its `otherwise`. A `BindingGeometry` takes the
  option and otherwise refs as its second and third type arguments, and a
  choice's `shown` is `{ option }`, with its `binding`, or `{ otherwise }`;
  `showBindingOption`
  takes a `PresentationBindingOptionRef`, and the new `showBindingOtherwise` a
  `PresentationBindingOtherwiseRef`.
- An instance's choice holds only what its fill picked, the option or the
  otherwise, so its report entry lists that one.
- In a template, an option's or an otherwise's binding popover has no Remove:
  each goes with its choice, or by the bin on its row in the choice's list.

#### Fixed

- With a license, `hideAttribution` leaves no docMentis mark anywhere: the
  loading overlay shows without the wordmark, and no link to docmentis.com
  stays in the corner where the decal was.
- The thumbnails no longer jitter, redrawn over and over, where a browser's
  scrollbar takes room, as Chrome's and Edge's do on Windows, and the strip
  comes out about as tall as the panel.
- A drag selecting text keeps to the text it started in: a shape lying over
  that text, a floating drawing over a Word document's body, or the pointer
  past a shape's edge no longer collapses the selection to the caret.

### udoc-editor

#### Changed

- A content control within a paragraph of a Word document stops the caret at
  its edges, as a deck's binding places do, the arrows stepping it in and
  out. A click in a control showing its placeholder selects all of it, what's
  typed or pasted there takes its place, and Backspace and Delete leave it as
  it is, as in Word. A control an edit empties shows its prompt greyed, and
  saves as Word saves an emptied one.
- With Track Changes on, text pasted over a selection lands after the text it
  marks deleted, as typed text does.

#### Fixed

- Typing and Enter in a long Word document are much faster.
- Editing a Word document lays its pages out as opening it afresh would:
  floating pictures and shapes above the edit stay where they stand, and text
  no longer runs under a floating one, or around one deleted.
- Keep with Next moves a paragraph as soon as it's set, and a paragraph it
  moved down comes back once the one below no longer takes it along. A table
  an edit pushes past the last page goes on to a new page, where it overran
  the page, and deleting into a line's first word pulls the word up.
- Enter at the end of the paragraph above a table in a Word document keeps
  the table, where it vanished and a bar drew at the top of the page.
- A floating drawing dragged in a Word document anchors to the text it's
  dropped on, where over another floating drawing it took that one's anchor,
  and, moved a little, kept its own.
- With Track Changes on, a table inserted right after text just typed is a
  change of its own, where accepting or rejecting the text took the table
  with it.
- A content control or a binding place pasted into the document it was
  copied from is one of its own, where it was taken for the original.
- Deleting a PDF's objects or annotations leaves nothing selected, where the
  selection still held what was deleted.

### udoc-node

#### Changed

- `UDocSession.execute` resolves with what its command did, a `UDocOutcome`,
  now exported, as the editor's `execute` does.
- `UDocSession.execute` takes the commands as changed for the viewer's and
  the editor's `execute`.
- `UDocSession.bindings()` gives a `BindingReport` in place of a
  `BindingCatalog`: its `entries`, each a `PresentationBindingEntry` —
  `place`, a binding place, named by a `PresentationBindingPlaceRef`, a
  binding place in a slide's text by its id and `TextBindingLevel` or a shape
  by its id; or `tag`, a tag in a plain deck's text, where it is — each
  holding what its kind has, where the catalog's `bindingPlaces` gave every
  field to each, most of them optional. `PresentationBindingPlaceRef` and
  `TextBindingLevel` are exported.

## [0.8.24] - 2026-11-18

Built on `@docmentis/udoc-wasm` 0.8.27.

### udoc-viewer and udoc-editor

#### Added

- A deck's View tab has Formatting Marks, as a word document's does: `¶` at
  each paragraph end, a dot in each space, an arrow in each tab and `↵` at
  each line break, in its slides' text and its notes, and Ctrl+Shift+8 shows
  or hides them. `setShowFormattingMarks` covers decks too.
- A PowerPoint deck offers a Data panel, `"data"` among the panels
  `openPanel` takes: for a template or an instance, every name its bindings
  make the data hold, as a tree that nests them as the data does — `funds` ›
  `name` — each object and array folding. Beside each name, in one column
  at every depth, is its data — a template's sample data, an instance's the
  data it was filled with: text, a choice picked from its values or written
  as another, a switch for a bool, and an array's items, added and removed.
  A name chosen selects the next binding place that binds it; where two or
  more do, their count follows the name, and in edit mode pointing at it
  outlines its binding places on the slides. Last come the bindings that are
  wrong, each with what is wrong with it; a plain deck shows a note.
  In its title bar, icon buttons named by their tooltips act on all of it,
  in edit mode. A template's sample data is kept in the template, one undo
  step per value: its Generate Sample Data gives it a value for each name it
  lacks, one undo step — text its path in title case (`customer.name` reads
  "Customer Name"), a choice its first option's value, a bool `true` and an
  array three items — Load JSON fills it from a file, and Clear empties it.
  An instance's changes wait in the panel for its Refresh: Load JSON fills
  them from a file, and Reset puts back the data it was last filled
  with. The `translations` keys under `data.`, and `rightPanel.data`, are
  new.

#### Changed

- What a word document's tracked changes show is its revision display, as
  the Review tab's Display for Review names it: the `revisionDisplay` option,
  `setRevisionDisplay`, the `revisionDisplay` getter, and
  `"revisionDisplay:changed"`, whose payload names them `display` and
  `previousDisplay`, with the types `RevisionDisplay` and
  `RevisionDisplayMode`. The earlier names still work and are deprecated:
  `revisionView`, `setRevisionView`, `"revisionView:changed"`, `RevisionView`
  and `RevisionViewMode`. The `translations` keys `command.revisionView` and
  `revisionView.*` are now `command.revisionDisplay` and `revisionDisplay.*`.

#### Fixed

- A page or column break selected on its own in a word document shows
  selected, where the selection vanished, and with formatting marks shown a
  selection over one covers its rule and leaves the paragraph mark after it
  apart, as Word selects them.

### udoc-editor

#### Added

- Copied slides paste after the slides selected, or the slide shown, and
  copied sections after the section selected, with their slides; copied PDF
  pages and an image's pages after the page selected or shown, and PDF
  annotations on top of the page. Each pasted nothing.
- Text pasted on a slide or an image with shapes or nothing selected lands in
  a text box of its own, and a table pasted there in a new table, where both
  pasted nothing.
- Text pasted over a block of cells in a table goes into its first cell, in
  place of that cell's text, where it pasted nothing.
- Shapes, a table or text pasted while a drawing is selected in a word
  document's text take its place, as Word pastes over a picture, where they
  pasted nothing.
- Cells, whole rows or columns, or a whole sheet copied in a workbook paste as
  cells, as Excel pastes them: their contents, their formats and the merges
  inside them, formulas with their references moved as far as the cells
  moved, and whole rows' heights and columns' widths. A block fills a
  selection that holds it a whole number of times. They pasted as text typed
  into one cell.
- Cut in a workbook marks the cells with a moving dashed border, and a paste
  of them moves them, as Excel does: the cells they leave are emptied, and
  formulas naming them follow them, also onto another sheet. Escape, a copy
  or an edit cancels the cut. Cut copied only.
- A PowerPoint deck's edit mode has an Automation tab, after the Shape tab.
  Picked, the tab stays open as the selection moves. Template turns a plain deck into a template, each `{{…}}` tag in its text
  becoming a binding place, and a template back into a plain deck, its binding
  places written back as tags. On a template, Variable, Repeat, Condition and
  Choice make a binding place of the selection — around the text or the
  paragraphs selected, or at the caret one holding nothing yet — and open
  its popover, where its path and the rest of its binding are typed: a
  variable's default, a repeat's item and separators, whether a condition
  shows when its value is false, an option's values. A choice is made with an
  option for `"a"` and an otherwise, and a variable made inside a repeat binds
  the item of the innermost repeat around it. Done applies what's typed, and Escape or
  a click outside leaves the binding as it was; the bin beside the popover's
  title, Remove, takes the binding place away and keeps its text. The popover
  opens above its bar where the window has no room below.
  A choice's slide shows one of its options, the first until its popover, or
  an option's, picks another, and the others take no room. The pick is the
  editor's and edits nothing: the deck opened again shows each choice's
  first. The popover adds and takes out options too, each one undo step:
  the bin on an option's row takes it out, all it holds with it, but a
  choice's last; Add option adds one, for the first letter no option has,
  before the otherwise, and Add otherwise, where the choice has none, adds
  one last. An option added is shown.
  A deck's binding places are drawn over its slides as brackets at their very
  edge, its binding markup: a [ and a ] around a binding place within a
  paragraph, a tall pair either side of one around whole paragraphs, and a
  choice's those of the option it shows. Where binding places begin or end
  together, the innermost's bracket is as tall as its line and each around it
  a step taller, all on the one edge. The binding place the caret is in has
  its brackets stronger. Each binding place the caret is in has a binding bar
  naming it, on top of its own opening bracket and opening its popover, the
  one the caret stands in marked; bars that would overlap stack up, each
  joined to its bracket by a line down from its corner. Where binding places
  end or begin, as after a variable's text or between a choice's options, the
  caret stands in one of them or out of them, as at a Word content control's
  edge: the arrows step it in and out before moving on, a click puts it in
  what it clicked after, and what is typed goes where it stands.
  `--udoc-canvas-binding-marker` colours the brackets and bars, and
  `--udoc-canvas-binding-marker-current` those of the binding place the caret
  is in.
  Condition makes whole shapes selected binding places too, a picture, a group
  or a table among them: such a shape has brackets either side of its box, and
  a binding bar while it, or a shape or text inside it, is selected. Filled,
  the shape shows where its condition holds and is hidden where it doesn't, as
  PowerPoint's Selection Pane hides one, so Refresh shows it again. The Data
  panel lists it with the binding places in text, and choosing it selects it.
  Binding Markup shows or hides the brackets and bars — a template's show
  until it's pressed, and an instance's once it is — and Data the Data
  panel.
  Preview shows the
  template filled with its sample data, as the Data panel shows it,
  read-only in place of it, from the slide shown, until it's turned off. A
  value the sample data lacks is filled as Generate fills it, made up
  nowhere but by the Data panel's Generate Sample Data. While the preview is
  shown, the ribbon shows the Automation tab alone, every command but
  Preview is disabled, the Data panel is read only, and the toolbar's
  Download and Print act on the preview.
  Generate opens a dialog with the data to fill the template with, as JSON —
  its sample data at first, or a file opened — and downloads a filled copy,
  "Deck (generated).pptx", an instance of the template. On an instance,
  Refresh opens the same dialog to fill it again where it is, one undo step,
  on the data its Data panel holds — as changed there, else as the instance
  was last filled with, which it keeps. The
  `translations` keys under `bindingPlace.` and `generate.`,
  `ribbon.automation`, and `command.template`, `command.insertVariable`,
  `command.insertRepeat`, `command.insertCondition`, `command.insertChoice`,
  `command.bindingMarkup`, `command.preview`, `command.generate` and
  `command.refresh`, are new.
- `UDocEditor.generateToBytes(data, options?)` fills a copy of the open
  template with `data` and resolves with the instance's bytes, the template
  left as it is: in the template's own format, a PowerPoint template's as a
  presentation, or in `options.format`. It rejects with `invalidRequest` for
  a document that isn't a template. `GenerateOptions`, `BindingData` and
  `BindingValue` are exported.
- A template opened with `openRemote` is filled by the udoc server keeping
  it, not in the browser: Preview shows a copy the server filled, deleted
  once the preview goes; Generate downloads one; and Refresh fills an
  instance where it is, an edit every editor of it gets. Each asks the server
  through its routes beside the package URL the document was opened from —
  `instances`, `fill`, and `DELETE /documents/:id` for a copy — so whatever
  guards that URL guards these too.
- Increase Font Size and Decrease Font Size, beside the size field in word
  documents, decks, workbooks and the text on images, step the selection to
  the next or previous size in the size field's list, which now lists more
  sizes. Text of several sizes steps each from its own, so its sizes stay
  apart, and a block of table cells and a workbook's cells step the same way.
  The `translations` keys `command.increaseFontSize` and
  `command.decreaseFontSize` are new.

#### Changed

- Right at the very end of a text steps once more, past its last paragraph
  mark, and what's typed there starts a paragraph of its own. A table cell's
  text goes on to the next cell, and a word document's section to the next
  section, as before.

#### Fixed

- A click on the line a page break ends lands before the break, as in Word,
  so what's typed there stays on that page, and End stops there too.
- Backspace and Delete at the edge of a content control around paragraphs in
  a word document leave the caret where it is, and an empty one stays, while
  Backspace at its start takes an empty paragraph before it. A selection
  holding a content control or a table whole deletes it whole, leaving one
  paragraph where the selection ran on into the paragraph after it; a content
  control ending the document is taken in by Shift+Right from its end,
  Ctrl+Shift+End and Select All.
- A paragraph break typed or pasted inside a content control within a
  paragraph lands as a line break, keeping the control whole.

- Increase Indent and Decrease Indent step a paragraph from the indent it
  shows, including one its style or the document gives it, where Increase
  left such a paragraph where it was. A bulleted paragraph on a slide whose
  bullets come from its layout steps a list level, as in PowerPoint, where it
  moved its margin.

### udoc-node

#### Added

- `UDocSession.execute(command)` runs an engine command on the document,
  an edit as an editor's is — `{ automation: { applyData: { data } } }`
  fills a template from `data` — and `UDocSession.automation()` and
  `UDocSession.bindings()` read a deck's automation part and what its slides
  bind. `UDocCommand`, `BindingData` and the automation types are exported.

### udoc-server

#### Added

- `POST /documents/:id/instances`, `{ data }`, fills a copy of a template —
  as it is now, or beneath `versions/:version` as it was then — and keeps it
  as a new document, `201 { id }`: an instance, its `v0` the filled deck, a
  `potx` template's saved as a `pptx`, the template left as it is.
- `POST /documents/:id/fill`, `{ data }`, fills a template or an instance
  where it is, as an edit that reaches every client editing it, and its
  log, before it answers; a branch's beneath `branches/:branch`.
- `GET /documents/:id/automation`, and a version's, answers
  `{ automation, bindings }`: whether the document is a template or an
  instance, its sample data or the data it was filled with, and what it
  binds.
- `instances` answers a document that isn't a template `422 notATemplate`,
  and `fill` one that is neither a template nor an instance
  `422 notAutomated`.

## [0.8.23] - 2026-11-16

Built on `@docmentis/udoc-wasm` 0.8.26.

### udoc-viewer and udoc-editor

#### Added

- Copy works on the slides, sections or pages selected in the thumbnails, on
  PDF annotations, and on a worksheet's whole rows, whole columns, whole sheet
  or objects.

#### Fixed

- Copied text keeps its line breaks when pasted into an app that takes the
  clipboard's HTML, where its lines ran together.
- Copy takes the text selected in a word document's header or footer, or in a
  PDF's free text annotation, where it copied nothing.
- Text copied from a word document with tracked changes pastes into another
  app as the document's view shows it, where it carried the text the view
  hides, such as what No Markup leaves out.

### udoc-editor

#### Added

- Whole rows, whole columns or a whole table selected in a table show a bar
  just outside it — at both ends of the rows, above and below the columns, on
  every side of the table — so they read apart from a block of cells.
- Cut takes out the slides, sections, pages or PDF annotations selected once
  they are copied, a section with its slides.
- A table or shapes paste at a caret in a word document's text, in the body, a
  table's cell or a text box: the table where Insert Table puts one, the shapes
  as one drawing in the line. With Track Changes on, both are marked inserted.
  Each pasted nothing.
- A table pasted at a caret in a slide's shape, or in a shape of an image's
  markup, lands on the page as a new table, centred, with the caret in its
  first cell, as Insert Table leaves one. It pasted nothing.
- An image's markup takes a paste: text at the caret, and shapes beside the
  ones selected, or on top of the page shown when nothing is. Markup selected
  on an image copies, to paste there or onto another image.

#### Changed

- Whole rows or columns copied from a table paste into a table as rows
  inserted above the selection, or columns left of it, with their heights or
  widths, where they wrote their cells over the cells there. With Track
  Changes on in a word document, pasted rows are marked inserted and columns
  don't paste, as Insert Columns doesn't.

#### Fixed

- Cut takes out the text selected, in a worksheet's cell being typed into
  too. In a slide's text box or table it deleted the whole box or table, and in
  a word document's body it left the text in place.
- Cut and Delete on what is selected in a table take out what was selected: a
  block of cells loses its text, whole rows or columns are deleted, and a whole
  table goes, where both deleted the whole table.
- Cut deletes nothing when the browser refuses its copy, or when the
  selection has changed before the copy lands.
- Delete in the canvas's context menu deletes the text selected, where it
  deleted the shape holding it or wasn't offered.
- A right-click on text selected in a table's cell keeps it selected, so Cut
  and Copy act on it, where the selection collapsed to a caret.
- Text pasted from another app into a worksheet goes into the cell being typed
  into, or begins an entry in the selected cell, where it was dropped.
- A copy pastes as its text into a document of another kind, as a PDF's text
  into a slide, and what is copied in a worksheet pastes into one as text,
  where neither pasted anything.
- Copy takes the text selected in a PDF's text box being edited, where it
  copied nothing.
- Text copied from a word document with a picture in its line pastes, where
  the paste failed.

## [0.8.22] - 2026-11-15

Built on `@docmentis/udoc-wasm` 0.8.25.

### All packages

#### Added

- A picture placed in a worksheet's cell, with Excel's Place in Cell or its
  IMAGE function, draws in the cell, fitted to it and set by the cell's
  alignment, where the cell showed `#VALUE!`.

#### Fixed

- A worksheet cell's turned text draws as Excel draws it: text at an angle
  leans the cell's fill and borders with it, text turned a quarter wraps along
  the column, and stacked text stands a letter a line. Each drew across the
  cell. A row fitted to such text fits it as Excel's does.
- A worksheet cell's text follows its reading order: right to left where
  Excel sets it so, or where it starts in Hebrew or Arabic, and General
  alignment stands such text at the cell's right, as Excel does. It read left
  to right from the cell's left.
- A PDF saved as a package leaves out what only its deleted pages used, so
  every collaborator, and the server, saves the same package. A session that
  had shown a page before another deleted it saved what the page used too.

### udoc-viewer and udoc-editor

#### Changed

- Search and Comments are buttons on the toolbar's right, where they were
  items in its menu, and each shows pressed while its panel is open. The menu
  no longer has Revisions, which a word document's Review tab opens. Its
  `translations` key, `toolbar.revisions`, is gone.
- Comments, the comment button over a selected annotation and a comment's
  marker on the page show Material's comment symbol, a speech bubble with
  lines, where they showed an empty one.
- The View tab shows Material's display settings symbol, a screen with
  sliders, where it showed an eye, which is udoc-editor's View mode's.
- The Present tab's Set Up Presentation shows its icon alone, a screen with
  a play button and a gear, named by its tooltip, where it showed two screens
  with its name beside them.

#### Fixed

- A font registered by a relative URL, with `registerFonts` or the `fonts`
  option, loads: its URL is resolved against the page, as a link's is. It was
  resolved against the render worker's address, where it couldn't be fetched.
- A page at an IPv6 address, such as `http://[::1]`, opens documents, where
  every open was refused for the page's address.
- A collaborator who fell behind as the server cut a document's edit log
  catches up, where they couldn't when they held an unsent edit to a page
  someone else had first edited since the cut.

### udoc-editor

#### Added

- A picture or shape in a Word document moves when dragged, as in Word. One
  in the line goes to the place in the text where it is dropped, with a caret
  showing where it will land. A floating one follows the pointer, and its
  anchor goes to the paragraph its top edge is dropped in, unless the anchor
  is locked.
- A picture, shape or chart over a worksheet's cells is selected when
  clicked, instead of the cell under it, and Shift-click adds or removes
  others, as on a slide. Clicking a cell selects cells again.
- The Cell tab sets every alignment Excel sets on a worksheet's cells. It
  adds Excel's Orientation menu and its Increase and Decrease Indent buttons,
  which step each selected cell's own indent and set its alignment as Excel
  does. Format Cell Alignment, at the foot of the Alignment and Orientation
  menus, opens a dialog with the rest: General, Fill, Justify, Center Across
  Selection and Distributed across; Justify and Distributed down; the indent;
  Justify distributed; Shrink to fit; the text direction; and the angle in
  degrees or stacked. Choosing an alignment the active cell already has turns
  it off, as a second press of Excel's buttons does. The `translations` keys
  under `cellAlignment.`, and `cell.orientation`,
  `cell.angleCounterclockwise`, `cell.angleClockwise`, `cell.verticalText`,
  `cell.rotateTextUp`, `cell.rotateTextDown` and `cell.formatAlignment`, are
  new.
- A picture over a worksheet's cells keeps to its Properties in Excel as rows
  and columns are inserted, deleted and resized: one set to move but not size
  with cells keeps its size, and one set to do neither keeps its size and
  place, and each is saved where it stands. One that moves and sizes with
  cells is deleted once every row or every column under it is, and undo
  brings it back.

#### Changed

- A workbook's Cell tab is split in two. A new Text tab holds the font, size,
  Bold, Italic, Underline, Strikethrough and Text Color, then the alignment,
  in Excel's pairs: Horizontal Alignment with the indent steps, then Vertical
  Alignment, Orientation and Wrap Text. The Cell tab keeps Fill, Border Color,
  Border, Merge & Center, the number format and decimals, Clear Formats and
  New Comment. Selecting cells opens the Cell tab; once picked, the Text tab
  stays open as the selection moves.
- The Alignment dropdown is two, Horizontal Alignment (Left, Center, Right,
  and Format Cell Alignment) and Vertical Alignment (Top, Middle, Bottom),
  each showing the active cell's alignment. The `translations` key
  `cell.alignment` is gone; `cell.horizontalAlignment` and
  `cell.verticalAlignment` are new.
- New Page on a PDF's Page tab, and New Slide and Layout on a deck's Slide
  tab, show their names beside their icons, as PowerPoint's New Slide and
  Layout do. Insert Page is named New Page, there and in the page thumbnails'
  menu, and Change Layout is named Layout, its picker still headed Change
  Layout. The `translations` key `thumbnails.insertPage` is now
  `thumbnails.newPage`, and `command.layout` is new.
- An empty placeholder's dashed outline, the box you're typing in and a
  collaborator's selection use the same dash. Where they outline the same
  shape, their dashes line up and the one on top covers the rest, instead of
  mixing into a broken pattern. A collaborator's selection is dashed in their
  colour, no longer dotted.

#### Fixed

- New Slide shows the slide it adds, as PowerPoint does, instead of staying
  on the slide it was pressed on.
- The text caret hides when the document loses the keyboard, to a field or
  menu outside it or to another window, and shows again when typing returns
  to the document. It used to keep blinking where typing no longer went.
- The font picker shows a font registered by URL in its own typeface, as it
  does a Google font. It showed the name in the browser's default font, or in
  an installed font of the same name.
- A chart in a worksheet redraws when a cell it plots changes, by an edit, a
  recalculation, an undo or a collaborator, and is saved with the new values,
  where it kept the values the file was saved with. A chart saved after a
  sheet it reads is renamed names the sheet by its new name, where it kept the
  old one.

### udoc-server

#### Fixed

- A branch merges onto a page both branches first edited after their logs
  were cut, where the merge failed.

## [0.8.21] - 2026-11-13

Built on `@docmentis/udoc-wasm` 0.8.24.

### All packages

#### Fixed

- Text a PDF both fills and outlines, as Word's PDFs draw bold, is outlined
  at the width the PDF sets, where small text came out heavy, its letters
  filled in.
- A picture turned on its side in a line of a Word document takes the room
  of its turned shape in the line, as Word lays it out.

### udoc-viewer and udoc-editor

#### Added

- `--udoc-formula-bar-background` sets the fill of a spreadsheet's formula
  bar, which `--udoc-status-bar-background` set before.
- `saveToBytes`, `requestRemoteCopy`, `saveToPackage` and `download` take
  their options as an object: `SaveOptions`, `SavePackageOptions` and
  `DownloadOptions`. `saveToBytes` and `requestRemoteCopy` take the same
  `SaveOptions`, so the server saves a copy as any format `saveToBytes`
  saves to. Without a `format`, both save as the document's source format.
  `SaveOptions.delimiter` sets the character a CSV's fields are split by
  when it is saved. The earlier forms still work and are deprecated:
  `saveToBytes(format, strategy)`, `requestRemoteCopy(strategy)`,
  `saveToPackage(version)` and `download(filename)`.
- A slide show can cover the browser window. Set Up Presentation's Show in
  chooses Fullscreen, Browser Window or In Place, in place of its Fullscreen
  switch: Browser Window covers the browser window, over everything on the
  page, or the iframe the page is in; In Place covers the viewer or the
  editor, as a show with Fullscreen off did. `startSlideShow` takes its
  options as an object, `SlideShowOptions`: `slide`, the slide it starts
  from; `fill`, `"screen"`, `"window"` or `"container"`; and `presenterView`,
  which opens the presenter view. `fill` and `presenterView` left out play as
  Set Up Presentation has it. The earlier `startSlideShow(slide)` still works
  and is deprecated. The `translations` keys `slideShowSetup.showIn`,
  `slideShowSetup.browserWindow` and `slideShowSetup.inPlace` are new.
- `SlideShowOptions.noExit` keeps the user from ending a slide show from its
  own screen: Escape, and a click or a key past the last slide, do nothing.
  A show that filled the screen covers the browser window once the user
  leaves the full screen. The presenter view and `endSlideShow()` still end
  it.
- A Word document's Review tab steps through its tracked changes: Next and
  Previous select the change after the selection or before it, round past
  either end, and bring it into view. In Simple Markup they pass by a
  deletion it hides; from No Markup or Original they turn to All Markup
  first, as Word's do.
- A Word document's tracked changes are listed in the right panel's
  Revisions tab, opened by Revisions on the Review tab or in the toolbar's
  menu: a card per change under the page it is on, as the Comments tab's,
  with its kind, author, date and text, those the selection touches marked
  and joined by a line to the start of its text. Choosing a
  card selects its change, and choosing the selected card again clears the
  selection. `showRevisionsPanel: false` hides the tab, and
  `showRevisionTether: false` the line. The
  `translations` keys `rightPanel.revisions`, `toolbar.revisions`, those
  under `revisions.`, `command.previousRevisionGroup` and
  `command.nextRevisionGroup` are new.
- In udoc-editor, the Review tab's Accept and Reject are split buttons.
  Pressed, each settles the change the selection touches and selects the
  next, as Word's Accept and Move to Next does; its menu settles that change
  alone, every change the view shows, or every change. Each settle is one
  undo step, and each card of the Revisions tab offers both on its change.
- udoc-editor has a review mode, beside view and edit mode, which records
  each edit to a Word document as a tracked change under the name
  `setUserInfo` gives, or "Author" without one. An edit that can't be
  recorded, such as moving a picture or merging cells, isn't offered. Review
  mode opens on the Review tab. Only a
  Word document opens in review mode: another opens in edit mode where
  `allowedModes` has it, else in view mode. `EditorMode` takes `"review"`,
  and the `translations` key `mode.review` is new.
- The text caret moves by word, by paragraph, and to the start or end of the
  text it is in: on a Mac, Option with an arrow steps by word or paragraph,
  and Cmd with an arrow goes to the line's or the text's start or end;
  elsewhere, Ctrl with an arrow steps by word or paragraph, and Ctrl with
  Home or End goes to the text's start or end. Shift extends the selection,
  and every move follows the text's order, right to left included.
- In udoc-editor, the arrow keys reach all of a Word document's text, as
  Word's do: they go on into a table, from each cell to the next and out the
  other side, and from one section into the next. A selection Shift extends
  stays in its section.

#### Changed

- The toolbar's More menu draws a divider between the panels it opens,
  Search and Comments, and its other actions.

- A spreadsheet's formula bar draws its Name Box and contents as the other
  fields are drawn: outlined, with no fill of their own. The contents field's
  border darkens under the pointer, takes your primary color on focus, and
  the error color while a refused entry is shown. The page and zoom fields
  take your primary color on focus too, where they darkened.

- A Word, Excel or PowerPoint document's comments are written as a PDF's are,
  wherever the user may annotate: in the viewer, and in the editor's view mode
  as in its edit mode, the Comments panel replies to, edits, resolves, reopens
  and deletes them, and its New Comment opens a thread. A Word document's
  Review tab has New Comment in view mode too, and undo and redo show
  wherever comments may be written. `enableAnnotation: false` leaves them to
  be read, as it does a PDF's, and takes New Comment away.

- A PowerPoint document in view mode selects as edit mode does: a press on a
  shape's text places the caret or selects text within that shape, a press
  on another shape picks it, and a drag from the bare slide picks the shapes
  it sweeps. Nothing picked moves or resizes. Text is no longer selected from
  one shape into the next. New Comment opens a thread on the selected text or
  shape, as in edit mode.

- New Comment opens a thread on text selected in a Word document in view
  mode, including text that runs from one section into the next. A comment on
  text that spans sections, made here or in Word, is highlighted through each
  section.

- udoc-editor's mode switch shows the current mode's icon, named in its
  tooltip, where it showed the mode's name, so the tabs beside it stay put
  as the mode changes. Its menu says what each mode is for under its name.
  The `translations` keys `modeSwitch.current`, `mode.viewDescription`,
  `mode.editDescription` and `mode.reviewDescription` are new.

- On a Word document's Review tab, Show Markup is now Markup Options, an
  icon, and New Comment is named beside its icon.

- The line from the current search match to its result in the Search tab
  starts at the top-left corner of the match, as a tracked change's line
  does. The search, comment and tracked change lines show as long as any of
  what they start from is in view, starting at the view's edge where it is
  cut off, as at the top of the view.

- A Word document with tracked changes opens in Simple Markup, the final
  version with a bar beside each change, where it opened in All Markup,
  unless it was saved with markup off.

- A slide show the browser won't fill the screen with covers the browser
  window, where it covered the viewer or the editor: one started without a
  user gesture, in an iframe that doesn't allow full screen, or with the
  presenter view where the screens aren't set up. A show filling the screen
  covers the browser window in black as the screen fills.

#### Fixed

- After New Comment, the Comments panel opened on its field for a new
  comment each time it was opened again, whether that comment was saved,
  cancelled or left open as the panel closed. It now opens on New Comment
  again.
- The view follows the text caret: an arrow key, Home or End that moves it out
  of view, or typing or deleting that carries it there, scrolls the view just
  far enough to show it, where the caret could leave the view behind. A
  selection Shift extends is followed at the end it grows from.
- Up and Down reach the line above or below across a page or column break
  and past tall spacing or a picture, and hold their place across a run of
  shorter lines, where the caret could stay put or land at the start of the
  section. Left and Right no longer stop inside an emoji, between a letter
  and its accent, or between the halves of a flag. At a line that wraps
  inside a word, End and a click past its text leave the caret at that
  line's end, where it showed at the start of the next.
- In udoc-editor, Delete removes a picture selected in a Word document's
  text, where it did nothing, and a picture turned there is saved with the
  room Word gives a turned picture.

### udoc-server

#### Added

- A kept document has branches, and each branch versions. Importing makes
  `main` and its first version; `POST /documents/:id/versions/:version/branches`
  starts a branch at any version, of any branch; and
  `POST /documents/:id/branches/:branch/merge?from=` merges one branch into
  another: each edit the target lacks reaches it, its editors and its log,
  beside its own edits, whether either's log was cut meanwhile or not. A
  comment made in a branch lands on what it was made on, wherever that has
  moved. A merge that moved the source's edits onto the target's log isn't
  repeated.
- `/documents/:id/branches/:branch/…` serves a branch as `/documents/:id/…`
  serves `main`: its package, collaboration, copies, pages and checkpoints.
  `GET /documents/:id/branches` lists a document's branches, and `DELETE` on
  one forgets it. `GET /documents/:id/versions` lists every branch's versions,
  numbered across the document, and `/documents/:id/versions/:version/…`
  serves one as `/documents/:id/checkpoints/:version/…` does.

#### Changed

- `DocumentStore` keeps branches and versions. Its reads take a branch or a
  version (`At`); it keeps versions (`getVersions`, `putVersion`,
  `getVersionLog`), branches (`getBranches`, `putBranch`, `deleteBranch`) and
  merges (`getMerge`, `putMerge`), in place of `getCheckpoint`,
  `putCheckpoint`, `getCheckpointVersions`, `getCheckpointLog` and `getCuts`.
  Each branch keeps its own edit log; an opaque part is kept for the document,
  every branch's.

### udoc-node

#### Added

- `UDocNode.open` and `openRemote`, and `UDocSession.saveToBytes`,
  `requestRemoteCopy` and `saveToPackage`, take their options as an object:
  `OpenOptions`, `OpenRemoteOptions`, `SaveOptions` and `SavePackageOptions`.
  `saveToBytes` and `requestRemoteCopy` take the same `SaveOptions`, so the
  server saves a copy as any format `saveToBytes` saves to. Without a
  `format`, both save as the document's source format.
  The earlier forms still work and are deprecated:
  `open(bytes, format, delimiter)`,
  `openRemote(url, fetch, { withOriginal })`,
  `saveToBytes(format, strategy, delimiter)`, `requestRemoteCopy(strategy)`
  and `saveToPackage(version)`.

## [0.8.20] - 2026-11-11

Built on `@docmentis/udoc-wasm` 0.8.23.

### All packages

#### Added

- Right-to-left text, such as Arabic and Hebrew, is laid out right to left in
  Word, PowerPoint and Excel documents, as Office lays it out: mixed with
  left-to-right text in the order the Unicode Bidirectional Algorithm gives,
  its numerals, list numbers and punctuation where Office stands them, its
  paragraphs aligned as each application reads a stated left or right, and a
  right-to-left table's columns running from the right. Selection, Home and
  End, justification, underlines and highlights follow it.

#### Fixed

- Saving keeps a document's comments: an edited Word document no longer loses
  the text each comment is on, and a `"rewrite"` save of a Word, Excel or
  PowerPoint document writes its comments, as Office 365 writes them, where it
  wrote none. A sheet's notes, where the save writes its comments, become
  threaded comments, as Excel's Convert to Comments makes them.
- A saved Word, Excel or PowerPoint document keeps the data newer versions of
  Office add to its slides, sheets, charts, diagrams, shapes, tables, text and
  themes, though it isn't shown, where a save dropped some of it and a
  `"rewrite"` save all of it.
- A Word paragraph with an exact line height of zero is spaced as single lines,
  as Word draws it, where its lines collapsed, and table rows with them.
- A Word table's columns take the widths its cells ask for, as Word sizes them,
  where they took the widths of the table's grid.
- A Word run, paragraph or table cell shaded with a fill but no pattern paints
  its fill, where it painted nothing.
- A Word run sets its text in its complex-script font, size, bold and italic
  where Word does, when it's marked right-to-left or complex script, and never
  takes them from its other formatting: a right-to-left title marked bold only
  for Latin text draws regular, as in Word, where it drew bold.
- A picture wider than its line just after a bookmark in a Word document stays
  on that line, where it left an empty line before it and, taller than the
  page, an empty page.
- Accents and other marks a font raises or lowers are drawn where it places
  them, where they were mirrored about the baseline: an Arabic letter's dots
  and hamza drew on the wrong side of it.
- Arabic text in Sakkal Majalla or Simplified Arabic draws in a Naskh face, as
  those fonts are, where it drew in a sans, and in Univers Next Arabic in a
  sans. Latin text and empty paragraphs in these or Office's other Arabic fonts
  are spaced as Word spaces them, where they took the Arabic stand-in's far
  taller lines. Franklin Gothic Book takes Franklin Gothic Medium's stand-in.

### udoc-viewer and udoc-editor

#### Added

- A `visiblePages:changed` event lists the pages on screen each time they
  change, for tracking which pages a reader sees when continuous scrolling shows
  several at once. It fires only when the pages change, not for each scroll, and
  leaves out a page side by side with them that's scrolled off. `visiblePages`
  lists them at any time with how much of each shows, for counting a page as
  read only once enough of it has been on screen.
- A PDF that asks to be opened with its thumbnails or its layers showing opens
  with that panel, as one that asks for its outline does; Layers opens only when
  the PDF has some. A host's `activePanel`, given, `null` included, holds over
  what any document asks for.
- Search finds text by regular expression, with the Search panel's `.*` toggle
  or `regex: true` in `search`'s options. Fuzzy matching doesn't apply to a
  regular expression, so the panel turns one off as the other comes on. A
  pattern that isn't a regular expression shows as invalid in the panel, and
  `search` rejects with an `invalidRequest` `UDocError`.
- The Comments panel lists a Word, Excel or PowerPoint document's comments, as
  it does a PDF's, Excel's notes among them: each thread with its replies, their
  authors and times, and whether it's resolved, under its page, its sheet and
  cell, or its slide. On the document, a marker stands at each thread: beside
  its text, which is highlighted, at the corner of the shape or slide it's on,
  or as a flag in its cell's corner. Choosing a marker or a thread opens it,
  and choosing it again closes it.
- The View tab's Hide Comment Markup hides a Word, Excel or PowerPoint
  document's comment markers and highlights, and `showCommentMarkup: false`
  opens documents with them hidden.
- A line joins the current search match on the document to its result in the
  Search panel, in the selection's colour, and follows both as the document and
  the results scroll. It hides while either end is out of sight, and on a
  narrow screen, where the panel slides over the document.
  `showSearchTether: false` leaves it out.
- A line, alike, joins the open comment on the document to its card in the
  Comments panel: a Word, Excel or PowerPoint thread's marker, or a PDF's
  annotation, when one is selected. `showCommentTether: false` leaves it out.
  Choosing the current result, or the selected card, again hides its line, and
  once more shows it.

#### Changed

- The View tab's Gap is Gapless, turned the other way: on, it butts the pages
  together, and it starts off, so the gaps show as before. It shows a crossed-out
  grid with no text beside it, its name in its tooltip. Its `translations` key is
  `command.gapless`, where it was `command.pageGap`.
- A comment chosen in the Comments panel comes into view by the least scroll
  that shows it, none where it already shows, as a search result does, where it
  landed where `navigationScrollAlignment` put it, at the top-left by default.
  That option now sets where a followed link or outline item lands alone.
- An `Annotation`'s `modified` and `created` are ISO 8601 date-time strings, in
  what the annotation calls take and their events give, where they were PDF
  date strings.

#### Fixed

- A panel the host hid, or whose side it hid, no longer opens out of sight. With
  `showLeftPanel: false`, a PDF that asks for its outline set `activePanel` to
  `"outline"` and fired `panel:changed`; with `showRightPanel: false`, Ctrl+F
  (Cmd+F on macOS) did the same for Search.
- The View tab's Layers shows only when the Layers panel can open, and not with
  `showLeftPanel: false` or `showLayersPanel: false`, where pressing it showed
  nothing.
- On macOS, the input-source indicator no longer shows up on the document with
  each click. With nothing to type into, such as a selected shape or text
  selected for copying, it doesn't show at all.

### udoc-editor

#### Added

- In edit mode, the Comments panel replies to, edits, resolves, reopens and
  deletes a Word, Excel or PowerPoint document's comments, and its New Comment
  opens a thread: on the text selected in a Word document's body or a table
  cell; on the text selected in a slide's shape, on the shape, or, with nothing
  selected, on the slide; or at a sheet's active cell. New Comment also ends
  the Slide tab and the Cell tab, and joins a Word document's Review tab, and
  greys where the selection takes no comment. Deleting a thread's first comment
  deletes the thread.

#### Changed

- The icons that draw a table are Pictogrammers' Material Design Icons: the Table
  tab's own, Insert Table, Table Style and Table Properties, and those for
  inserting and deleting rows and columns, deleting the table, and merging and
  splitting cells, on the ribbon and in the menus, a workbook's included.
  Select's Row, Column and Table rows show an icon each, and Delete Table shows
  a table where it showed a trash can.
- Group, Ungroup, Bring to Front, Bring Forward, Send Backward and Send to Back
  show Pictogrammers' Material Design Icons, which draw the shapes they stack,
  where they showed arrows and outlines. The Order button shows Bring Forward's.
- The Image button that inserts a picture shows Pictogrammers' Material Design
  Icons' picture with a plus, as the Table button that inserts a table shows
  its table with one.
- Change Shape shows a circle and a square joined by a line, where it showed
  three shapes side by side.

#### Fixed

- Backspace while an input method is composing text edits only the text being
  composed, where it also deleted what was selected and the caret was lost.

## [0.8.19] - 2026-11-09

Built on `@docmentis/udoc-wasm` 0.8.22.

### All packages

#### Fixed

- A workbook's conditional formatting computes Excel's text, lookup and
  reference, array, date and time, financial, engineering, database and
  information functions in its rules' formulas, so a rule calling one such as
  `XLOOKUP`, `TEXT` or `NETWORKDAYS` formats the cells it picks, where it
  formatted none. Text such as `3/15/2026` or `9:30 AM` reads in them as the
  date or time Excel reads it.

### udoc-editor

#### Added

- A workbook's rows and columns can be inserted and deleted from the context
  menu on its grid and its headers, as a table's: Insert ▸ Row Above, Row
  Below, Column Left and Column Right, as many as the selection spans, and
  Delete ▸ Rows and Columns. Its Select ▸ Row, Column and Sheet widen the
  selection to whole rows, whole columns or the whole sheet. New rows and
  columns take the format of the ones above or to the left, and the sheet
  keeps its size. Formulas, merges, conditional formatting, tables, pictures
  and charts follow their cells, a range losing its first or last row
  shrinking as Excel shrinks it, and a save moves the hyperlinks, validations,
  filter, notes and other content the file places by row and column. Editors
  inserting and deleting at once in a shared session end up with the same
  sheet. What Excel refuses is refused, its reason shown under the formula
  bar, and so for now is a sheet holding a PivotTable, a slicer, a form
  control, scenarios or a custom view.
- A workbook has a Cell tab, which its edit mode opens on, to format the
  selected cells, whole rows and columns or the whole sheet as Excel's Home
  tab does: their font, size, bold, italic, underline, strikethrough and
  color; their fill and borders; their alignment and Wrap Text; their number
  format, with more or fewer decimals; Merge & Center, Merge Across, Merge
  Cells and Unmerge Cells; and Clear Formats. A merge keeps its top-left
  cell's contents, as Excel does, and is one undo step. The formats save to
  the workbook's styles, and editors in a shared session see each other's.
- A workbook's formulas recompute the same functions as it is edited —
  `VLOOKUP`, `XLOOKUP`, `INDEX` and `MATCH`, `FILTER`, `SORT` and `UNIQUE`,
  `TEXT`, `IFS` and `SWITCH`, `SUBTOTAL` and `AGGREGATE`, `PMT`, `RAND` and
  the rest — where a formula calling one kept the value saved in the file
  however the cells it reads changed.

#### Changed

- The canvas context menu leaves Delete out where the selection deletes
  nothing, where it showed it greyed.

## [0.8.18] - 2026-11-09

Built on `@docmentis/udoc-wasm` 0.8.21.

### All packages

#### Changed

- The commands that change only the properties they're given are named for it:
  `setCharacterProperties`, `setParagraphProperties` and
  `setShapeTextBodyProperties` are `patchCharacterProperties`,
  `patchParagraphProperties` and `patchShapeTextBodyProperties`, as commands and
  as selection edits, and the section selection edit `setSectionPageMargins` is
  `patchSectionPageMargins`. A `set…` command replaces what it names, as the word
  document command `setSectionPageMargins` does, which keeps its name.

#### Fixed

- A table cell's diagonal borders show, in word documents and decks, where they
  were missing.
- A workbook's conditional formatting computes Excel's math and trigonometry,
  statistical, logical, information, text and date functions in its rules'
  formulas, so a rule calling one such as `MEDIAN`, `STDEV` or `LARGE` formats
  the cells it picks, where it formatted none.

### udoc-viewer and udoc-editor

#### Added

- A word document's formatting marks show an anchor in the margin beside the
  paragraph each floating picture or shape is anchored in, with a padlock on
  one locked there.

#### Changed

- The formula bar shows an array formula in braces on every cell of its range,
  as Excel does, and an edit starts from the formula without them.

### udoc-editor

#### Added

- A floating picture or shape selected in a word document shows its anchor
  beside the paragraph it's anchored in. Dragging the anchor onto another
  paragraph anchors the drawing there without moving it on the page; a locked
  anchor stays where it is.
- The Table tab formats the table the selection is in. Shading fills the selected
  cells. Border draws on the edges chosen — all, outside, inside, one side or a
  diagonal — with the color, weight and dash Border Color sets, or takes the
  borders away. Align sets where the cells' text sits, top to bottom and left to
  right, and the direction it runs. Style turns the table style's header row,
  total row, first and last column and banding on or off. Distribute Columns
  gives the selected columns equal widths that keep their total. Table
  Properties sets the rows' height, the columns' width, the cells' margins and,
  in a word document, whether rows repeat at the top of each page. A table can
  be deleted from the tab or its context menu.
- Insert Table sizes a table on a grid and puts it where it's wanted, with the
  caret in its first cell: centred on a deck's slide, from its Slide or Table
  tab, in PowerPoint's default table style; centred over an image, from its
  Image or Table tab, in docMentis's colors and at the size of the image's text
  boxes; and at the caret in a word document, from its Table tab, as wide as the
  text.
- An image has a Table tab, which edits and formats a table drawn over it as a
  deck's Table tab does a slide's.
- Tab types a tab at the caret. In a table it moves to the next cell instead,
  and Shift+Tab to the one before, selecting the cell's text; Tab in the last
  cell adds a row. Ctrl+Tab, or Option/Alt+Tab where the browser keeps
  Ctrl+Tab, types a tab in a cell.
- With a block of cells selected, or whole rows, columns or the table, the font
  and paragraph controls format all the text of every cell in it, and show
  what the cells' text has in common.
- A workbook recalculates as it's edited, as Excel does: a formula typed into a
  cell shows its result, and each edit, undo or redo recomputes the formulas
  that depend on the cells it changed, on any sheet. Excel's math and
  trigonometry, statistical, logical, information, text and date functions are
  computed as Excel computes them; a formula calling one not computed yet, such
  as a lookup or financial function, keeps the value it has. Every editor in a
  shared session computes the same results, `NOW()` and `TODAY()` included.

#### Changed

- The Table tab holds its inserts, deletes and merges in Insert, Delete and Cells
  dropdowns, leaving the band room for the controls that format the table.
- The Shape tab starts with Text Box and Shapes, on a deck's slides and over an
  image, so a new one can be drawn without leaving the tab; a PDF's Object tab
  starts with its Text Box and Shapes too.
- A formula typed with more or fewer arguments than its function takes is
  refused, as Excel refuses `=ABS(1,2)` and `=SUM()`, and the formula bar says
  so.

#### Fixed

- Resizing a table on a slide resizes its columns and rows, its text keeping its
  size, where the table stayed as it was and its box snapped back.
- A row or column inserted into a table takes the format of the one beside it —
  its height, shading, borders, margins and text formatting — where it took the
  defaults. A row inserted inside a cell merged down joins that cell, which
  grows by a row.
- Deleting whole paragraphs from a word document closes up the space they took,
  where the text below could stay where it was.

## [0.8.17] - 2026-11-07

Built on `@docmentis/udoc-wasm` 0.8.20.

### All packages

#### Fixed

- A word document's VML drawings, Word's older drawing format, show on its pages,
  where they were missing and the text around them didn't wrap: text boxes with
  their text and pictures, shapes, WordArt, a text watermark and horizontal rules,
  with their gradients, dashes and arrowheads. A save keeps them.
- A word document's text boxes follow Word's rules, where they followed a deck's:
  one set to resize to its text fits it on open, text that doesn't fit is cut at the
  box's bottom, and a box's outline insets its text.
- Text set to Automatic color in a word document shows in it, black on a light
  background and white on a dark one, where its style's color showed through, and a
  save keeps it.
- A vertically flipped shape's text is drawn upside down, as Word, PowerPoint and
  Excel draw it, where it stood upright.
- A shape's double, thick-thin or triple line draws as its separate lines, where it
  drew as one solid line of the full width.
- A save keeps a word document's, deck's or workbook's custom XML parts, and a
  deck's tags, where a save that rewrote the file dropped them.

### udoc-editor

#### Fixed

- An SVG, EMF or WMF picture inserted into a deck lands at its own size and shape,
  where it took half the slide in each direction and was stretched to fill it.

## [0.8.16] - 2026-11-06

Built on `@docmentis/udoc-wasm` 0.8.19.

### All packages

#### Changed

- A word document's tracked changes are drawn into its pages, unless it was saved
  with markup off: a render, a PDF export and a print show each insertion and
  deletion in its author's colour, with a change bar beside its line.

#### Fixed

- Text inserted as a tracked change in a word document shows on its page, where it
  was missing, and a save keeps the document's tracked changes, where it lost them.
  A Markdown or HTML save writes the final text.
- Text held in custom XML or a smart tag in a word document shows on its page and
  lasts through an edit and a save, where it was missing and the save lost it.
- A tab on a hanging line lands on the indent, and a tab after a right, centred or
  decimal one looks for its stop from where that text ended, in a word document, a
  deck and a workbook's text box. A form's rows line up, where a value sat at the
  margin and a second leader ran off the page.
- A word document's lines hold to the height of their words, so a form whose tabs
  are in a taller font than its words keeps to Word's length, where it ran long.
- Line spacing under single tightens a word document's lines as Word does, where it
  had no effect and what followed sat too low.
- A picture taller than its line in a word document stops at the line's top, as in
  Word, where it covered the text above.
- A word document's links keep their link style below a table of contents that runs
  on from its section's page, and after an edit above them that opens or closes a
  field, where they showed without it.

### udoc-viewer and udoc-editor

#### Added

- A word document's tracked changes show as Word draws them, with a Review tab to
  choose what shows: All Markup marks each insertion and deletion in its author's
  colour, with a change bar beside its line, Simple Markup keeps only the bar, No
  Markup shows the final text and Original the text before the changes. Show
  Markup turns insertions and deletions, and formatting, on or off. The
  `revisionView` option, `setRevisionView`, the `revisionView` getter and
  `"revisionView:changed"` do the same for a host. A document opens on what it
  was saved to show, which is All Markup unless it was saved with markup off.
- A view chosen on the Review tab stays for the word documents opened after it. The
  `translations` keys are `ribbon.review`, `command.revisionView`,
  `command.showMarkup`, `revisionView.*` and `showMarkup.*`.
- On a word document, Find and Copy follow the Review tab's view: Find matches what
  shows, across what's hidden, and the text Copy takes is what shows.
- A word document has an Outline panel, listing its headings as Word's Navigation
  pane does, with their numbers. Clicking one goes to it, and the list follows the
  document's edits.
- A word document's Formatting Marks also show hidden text, under a dotted rule in
  its colour, a page or column break, as a labelled dotted rule, and the end of a
  section, as a double rule naming how the next one begins. Hidden text stays out of
  an export.

#### Changed

- The ribbon's tabs show as icons, each with its name in a tooltip, which leaves
  the toolbar more room. `"text"`, through the `ribbonTabStyle` option or
  `setRibbonTabStyle`, shows them by name.
- `TextCharacterProperties` and `TextParagraphProperties`, in the commands `execute`
  takes, are objects, `{ props, propertiesChange? }`, in place of arrays, and a
  paragraph's mark is a `TextParagraphMark` holding its properties.

#### Fixed

- Clipping the UI to rounded corners no longer makes Chrome flicker after the
  selection changes, where the caret and the previous selection showed in turn
  for a few seconds, and the ruler's markers moved with them.
- In single-page view, a trackpad swipe turns one page, and its momentum leaves
  the new page where it landed. A swipe during the last one's momentum turns
  another page, in either direction, a light touch or a sideways swipe turns none,
  and a swipe through a page taller than the view stops at the page's end, for the
  next swipe to turn it.
- A color picker's thumbs stay inside their sliders at either end, on the hue and
  opacity strips and the color square, and still reach the full range.

### udoc-editor

#### Added

- A PDF's Page tab has a Text Box: dragged out, or dropped with a click, it puts
  text on the page as the page's own content, in Helvetica, that wraps at the box's
  width. Its placeholder comes selected, so the first key types over it.
- A PDF's Page tab has an Image: it asks for a file and puts it on the current page
  as the page's own content, centred, scaled down to fit and selected, reading
  upright on a turned page, with any transparency the file has. `insertImage` does
  the same on a PDF.
- The Shape tab has Change Shape: it gives the selected shapes and pictures, and
  those in a selected group, another outline from the shape gallery, keeping their
  text, fill and line.
- A deck has Change Layout, on its Slide tab: it puts the current slide, or the
  slides or sections selected in the thumbnails, on the slide layout picked from
  New Slide's thumbnails, with the layout in use marked. Placeholders move to the
  new layout's slots and keep their content.
- A deck has Delete Slide, on its Slide tab: it deletes the current slide, or the
  slides selected in the thumbnails.
- The Fill and Line panels have an Opacity, for a shape's solid fill or line and for
  a PDF path's line. It sets the opacity alone, and picking another color keeps it.
- The Object tab has an Opacity button, for a PDF path's fill, an image, a shading or
  a text object. It offers preset values, a slider and a percentage field for any
  other.
- The custom color picker behind More Colors has an opacity slider and a percentage
  field where its panel has an Opacity, and lists the colors picked lately.
- A deck has a Text Box, on its Slide tab: dragged out, or dropped with a click, it
  puts a text box on the slide that wraps at its width. Its text comes selected, so
  the first key types over it.
- An image has a Text Box, on its Image tab, that does the same over the page, in
  docMentis's indigo.
- Editing a word document under a view that hides tracked text stays off what's
  hidden: the caret steps over it, Backspace and Delete take what shows, and typing
  lands before it. Text typed inside a tracked change comes out as plain text.
- A paste into a word document keeps the tracked changes it copied, where such a
  paste failed.

#### Changed

- A deck's Slide tab replaces its Insert tab. It offers New Slide, Delete Slide and
  Change Layout, then Text Box, Shapes and Image, as icons named by their tooltips.
  A deck's ribbon opens on it in edit mode, and goes back to it when slides or
  sections are picked or nothing is selected.
- An image's Insert tab is gone: its Image tab offers Text Box and Shapes after its
  own tools, as icons named by their tooltips. An image's ribbon opens on it in edit
  mode, and goes back to it when pages are picked or nothing is selected.
- A PDF's Page tab replaces its Insert tab. It offers Insert Page, Delete Page,
  Rotate Left, Rotate Right and Resize Page, on the current page or those picked in
  the thumbnails, then Text Box, Shapes and Image, as icons named by their tooltips.
  Resize Page opens a dialog of the current page's size. A PDF's ribbon opens on it
  in edit mode, and goes back to it when pages are picked or nothing is selected.
- A new shape takes the fill color, line color and opacity last set in the Fill and
  Line panels and the Opacity button, for as long as the editor is open. Until then a
  deck's shape takes its theme, and a PDF's or an image's a pale indigo fill and an
  indigo line at full opacity, in place of a translucent blue fill on a PDF and a red
  outline on an image.
- The Annotate tab's Opacity takes any value, with a slider and a percentage field
  below its presets.
- The Object and Annotate tabs order their paint buttons Line, Fill, Opacity.
- A word document's ribbon opens on its Text tab in edit mode.
- A box you're typing in looks different from a shape you've picked: its outline is
  dashed. A PDF's text box also shows only two side handles, as resizing it rewraps
  its text and changes only its width.
- A collaborator's selection is outlined in dots, so it can't be mistaken for your own
  dashed box.
- The controls beside and between a PDF's pages in edit mode are off by default:
  `showPageControls: true` turns them on. Their rail rotates a page either way, and
  its Page Settings button is now Resize Page.
- The page rail's Move Up and Move Down keep the moved page in view, with the button
  still under the pointer, and its icons are larger, in round buttons on a rounded
  bar.
- The page settings dialog closes on Apply Size, labels its Units and Layout, and
  no longer rotates the page, which the Page tab does.
- The ruler's margin edges, indent markers and tab stops respond to the pointer:
  one that can be dragged tints when the pointer is over it, and more strongly
  while pressed, along with any markers the drag moves with it.
- The ruler measures from the column the caret is in, as Word and PowerPoint do, and
  shows each column as text, with the gutters between them as margin. An indent
  marker dropped over paragraphs whose indents disagree sets that indent on all of
  them.
- A shape being dragged out shows half transparent in the outline and colors it will
  land with, on a deck, on an image and on a PDF's page, in place of a plain
  rectangle or ellipse.
- The `translations` keys `ribbon.insert`, `pageControls.settings`,
  `pageControls.settingsLabel`, `pageSettings.label`, `pageSettings.rotation`,
  `pageSettings.rotateLeft`, `pageSettings.rotateRight`,
  `pageSettings.rotatePageLeft` and `pageSettings.rotatePageRight` are gone.
  `ribbon.page`, `ribbon.slide`, `command.changeLayout`, `command.changeShape`,
  `command.pageResize`, `pageControls.resizeLabel`, `pageControls.rotateLeft`,
  `pageControls.rotateLeftLabel` and `pageSettings.layout` are new.

#### Fixed

- No Fill and No Line work on a PDF's paths, and their swatches show them. A path with
  both turned off paints nothing, so it isn't kept once the PDF is saved and reopened.
- Changing a line's weight or dash no longer changes its color, and picking a color
  no longer changes its weight or dash. The Line panel marks the weight and dash the
  line has.
- Keys pressed in New Slide's layout picker stay in it: Delete or Backspace no longer
  deletes what is selected behind it, and Escape closes only the picker, leaving the
  side panel open. Undo works from the keyboard straight after a pick.
- Indent markers take a press as soon as the caret lands in a paragraph after a
  selection whose indents disagreed, where they refused it until the next repaint
  and the press fell through to the margin's edge.
- Text running past its column, by a negative indent or a line that doesn't wrap,
  repaints whole as it's edited, in a word document and a deck, where it was cut at
  the column's edge with old pixels left beyond it.

### udoc-node

#### Changed

- `UDocSession.cutLog` and `catchUp` reject on a session not entitled to
  collaboration. `baselineVersion` doesn't.

## [0.8.15] - 2026-11-05

Built on `@docmentis/udoc-wasm` 0.8.18.

### All packages

#### Fixed

- Justified text in a PDF set in a two-byte font, as mPDF writes it, stays in its
  column, where its word gaps rendered too wide and the line ran past it.
- `saveToBytes` naming no strategy rewrites when nothing of the original can be
  kept, where it was refused: as another format than the source's, such as a DOCX
  saved as a DOTX, or with no original held, such as a PPTX from a package.
- A slide or sheet deleted from a deck or workbook leaves the file in a `"delta"`
  save, with its relationships and what only it reached. A package leaves out
  whatever was deleted, and an undo brings it back.
- An image opened from a `.udoc` package and left unedited saves as the file it
  came from: a JPEG, a PNG or an SVG comes back byte for byte, where a JPEG was
  recompressed and an SVG refused.
- A deck in a `.udoc` package can be saved back to a PPTX, where the save failed,
  and a slide show opened from one plays by the deck's own settings, where it
  played by the defaults. A chart in a word document's footnote or endnote keeps
  its workbook in a package. A package written before this stays as it was,
  without them.
- Undoing a font added to a PDF leaves every editor in a collaboration agreeing
  it's gone, where the editor that undid it and one opened later disagreed.

### udoc-viewer and udoc-editor

#### Added

- `openRemote` opens one checkpoint of a document a server keeps, given
  `…/documents/{id}/checkpoints/{version}/package`: the document as it was at
  that version, read-only. It stays in view mode, its editing tools aren't
  offered, an edit rejects and it can't join a collaboration. It can still be
  saved, downloaded, exported and printed.

#### Changed

- A UI joined to a server's collaboration that comes back after the document's
  edit log was cut catches up and rejoins by itself. With no edits unsent it
  keeps its undo stack. With edits unsent it sends them, and its undo stack
  empties.

#### Fixed

- `download` and `requestRemoteCopy` on a document opened with `openRemote` write
  over its original, by the strategy keeping the most of it: a PDF appends its
  edits as a new revision, and a DOCX, a PPTX or an XLSX writes its modified parts
  over the original. They rewrote it, and `requestRemoteCopy("delta")` and
  `requestRemoteCopy("incremental")` were refused.

### udoc-server

#### Added

- When a document's idle session closes and doing so would save enough, set by
  `cutMinSavedBytes`, the server cuts its edit log: the log then holds the state
  at a new checkpoint plus the edits after it, so later opens of the document
  hold less memory. The cut's checkpoint takes the next version number.
  `GET /documents/:id/package/cuts` lists the versions cut at, and
  `GET /documents/:id/package/cuts/:version/crdt` serves the log each one holds.
- A client behind a cut is closed with `4003`, and catches up from those routes.
- `GET /documents/:id/checkpoints` lists a document's checkpoints, and
  `GET /documents/:id/checkpoints/:version/package` serves one as it was, part by
  part, with no session opened. `GET /documents/:id/checkpoints/:version/file.:format`
  saves a copy of it.

#### Changed

- `DocumentStore` has more methods for a host's own store to implement: `putCut`,
  `getCuts`, `getCheckpointLog`, `getCheckpointVersions`, `getOriginalIdMap`,
  `getModifiedPartIds` and `getRemovedPartIds`. Its `getDescription`, `getPart` and
  `getBlob` take a checkpoint's `version`.
- The edit log is kept as `crdt_delta.loro`, in a store and in a package, in place
  of `crdt.loro`. A log kept under the old name isn't read.

#### Fixed

- `GET /documents/:id/file.:format` writes over the original, as it says: naming
  `delta` or `incremental` was refused, since the server's sessions never read the
  original, and naming no strategy rewrote. Named no strategy it now keeps the most
  of the original it can, and a PDF that needs a password still rewrites.
- A slide, page or sheet deleted from a document is left out of later checkpoints
  and of a `delta` copy, with what only it reached, and `…/package` answers `404`
  for it. A checkpoint from before the delete still has it, and an undo brings it
  back. An `incremental` copy of a PDF keeps its original bytes, so a deleted page's
  content stays in that file.

### udoc-node

#### Added

- `UDocSession.cutLog`, `catchUp` and `baselineVersion` cut a document's edit log
  and bring a session left open across a cut back onto it.
- `UDocNode.openRemote` takes `{ withOriginal: true }`, for a host that keeps the
  document's original behind its `fetch`: the session can then save by `"delta"`
  or `"incremental"`, reading the file only when a save needs it.

## [0.8.14] - 2026-11-04

Built on `@docmentis/udoc-wasm` 0.8.17.

### All packages

#### Fixed

- A deck or word document saved keeps its GIFs as they came, where each was
  saved as a still PNG of its first frame.
- A document with a long edit log opens in a fraction of the memory it took: a
  `.udoc` package saved as a checkpoint, or a document a udoc server keeps.

### udoc-viewer and udoc-editor

#### Added

- `setWatermarks` draws text, a shape or an image over the whole document or
  chosen pages, on screen, in thumbnails and slide shows, in print and in every
  export. It is never saved: `saveToBytes` and the Download button give the
  document as it is. See the Watermarks guide for exactly where one lands.
- `setWordprocessingView(view)` shows a word document as `"pages"` or
  `"pageless"`, as the View tab's Pages and Pageless do, with a
  `wordprocessingView` getter and option and a `wordprocessingView:changed`
  event. Once a view is chosen, by any of these or the View tab, each word
  document after opens in it. Until then each opens in the view it was saved
  in, as before.
- `setSheetView(view)` shows the sheet shown as `"normal"` or `"pageLayout"`, as
  the View tab's Normal and Page Layout do, with a `sheetView` getter and a
  `sheetView:changed` event. It sets that sheet's view alone: each sheet opens
  in its own, as its file left it.
- A slide show plays a slide's animated GIFs as PowerPoint does, a layout's or
  master's too, where each showed its first frame alone: at the GIF's own frame
  delays and loop count, holding its last frame, and from the start again when
  the slide is shown afresh.

#### Fixed

- The presenter view shows the next slide every time it opens, where from the
  second time on Chrome showed a broken image in its place.
- What is translucent over a clear part of a PDF or word document's page keeps
  its colour in a print, a thumbnail, `renderPage` and a PNG export, where it
  read too dark.
- A character no available font covers draws in whatever the browser falls back
  to, where it rendered blank, while its font downloads and for good if none is
  found. `enableCanvasFonts`, on by default, governs it, and it leaves out emoji
  and the scripts that join, reorder or run right to left.
- A slide show no longer stops at a slide with On Mouse Click unchecked and no
  After time: Space, the right arrow, Enter and the toolbar's next button move
  past it, where none could. A mouse click still doesn't advance it, and still
  plays its on-click animations, triggers and links.

### udoc-editor

#### Added

- A slide deck and a word document have a Table tab, with the edits the context
  menu offers over a table: Select row, column or table, Insert Row Above or
  Below, Insert Column Left or Right, Delete Rows or Columns, and Merge and
  Unmerge Cells. Selecting a block of cells opens it, and it stays open while
  the selection stays in the table.

### udoc-node

#### Added

- `UDocSession.setWatermarks` draws text, a shape or an image over the whole
  document or chosen pages in `exportToBytes` and `exportPageToBytes`.

#### Fixed

- What is translucent over a clear part of a PDF or word document's page keeps
  its colour in a PNG export, where it read too dark.

## [0.8.13] - 2026-11-03

Built on `@docmentis/udoc-wasm` 0.8.16.

### All packages

#### Fixed

- A deck saved keeps its 3D models, where each was read as the picture
  PowerPoint saves beside it, and PowerPoint opens the save. A page still shows
  that picture.
- A PNG or SVG of a worksheet's grid covers A1 to the far edge of what the sheet
  holds, text spilling past its cells and its drawings included, where the PNG
  was refused for its size and the SVG came to over 50 MB that Chrome drew
  blank. A blank sheet exports A1 alone. A page in Page Layout view and a
  chartsheet still export whole.
- On a slide, the text after a bullet with no indent follows the bullet, and a
  bullet on a first line indented past the margin stands at the margin, as
  PowerPoint draws them, where the text started at the next tab stop.

### udoc-viewer and udoc-editor

#### Added

- Headless: `create` takes `null` for its container, for a viewer or an editor
  that puts nothing on the page and is driven by its calls alone, to render,
  export, search, edit and save documents in the browser. No call waits on a
  person: `open` rejects a protected document with a `passwordRequired`
  `UDocError` unless its `password` opens it, and a CSV with an unclear split
  opens on the likeliest delimiter; `print()` prints every page; `open` rejects
  an extension document with an `unsupported` `UDocError`.
- Built-in Canva and Google documents: `open` takes a link to a Canva design,
  `docType` `"canva"`, or to a Google Docs, Sheets or Slides file, `docType`
  `"google"` and `sourceFormat` `"google-docs"`, `"google-sheets"` or
  `"google-slides"`, known by its address, with no `format` and nothing fetched.
  Each opens view only: it frames the service's own read-only page, for an
  `/edit` link too, under a bar with the link and "Open in new tab". They show
  what the reader can already open, and a private file depends on the reader's
  own sign-in reaching the frame. A host with a Content Security Policy allows
  `www.canva.com` and `docs.google.com` as frames. Registering an extension
  document of either doc type replaces that one.
- The keyboard moves through a document once it has focus: an arrow scrolls a
  line, Page Up and Page Down or Shift+Space and Space scroll a view's height,
  and Home and End go to the first and last page. In single-page view, moving
  past a page's edge turns the page, and Left and Right turn it where the page
  fits across. A workbook's grid and a text caret keep their own keys, so only
  Page Up and Page Down scroll there.
- A slide show draws a deck's 3D models from the models themselves, lit and
  shadowed, where it showed the picture PowerPoint saves with each. A morph
  between two views of one model turns it, where one picture faded into the
  other, and an animation that turns a model's view turns it. A model in a
  group, or one that won't draw, shows its picture.
- A click in a slide show acts on what it lands on: a shape with a trigger plays
  its effects, the show staying on its step, and a link on text or a shape goes
  to the next, previous, first, last or last viewed slide, to a given slide, or
  ends the show. A click on a link to a web page, a file or a program does
  nothing, and anywhere else a click steps the show on, as before.
- A slide show plays fourteen effects that change a shape's colour, Darken,
  Lighten, Desaturate, Complementary and Color Reveal among them, each from the
  shape's own colour. Change Line Color on a shape with no line of its own shows
  the line its style gives.
- A slide show plays the effects that restyle a shape's text, its lines breaking
  afresh as the text changes: Change Font, Change Font Style, Change Font Size,
  Bold Reveal, Bold Flash, Brush On Underline, Style Emphasis and Grow with
  Color.
- Flash Once and Transparency play in a slide show, and an animation that shears
  a shape leans it along the slide, a turned shape too.
- A Random Effects entrance plays one of twenty entrance effects, the same one
  each time the show plays it, where PowerPoint picks another each time.

#### Fixed

- `destroy` no longer sets off uncaught `worker destroyed` errors. The reads the
  UI starts after an open or an edit each rejected with one when it was
  destroyed before they answered. A call you're waiting on still rejects.
- A viewer or an editor placed inside a `<form>` no longer submits it: its
  buttons are `type="button"`, and Enter in one of its fields stays in that
  field, where a click on Next Page or Zoom In, or Enter in a print range radio
  or a page size list, submitted the form. Enter in the form's own fields now
  presses the form's own submit button, where it pressed the viewer's first
  button. The password and CSV delimiter dialogs still submit their own forms.
- The viewer's and the editor's fields stay out of a `<form>` around them: its
  `FormData` no longer holds `udoc-print-range`, a page number out of range left
  in the print dialog no longer stops it submitting, and resetting it leaves the
  page and zoom fields showing their values, where it blanked them.
- A viewer or an editor in a `display: flex` container fills it, where it
  collapsed to no width.
- A viewer or an editor also fills a grid that centers its items, and a host's
  border or padding on it stays inside the container, where it overflowed the
  bottom.
- The "Skip to document" link stays out of sight until Tab focuses it, then shows
  in the viewer's top-left corner, where it showed 100 pixels above a viewer in a
  container that doesn't clip. Activating it moves focus to the document, where
  focus stayed on the link.
- A click that moves to the next slide by morph starts at once, the morph made
  ahead once the slide has played all its steps, where the click paused while it
  was made.
- A morph starts a shape from where its slide's animations left it, where it
  started from where the slide was saved, and stacks its shapes as PowerPoint
  does: as the first slide has them until they are halfway, then as the second,
  where the second's order held throughout.
- The slide a show starts on plays whole, however long it takes to prepare.
- Bounce, Flash Bulb and Vertical Grow play at PowerPoint's pace, and Bounce's
  exit bounces from where its fall leaves it.
- Whip, and any effect that plays a shape's text by word or letter over a
  background its build animates, plays the background first, where the
  background stood still and only the letters played.
- A held effect stays at its end, where late in a show it could snap back to
  where it began on its last frame.
- A motion path whose numbers are written with an exponent moves its shape, where
  the shape stood still.
- A group of nothing but straight connectors appears as its entrance plays, where
  it never appeared.

## [0.8.12] - 2026-11-02

Built on `@docmentis/udoc-wasm` 0.8.15.

### udoc-viewer and udoc-editor

#### Added

- Extension documents: kinds of document the engine doesn't read, which a
  host registers with the `extensionDocuments` option or
  `registerExtensionDocument` and which then open view only. An
  `ExtensionDocument` has a `docType`, the source `formats` it opens, a
  `canOpen` that `open` asks ahead of the engine when given no `format`, and
  an `open` that renders the source into a `<div>` filling the document area
  and resolves with an `ExtensionDocumentViewer` (`sourceFormat`, `close`,
  `setTheme`). While one is open, `docType` and `sourceFormat` are its, the
  page chrome and the side panels hide, and the calls that need pages reject.
  An open is licensed and metered as any other. `OpenOptions.format` now
  takes an extension document's formats too, and `docType` and
  `sourceFormat` are typed to include them.
- A built-in media document plays video and audio: a file — MP4, M4V, MOV,
  WebM, MP3, M4A, AAC, WAV, Ogg, Opus or FLAC, by URL, Blob or bytes — an HLS
  stream, or a YouTube or Vimeo video by its address. It opens as any document
  does, `docType` `"media"` and `sourceFormat` the format, on Video.js 10's
  player, which loads only when a media document opens; a file with no picture
  plays in its audio player. A YouTube or Vimeo video that won't play here
  offers a link to it on its site. A host with a Content Security Policy
  allows inline styles, YouTube's IFrame API script and the sites' frames.
  Video.js is bundled into `@docmentis/udoc-ui`, so a host installs none of it,
  and a page without a bundler plays media too; `dist/THIRD-PARTY-NOTICES.md`
  lists what it bundles, with their licenses.
- A built-in web page document, `docType` `"webpage"`, frames a page:
  `open(url, { format: "url" })`. A URL given no `format` is never taken for
  one, as taking every URL would frame a PDF; to frame some without one — a
  host's Figma or Loom embeds, say — register `webpageDocument({ canOpen })`
  with a rule saying which, which replaces the built-in one. The page shows in
  a sandboxed iframe under a bar with its address and an "Open in new tab"
  link, which always shows, for a site that refuses to be framed. It follows
  the theme through its `prefers-color-scheme`.
- A PDF plays as a presentation, as a deck does: its Present tab, in view
  mode and in edit mode, has From Beginning, From Current Page, Presenter
  View and Set Up Presentation, and plays its pages a page at a time over
  the screen, each as large as fits on black, taking the same keys, clicks
  and swipes. Its presenter view shows the page, the next one and the
  timer. `startSlideShow(slide?)` plays a PDF from page `slide`. The
  `translations` keys `command.slideShowFromCurrentPage`, `presenter.pageOf`
  and `presenter.nextPage` are new.
- A slide show and Preview play the transitions that cut to the next slide
  before: Doors, Window, Switch, Gallery, Conveyor, Ferris Wheel, Blinds,
  Checkerboard, Glitter, Ripple, Vortex, Shred, Honeycomb, and the sheets
  that bend, fold and fly — Page Curl, Peel Off, Fall Over, Drape, Curtains,
  Wind, Prestige, Fracture, Crush, Airplane and Origami.
- Morph's By Word and By Character carry each word or letter two texts share
  from where it stands to where it goes, the rest fading in or out, where the
  whole text moved as one.

#### Changed

- The Slide Show tab has From Beginning, From Current Slide and Presenter
  View, then Set Up Slide Show, then Preview, in place of Use Presenter View
  and Set Up Screens. Presenter View plays the show from its first slide
  with the presenter view, whatever the setup says. Set Up Slide Show opens a
  dialog of how From Beginning and From Current Slide play it: Presenter
  View, off at first; Fullscreen, on at first; and, in Chrome and Edge,
  Display on — Set Up Screens, which lets the UI place windows on each
  screen as the browser asks once and remembers, then the screens as they
  stand, to choose the one the show fills. `startSlideShow(slide?)` plays it
  as the dialog has it. The `translations` keys `command.usePresenterView`,
  `command.setUpScreens`, `slideShow.windowHint` and `screens.message` are
  gone; `command.presenterView`, `command.setUpSlideShow` and
  `slideShowSetup.*` are new.
- A slide show with Fullscreen off, or one the browser won't fill the
  screen with, plays over the viewer or the editor, in window mode, a faint
  button in its top right corner filling the screen with it; the button
  fades a few seconds after the pointer stops moving over the show, and
  comes back as it moves. Leaving the full screen ends a show that filled it
  as it started, and takes one the button filled back to window mode.
- The presenter view opens in a window of its own, and the show stays in
  the UI's window, filling its screen or in window mode, where the show
  opened in a window of its own and the presenter view covered the UI. The
  presenter view's window never fills its screen of itself; its Fullscreen
  button does. With the screens set up, the show fills the screen Display on
  chose and the presenter view's window opens on another, at the one press;
  without, the window takes the press and the show plays in window mode.
  Swap Screens trades the windows the show and the presenter view stand in,
  each still filling its screen or not.
- The Slide Show tab is Present, and its Set Up Slide Show is Set Up
  Presentation; the line past the last slide, the presenter view's and the
  show's own window say presentation where they said slide show. Their
  `translations` keys are as they were.

#### Fixed

- Morph pairs shapes as PowerPoint does where they faded: a picture with
  one of the same image, even saved smaller or a little brighter, its crop
  moving as its box does; text on its words, however it is formatted; and
  plain rectangles, which stretch from box to box.
- A morph whose slide takes a while to prepare plays whole, where it could
  be skipped after a pause.
- A slide that names no transition plays its slide layout's, or its slide
  master's, as PowerPoint does; its thumbnail is marked and Preview plays
  it.
- Reveal moves the slides' shapes as it hides and shows them, as
  PowerPoint's does, and Smoothly no longer plays as a plain fade.
- Preview, where the view shows the slide, shows black under it as a
  transition uncovers it, as the show does, where the view's backdrop
  showed through.

### udoc-demo

#### Added

- Open File takes a video or audio file — `.mp4`, `.m4v`, `.mov`, `.webm`,
  `.mp3`, `.m4a`, `.aac`, `.wav`, `.ogg`, `.oga`, `.ogv`, `.opus` or `.flac` —
  which plays in the media document.
- Open URL hands the URL to the viewer or the editor, which fetches it, or
  streams it — a YouTube or Vimeo address, an HLS stream — where the demo
  fetched it first; Open File hands over the file as picked. Co-edit still
  reads either first, for its local collaboration service.
- Open Web Page frames a page by its URL in the web page document, in View,
  Edit and Co-edit alike — where Co-edit's two editors each frame it, as a
  page has nothing to co-edit.
- A Video sample category: two NASA videos streamed from their sites,
  Webb's first images on YouTube and the Parker Solar Probe on Vimeo.
  Co-edit's two editors each play one, as a video has nothing to co-edit.
- A credit at the foot of the sidebar: the samples courtesy of NASA, the Webb
  images NASA's, ESA's, CSA's and STScI's, and NASA's endorsement of
  docMentis disclaimed.

## [0.8.11] - 2026-11-01

Built on `@docmentis/udoc-wasm` 0.8.14.

### udoc-viewer and udoc-editor

#### Added

- A deck plays as a slide show, as PowerPoint's Slide Show does: a Slide
  Show tab before its View tab, in the viewer and the editor, has From
  Beginning and From Current Slide, which fill the screen with it, a slide
  at a time, each slide's transition and animations playing — Morph among
  them — and a slide timed to move on doing so. A click, Space, → or
  Enter steps on, ← or Backspace steps back, Home and End go to the first and
  last slide shown, a slide's number then Enter to that slide, and a swipe
  steps on or back; Escape ends it, as does a click on the black past the
  last slide, and the view then shows the slide it was on. Where the browser
  won't fill the screen, the show fills the UI. `startSlideShow(slide?)` and
  `endSlideShow()` play and end it, `isSlideShowPlaying` says whether one
  plays, and `"slideShow:changed"` fires as one starts and ends.
- The Slide Show tab's Preview plays the slide shown where the view shows
  it, as PowerPoint's Preview does: its transition from the slide before it,
  then its animations one after another, the view first turned to Normal, a
  slide at a time. Preview turns to Stop as it plays, and Stop, Escape, a
  click on the slide, or another slide or view ends it. It greys on a slide
  that plays nothing; a slide that plays something carries a mark on its
  thumbnail, a click on which previews it.
- A slide show and Preview play PowerPoint's transitions: Fade, Cut through
  black, Push, Wipe, Split, Reveal, Random Bars, Shape, Uncover, Cover,
  Flash, Dissolve, Clock, Zoom, Random, Flip, Cube, Box, Rotate, Orbit, Pan,
  Fly Through, and Morph, which moves, stretches and cross-fades the shapes
  two slides share. The rest — Blinds, Checkerboard, Vortex, Curtains and the
  like — cut to the next slide for now.
- A slide show and Preview play PowerPoint's animations: entrances and exits
  that appear, fade, fly, zoom, grow and turn or spiral, or come and go
  through a wipe, split, shape, wheel, wedge, blinds, checkerboard, strips,
  random bars or dissolve; Grow/Shrink, Spin and Teeter; and motion paths.
  Each repeats and reverses as it is set to, plays by paragraph, by word or
  by letter, and plays on a shape inside a group by itself.
- A slide show plays as the deck's Set Up Show has it: a range of its slides
  or a custom show, looping until Escape, browsed at a kiosk (no clicks or
  keys to step it, starting over after the last slide), without animation,
  or advancing manually, its slides' timings aside. A slide timed to move on
  plays its animations of itself, spread over its time, as PowerPoint does.
- A slide show plays with PowerPoint's presenter view where there is a
  second screen, as the Slide Show tab's Use Presenter View has it, on at
  first: the show opens in a window of its own, which a click fills the
  audience's screen with once it is dragged there, and the presenter view
  covers the UI here — the slide as the audience sees it, transitions and
  animations playing, the next slide, the slide's notes with their text
  made larger or smaller, a timer to pause and restart, the time, and
  buttons to step the show and end it, a line between each two of its panes
  that a drag moves to resize them. Closing the show's window ends the
  show. A browser that can't tell of a second screen (any but Chrome and
  Edge) plays the show alone, as it did.
- The Slide Show tab's Set Up Screens, in Chrome and Edge, lets the UI
  place windows on each of the computer's screens, as the browser asks once
  and remembers, and opens a dialog of the screens as they stand, each
  named, to choose the one the slide show plays on. A slide show with the presenter
  view then fills that screen at the press that starts it, and opens the
  presenter view in a window of its own filling another, with no window to
  drag. Closing the presenter view's window ends the show.
- The presenter view's Swap Screens trades the screens the show and the
  presenter view show on, the show playing on: each window keeps its
  screen, and the one pressed in fills it with the show.

#### Changed

- A deck's thumbnails number its slides in a column to their left, as
  PowerPoint does, where they numbered them underneath; every other document
  still numbers its pages under them.
- Slide Master is on a deck's View tab in the editor's edit mode alone, where
  slide masters and slide layouts are edited: the viewer's View tab, and the
  editor's in view mode, leave it off.

## [0.8.10] - 2026-10-31

Built on `@docmentis/udoc-wasm` 0.8.13.

### All packages

#### Changed

- A large workbook opens in a fraction of the memory it took — a sheet of a
  few hundred thousand cells in a quarter of it or less — and its cells take
  about a fifth less once laid out.

#### Fixed

- A deck saved keeps its slides' transitions that PowerPoint 2010 and later
  added — Morph, Vortex, Ripple, Curtains and the rest — and their duration,
  where it could save a Morph as a fade and the others as no transition at
  all; and an animation saved keeps its bounce.

### udoc-viewer and udoc-editor

#### Added

- A workbook's View tab shows the current sheet as Normal, its grid, or as
  Page Layout, the pages it prints on, as Excel names them: each sheet
  keeps its own view, and a sheet saved in Page Layout view opens in it. A
  sheet on paper shows no row and column headers, and the view controls
  offer its pages to go to and the fits; a cell is selected and typed into
  on its page. A switch starts the sheet from its top-left, and the views
  grey while a cell is typed into.
- Print prints a workbook's current sheet on the pages its Page Layout view
  shows, whichever view it is shown in, as Excel prints the active sheet;
  the print dialog and `print({ pages })` count those pages. It printed the
  first sheet's grid before, as one page, whatever sheet was shown.
- A deck's View tab adds Slide Master to Normal and Notes Page, as
  PowerPoint names it: its slide masters, each followed by its slide layouts,
  to look through but not yet edit. The thumbnails show each slide master
  numbered and its slide layouts indented under it, named by their layout.
  The view opens on the slide layout of the slide shown, and Normal or Notes
  Page goes back to that slide. `setPresentationView("slideMaster")` and the
  `presentationView` option show it too. New Slide greys in it, and Print
  still prints the deck's slides.
- `exportToBytes("pdf")` exports a workbook, every worksheet on the pages it
  prints on, where it rejected one as `unsupported`.

#### Changed

- A word document's View tab no longer offers Rotate View, and its pages
  show upright: the `pageRotation` option and `setPageRotation` turn a PDF's
  pages alone.
- The View tab's choices of one setting — the views, how the pages scroll —
  sit inside one light border, so each set reads as one control.

#### Fixed

- As the document's pane resizes — a side panel opening, the ribbon
  unfolding — the page moves once, and the selection and rulers with it,
  where before it could move twice or slide over and back: a page centred at
  its zoom moves straight to where it settles, a page fitted to the pane
  holds still until it re-fits, and a page wider or taller than the pane
  keeps its place. The page re-fits a frame or two after the pane settles
  rather than after a fixed wait, and the scrollbars resize with the pane at
  once rather than after the page. Nor does the page, or a deck's notes,
  squeeze or stretch for a frame as it re-fits and spring back.
- View mode shows Undo and Redo for a PDF alone, whose annotations it
  edits, where since the View tab they showed, greyed, for every document.
- A large worksheet keeps only the rows around its view laid out as it is
  scrolled, letting those far behind go and laying them out again on the way
  back, where it laid the whole sheet out ahead and kept it: past 2 GB of
  memory for a sheet of 460,000 cells.

### udoc-editor

#### Added

- Insert ▸ Shapes on a slide or over an image offers every preset shape
  PowerPoint draws, in its groups — lines and connectors with their arrowed
  forms, rectangles, basic shapes, block arrows, equation shapes, flowchart,
  stars and banners, callouts and action buttons — in a gallery of icons
  named by their tooltips. A slide takes Insert ▸ Shapes for the first time:
  a shape is drawn in the deck's theme, as PowerPoint draws one it inserts,
  holding centred text to type, and a line is a connector. Over an image a
  shape is drawn in the markup red as before. A PDF keeps its four shapes.
- A word document's Text tab opens with a paragraph style picker: it shows
  the style the selected paragraphs are in and offers the document's style
  gallery, as Word lists it. A pick puts the paragraphs in that style and
  clears their direct formatting, as Word does, and Enter at the end of a
  heading starts body text. A Markdown or HTML document offers body text,
  the headings, a quote and a code block; a text file has no styles to
  offer, and a deck's Text tab has no picker.

#### Changed

- The Insert tab names its commands beside their icons, and Shapes has a
  glyph of its own.
- The ribbon opens folded, its tabs alone showing, and the Home tab is gone:
  what is selected opens its tab — text the Text tab, a shape the Shape tab,
  a PDF's page objects the Object tab and its annotations the Annotate tab,
  an image's pages its Image tab — while a tab picked stays open as the
  selection moves within the same kind. New Slide moves to the Insert tab,
  an image's Rotate, Flip, Crop and Image Size to its new Image tab, and a
  word document's drawings take their Fill, Line and arrangement from a
  Shape tab.
- The Shape and Object tabs show Order, Align and Rotate as dropdowns of
  their own, side by side, and Group and Ungroup as buttons beside them, in
  place of the one Arrange dropdown they nested in. The `translations` keys
  `command.shapeArrange` and `command.objectArrange` are gone.

### udoc-node

#### Added

- `exportToBytes("pdf")` exports a workbook, every worksheet on the pages it
  prints on, as Excel prints a workbook, where it rejected one as
  `unsupported`.

#### Changed

- A workbook whose first sheet was saved in Page Layout view opens in it:
  `pageCount` and `exportPageToBytes` count and render that sheet's pages of
  paper, where it was one page, its whole grid.

### udoc-cli

#### Added

- `udoc export` exports a workbook or CSV to a PDF, every worksheet on the
  pages it prints on, where it failed as unsupported.

#### Changed

- A workbook whose first sheet was saved in Page Layout view opens in it:
  `udoc page-count` and `udoc render` count and render that sheet's pages of
  paper, where it was one page, its whole grid.

### udoc-server

#### Added

- `GET /documents/:id/layout/pages.pdf` exports a workbook, every worksheet
  on the pages it prints on, where it answered `422 unsupported`.

#### Changed

- A workbook whose first sheet was saved in Page Layout view opens in it:
  `layout/page-count` and `layout/pages/:index` count and render that sheet's
  pages of paper, where it was one page, its whole grid.

## [0.8.9] - 2026-10-30

Built on `@docmentis/udoc-wasm` 0.8.12.

### All packages

#### Added

- An Excel region map whose file carries no geography of its own, as one
  written by an app other than Excel may not, draws its countries from
  Natural Earth's, where it drew only its title and legend. They are a file
  `@docmentis/udoc-wasm` ships, `geography/countries.json`, fetched only for
  a document with such a map.
- A waterfall, histogram, pareto, box & whisker, funnel, treemap, sunburst
  or region map chart draws its axis titles and its tick marks.

#### Fixed

- Office's newer charts (waterfall, histogram, pareto, box & whisker,
  funnel, treemap, sunburst and region map) lay out as Office lays them out:
  their text, axis labels and legends stand where Office stands them, a
  legend too wide for its chart wraps, and a legend that sizes no text draws
  it at 9pt, where a workbook's drew its keys with no names.
- A pareto chart whose line names no series draws, its axes with it, where
  it drew nothing.
- A box & whisker chart's legend that names no side stands above the chart,
  as Office stands it, where it stood at the right.
- A treemap labels every leaf, the label wrapped to the leaf and cut at the
  chart's edge, where it dropped each label that didn't fit.
- A region map's colour scale above or below the map lies on its side, a
  waterfall's connectors draw where its style gives them no line, and a
  treemap's or sunburst's name that comes back after another is a group of
  its own, as in Office.
- A slide's bullet takes its colour, size and font each from the master,
  layout or slide that gives it, where a layout giving the master's bullet
  a colour drew it in the text's colour; and the bullet stays out of its
  text's underline.
- A slide's linked text is painted in the theme's hyperlink colour,
  underlined once, as PowerPoint paints it, and a link set to keep its
  text's colour keeps it.
- A shape with no fill casts no inner shadow, where it drew a dark edge along
  its outline.
- A table cell whose text runs vertically turns it, where it lay flat and
  wrapped at the cell's width.
- A WMF picture fills its frame, where one could shrink into its corner, and
  draws with every fill it makes.
- A SmartArt diagram spaces its lines of text by its font's own line
  height, as Office does.
- A bevelled 3D shape or text lit by the Chilly rig, or made of Translucent
  Powder, is lit as in PowerPoint, where Chilly lit it upside down and
  Translucent Powder drew harsh bands.

### udoc-viewer and udoc-editor

#### Added

- A `.md` or `.markdown` file opens, as a word document shown pageless:
  CommonMark, with GitHub's tables and strikethrough.
- An `.html` or `.htm` file opens, as a word document shown pageless, styled
  by its `<style>` rules and `style` attributes, and the editor's download
  saves it back as HTML.
- An `.eml` email message opens, as a word document.
- A Word, PowerPoint or Excel template, slide show or macro-enabled file is
  told from the `.docx`, `.pptx` or `.xlsx` it varies: `sourceFormat` names
  it (`"docm"`, `"dotx"`, `"dotm"`, `"pptm"`, `"potx"`, `"potm"`, `"ppsx"`,
  `"ppsm"`, `"xlsm"`, `"xltx"` or `"xltm"`), where it named the format it
  varies, and the editor's download saves it as one, a macro-enabled file
  with its macros.
- Every document has a View tab, its last tab in view mode and edit mode
  alike. In order, where the document has them: a deck's or a word
  document's own views; Single or Continuous; Page Layout, a dropdown of One
  Page, Two Pages, Cover on the Right and Cover on the Left, its button
  showing the current one's icon; Rotate View Left and Right; Gap; then what
  shows beside the document — a PDF's Layers, only for a PDF that has some,
  a deck's Notes, a word document's Formatting Marks and a workbook's
  Formula Bar. The editor adds Ruler among them for a PDF, a deck and a word
  document. The views, the scroll, Gap, Layers, Notes and Formula Bar show
  their names beside their icons. Word's page controls grey out while it
  shows pageless.
- A word document's formatting marks show in view mode too, from the View
  tab or Ctrl+Shift+8, and `setShowFormattingMarks` is the viewer's as well
  as the editor's.
- A `.csv` opened without a `delimiter` whose first records no delimiter
  splits alike, or more than one does, asks the reader what splits its
  fields before it opens: a dialog shows its first lines, the delimiter
  picked marked in them, and offers Comma, Semicolon, Tab, Vertical bar and
  Other, the likeliest picked. Its `translations` keys are `delimiter.*`.

#### Changed

- A host serving the engine itself, at `wasm.baseUrl`, serves its
  `geography/` too, beside `wasm/` and `fonts/`: without it, a region map with
  no geography of its own draws no countries.
- A `.csv` opened without a `delimiter` is split by the comma, semicolon, tab or vertical bar that
  splits its first records alike, else the one that splits its first record
  into the most fields, where only a comma or a semicolon was tried, on the
  first record alone.
- The ribbon's commands show their icons alone, each named in its tooltip,
  where the Insert tab's tools, New Slide and the crop controls showed their
  names beside their icons. The View tab's controls keep their names.
- The Annotate tab's Highlight, and a highlight's comments, show a highlighter
  pen alone, where it stood over a bar like the Color dropdown beside it.
- The Annotate tab's Fill, Color and Opacity sit in one group, in that order,
  where Color led and Opacity stood apart from the other two.
- A dropdown's or split button's chevron sits 4px from its icon and meets its
  right edge, where it kept 3px clear on each side, so the button is 5px
  narrower.
- The View tab's views, Normal and Notes Page or Pages and Pageless, and how
  the pages scroll are each one segment button: its choices butt together,
  square but for its two rounded ends, one of them pressed.
- The view controls (page navigation and zoom) no longer carry the view
  settings button: its Scroll, Layout, Rotation and Page Gap are on the View
  tab, and with the toolbar hidden only the options and calls set them. Its
  `translations` keys, `viewMode.*`, are gone; the View tab's are
  `command.*` and `pageLayout.*`.
- The toolbar's first button, which shows or hides the side panel, shows a
  window with its panel and an arrow the way a click moves it, and is named
  Show Side Panel or Hide Side Panel, where it was a ☰ named Menu. Its last
  button, the menu of Search, Comments, Print and the rest, is the ☰ named
  Menu, where it was a ⋯ named More. The `translations` keys
  `toolbar.showSidePanel` and `toolbar.hideSidePanel` name the first,
  `toolbar.menu` the last; `toolbar.more` is gone.

#### Fixed

- A text file, or a word document opened pageless, keeps the gaps between
  its pages once shown in Pages, where they butted together until the gaps
  were turned off and on again.

### udoc-node

#### Added

- A Markdown file opens as a word document, its format named `"md"`, and
  `saveToBytes("md")` saves it, or any word document, as Markdown.
- An HTML file opens as a word document, its format named `"html"`, and
  `saveToBytes("html")` saves it, or any word document, as HTML.
- An email message opens as a word document, its format named `"eml"`.
- A Word, PowerPoint or Excel template, slide show or macro-enabled file
  opens as one: `sourceFormat` names it (`"docm"`, `"dotx"`, `"dotm"`,
  `"pptm"`, `"potx"`, `"potm"`, `"ppsx"`, `"ppsm"`, `"xlsm"`, `"xltx"` or
  `"xltm"`), where it named the `.docx`, `.pptx` or `.xlsx` it varies, and
  `saveToBytes` saves a document as any of its doc type's: a `"delta"` keeps
  a macro-enabled file's macros, a `"rewrite"` drops them.

#### Changed

- A CSV opened without a `delimiter` is split by the comma, semicolon, tab or vertical bar that
  splits its first records alike, else the one that splits its first record
  into the most fields, where only a comma or a semicolon was tried, on the
  first record alone.

### udoc-cli

#### Added

- A `.md` or `.markdown` input opens as a word document, and `udoc save`
  saves a word document to a `.md` or `.markdown` `--out`.
- An `.html` or `.htm` input opens as a word document, and `udoc save`
  saves a word document to an `.html` or `.htm` `--out`.
- An `.eml` input opens as a word document.
- `udoc save` saves to a template's, a slide show's or a macro-enabled file's
  `--out`: `.docm`, `.dotx`, `.dotm`, `.pptm`, `.potx`, `.potm`, `.ppsx`,
  `.ppsm`, `.xlsm`, `.xltx` or `.xltm`.

#### Changed

- A `.csv` input without `--delimiter` is split by the comma, semicolon, tab or vertical bar that
  splits its first records alike, else the one that splits its first record
  into the most fields, where only a comma or a semicolon was tried, on the
  first record alone.

#### Fixed

- `udoc save` rewrites a document whose `--out` names another of its doc
  type's formats — a `.docx` saved as a `.dotx`, a `.csv` as an `.xlsx`, a
  `.md` as a `.docx` — where it failed, trying to save over the original.

### udoc-server

#### Added

- `GET /documents/:id/file.md` saves a copy of a word document as Markdown.
- `GET /documents/:id/file.html` saves a copy of a word document as HTML,
  and `POST /documents?format=html` imports one.
- `GET /documents/:id/file.<ext>` saves a copy as a template, a slide show
  or a macro-enabled file, `<ext>` one of `docm`, `dotx`, `dotm`, `pptm`,
  `potx`, `potm`, `ppsx`, `ppsm`, `xlsm`, `xltx` and `xltm`.

#### Changed

- A CSV imported without `?delimiter=` is split by the comma, semicolon, tab or vertical bar that
  splits its first records alike, else the one that splits its first record
  into the most fields, where only a comma or a semicolon was tried, on the
  first record alone.

### udoc-demo

#### Added

- Open File takes a `.md` or `.markdown` file, an `.html` or `.htm` file,
  an `.eml` file, and a Word, PowerPoint or Excel template, slide show or
  macro-enabled file.

#### Removed

- `?document=<id>`, which opened a document udoc-server keeps and joined its
  collaboration through the dev server's `/documents` proxy. `npm run dev` no
  longer runs udoc-server beside the demo.

## [0.8.8] - 2026-10-29

Built on `@docmentis/udoc-wasm` 0.8.10.

### All packages

#### Added

- A word document's footnotes and endnotes show, numbered as Word numbers
  them: a page's footnotes under a separator at its foot, and endnotes after
  their section or at the end of the document.

#### Fixed

- A word document's superscript and subscript text, a note's number among
  them, takes the size and the rise its font gives it, as in Word, where every
  font's was set alike.
- A slide's picture background takes the colour effects the deck gives it, a
  duotone in the slide's colour among them, where it showed the plain picture.
- A workbook's chart saved with no values cached for its data draws them from
  the cells it names, where it drew nothing.

### udoc-viewer and udoc-editor

#### Added

- A workbook has a formula bar above its grid: the Name Box, the active cell's
  reference, and its contents, `=` and its formula or its value. Its bottom
  edge drags it taller, the contents wrapping in it while the Name Box stays
  at the top. The `showFormulaBar` option hides it.
- A workbook's active cell moves with the keyboard: an arrow moves it, Shift
  extends the selection, Ctrl or Cmd jumps to the edge of the data, and Enter
  and Tab step down and right (Shift back). A workbook opens with its active
  cell selected, and a sheet shown from its tab comes back scrolled as it was
  left, with the cells it was left with selected, or, the first time, from its
  top with the active cell its file keeps, A1 where it keeps none.
- The people button's menu has a Show Collaborators' Pointers switch, on to
  start with, that hides the pointers the others share. The
  `showPeerPointers` option and `setShowPeerPointers` set it.
- A colour menu's More Colors… shows a picker in place of its swatches, for
  any colour: a saturation and brightness square over a hue strip, the hex
  they make, which can be typed instead, and an eyedropper where the browser
  has one. OK applies it and adds it to Recent Colors; Cancel goes back to the
  swatches.
- A word document has a View tab that shows it as Pages, or Pageless: its body
  flowed to the pane's width on one page as tall as its text, with no headers,
  footers or page breaks, wrapping again as the pane or the zoom changes. A
  document saved in Word's Web Layout opens pageless. While it shows pageless
  the view controls are zoom alone: the page navigation, the view settings and
  the fit options come back with its pages.
- A `.txt` file opens, as a word document shown pageless, in Courier New.

#### Changed

- The people button's Share My Pointer switch is named Show My Pointer.
- A word document's Show Formatting Marks is on its View tab in the editor,
  after Pages and Pageless, where it was on its Text and Home tabs.

#### Fixed

- The selection moves with what it selects when a web font the document uses
  lands after it is shown: text that reflows, or a workbook's cells, whose
  columns and rows the font sizes.
- A menu's on/off switch stands clear of its label, where it sat almost
  against it in a menu no wider than that row.
- A workbook's sheet tabs end on one line, where a tab filled in its sheet's
  colour stood a pixel lower than the open one, and the open tab's colour
  tints its folds too.

### udoc-editor

#### Added

- A workbook's cells are typed into as in Excel. A typed character starts an
  entry in place of what the cell holds, and F2, a double-click or a click in
  the formula bar edits its contents. What is typed shows over the cell in its
  font, widening across the columns beside it, and in the formula bar; an arrow
  saves it and moves, or in an edit moves the caret, F2 switches between the
  two. Enter saves and steps down, Tab right, Ctrl or Cmd with Enter saves into
  every selected cell, Alt with Enter breaks the line, and Escape drops it.
  Showing another sheet saves it too. Each save is one undo step, and a
  formula that doesn't parse says so under the formula bar, the entry left
  open and its sheet shown. Delete clears the selected cells, and
  Backspace starts an empty entry.
- A workbook's sheets are edited from their tabs. ⊕, beside the list of
  sheets, inserts a worksheet after the current one and shows it, and Shift
  with F11 inserts one before it. A
  right-click on a tab opens its menu: Insert Sheet, Delete, Rename, Tab Color
  in Excel's standard colours, Hide, and Unhide for each hidden sheet. A
  double-click on a tab renames it there, a name Excel refuses saying why above
  it, and a tab dragged along the strip moves its sheet. Each is one undo step,
  a delete's too, and the sheet shown stays shown or, deleted or hidden, gives
  way to the next one. A rename rewrites the formulas naming the sheet, and a
  delete turns them to `#REF!`.
- An image is edited in place. Its Home tab turns the current page, or the
  pages picked in the thumbnails, left or right, and flips them horizontally
  or vertically. Crop frames the part of the
  page to keep, dragged by its corners, edges and middle and kept to an aspect
  ratio if one is picked (Original, Square, 4:3 or 16:9); Apply or Enter crops
  it, Cancel or Escape leaves it, and Reset takes an earlier crop away to show
  the whole image again. Image Size sets the size in pixels the page shows and
  saves at, its aspect ratio kept unless unlocked. Each is one undo step, and
  a save writes the image with them applied.
- Shapes are drawn over an image from its Insert tab: a rectangle, an ellipse,
  a line or an arrow, outlined in red and unfilled. The Shape tab colours and
  arranges them, a double-click in a rectangle or an ellipse types a label in
  it, which the Text tab formats and a double-click selects a word of, and a
  save draws them into the image. Turning, flipping, cropping or resizing the
  image carries them with it, a label still reading forwards.
- An image's thumbnails pick whole pages, as a PDF's do: a right-click rotates
  or deletes them, or in a TIFF duplicates them, a drag moves them, and Delete
  deletes them, an image keeping one page.

#### Fixed

- A Line colour, weight or dash picked for a shape keeps its arrowheads, where
  it took them away.
- Fill and Line colour a word document's drawing, where they did nothing.
- New Slide shows the slide layouts again, where it showed the slides' notes
  pages in their place, stretched, and nothing past the deck's last slide.
  Each shows in the shape of the deck's slides, where a deck that isn't 16:9,
  a 4:3 or a portrait one, had them stretched to 16:9.

### udoc-node

#### Added

- A plain text file opens as a word document, its format named `"txt"`, and
  `saveToBytes("txt")` saves it as text again, a line for each paragraph.

### udoc-cli

#### Added

- A `.txt` input opens as a word document, and `udoc save` saves it to a
  `.txt` `--out`.

### udoc-server

#### Added

- `GET /documents/:id/file.txt` saves a copy of a text document as text.

#### Changed

- A collaboration answers a join with its version and the edits the client
  lacks, and no presence: the server is no peer, and a joiner learns the
  others from their own, each sent whole within its 10 s refresh.

## [0.8.7] - 2026-10-28

Built on `@docmentis/udoc-wasm` 0.8.9.

### All packages

#### Fixed

- A presentation saved by `"rewrite"` keeps its speaker notes, its notes
  master and its sections, and its hidden slides stay hidden, where the save
  dropped them all and showed every slide.

### udoc-viewer and udoc-editor

#### Added

- A presentation's hidden slides, which its slide show skips, show faded in
  the thumbnails, their number struck through.
- A presentation's sections head their slides in the thumbnails. Each header
  folds its slides away or back, and counts them while they're folded; Left
  and Right fold the section of the slide the arrow keys are on.
- A presentation's speaker notes show in a panel under its slides while they
  show one at a time, the current slide's, and their text is selected and
  copied there. Dragging its top edge resizes it, down to the edge itself,
  which closes it. A click on that edge, or the View tab's Notes, opens it at
  its default height and closes it to its edge. It starts closed; the
  `showNotesPanel` option starts it open, `openNotesPanel()` and
  `closeNotesPanel()` open and close it, `notesPanelOpen` says whether it is
  open, and `notesPanel:changed` fires when that changes.
- A presentation shows as notes pages, the page each slide's notes print on
  with the slide drawn above them, from the View tab's Notes Page, and as its
  slides again from Normal, each opening on the slide the other showed. The
  thumbnails stay its slides, and the notes panel shows in Normal only. The
  `presentationView` option opens decks in either, `setPresentationView()`
  switches, `presentationView` says which shows, and
  `presentationView:changed` fires when it changes.

#### Fixed

- Escape closes an open menu and nothing else, where it also closed the side
  panel, or put down the armed tool, behind it.
- A turned page's thumbnail shows the page turned, in its turned shape, where
  it was squeezed into the shape of the upright page: a PDF page with its own
  rotation, and every page while the view is rotated.
- A thumbnail under the pointer is ringed in gray, as a selected one is in the
  primary color: the hover tint alone was lost beside the page.
- Hovering a thumbnail shows in dark mode. The UI's text took the host page's
  color wherever a part of it set none of its own, and the thumbnails' hover
  was tinted with it, which on a host with dark text showed nothing in dark
  mode.

### udoc-editor

#### Added

- A PDF's pages and a presentation's slides are selected and edited in the
  thumbnails: a click selects a page, Ctrl+click (Cmd+click on a Mac) adds or
  removes one, and Shift+click selects the run from the last click, the arrow
  keys with Shift extending it. A right-click offers Insert Page, Duplicate
  Page, Rotate Right, Rotate Left and Delete Page (for a deck New Slide,
  Duplicate Slide and Delete Slide) on the selection, Delete deletes it, and
  dragging lifts the selected pages out of the thumbnails, stacked, and moves
  them to where they're dropped, in order. Each edit is one undo step, and the
  view follows the pages it leaves selected.
- New Slide shows with slides selected in the thumbnails, and adds the slide
  after the last of them.
- A presentation's speaker notes are edited in the notes panel: a click places
  the caret, writing a slide's notes if it has none yet, as one undo step, and
  the Text tab formats them. They're edited on the notes pages alike, where
  Insert Image is off: it inserts onto the slide.
- Hide Slide in the thumbnails' menu hides the selected slides from the slide
  show, and shows them again when every one is hidden, in one undo step.
- A presentation's sections are edited in the thumbnails. A click on a
  section's header selects it, Ctrl+click and Shift+click as on slides, and a
  double-click edits its name. A right-click offers Rename Section, Move
  Section Up and Down, which take its slides along, Collapse All, Expand All,
  Remove Section, which leaves its slides to the section before it, as Delete
  does (so not on the first section while others remain), Remove Section &
  Slides, and Remove All Sections, which keeps every slide. Add Section in the
  slide menu starts an untitled section at the selected slides and edits its
  name. Dragging a header lifts the selected sections out of the thumbnails
  and moves them, with their slides, to where they're dropped between two
  others. Each edit is one undo step.
- Slides dropped just under a section's header join that section, at its top,
  and slides dropped on an empty section's header join it.
- New Slide with a section selected adds the slide at the end of that section,
  an empty one too.

#### Fixed

- Duplicate Slide copies the slide's speaker notes, where the copy had none.
- A presentation saved after slides are added, duplicated, deleted or moved
  keeps its sections in step with them, where an added slide was saved in no
  section and a deleted one stayed listed in its own.

## [0.8.6] - 2026-10-27

Built on `@docmentis/udoc-wasm` 0.8.8.

### All packages

#### Fixed

- Text in an SVG, EMF or WMF image draws in the fonts the image names, where
  the viewer and the editor drew none of it, leaving a metafile's tables and
  an SVG's labels blank, and udoc-node drew it in whatever font the machine
  had installed.
- A shape's text set in columns, once it overflows them, is leveled across
  them as PowerPoint does, each column as deep as its share needs, where the
  first column filled to the foot of the box and the rest of the text spilled
  into the last, far past it.
- A doughnut chart's data label moved from its place on the ring lands where
  PowerPoint puts it, where it landed farther out, as if moved from the ring's
  outer edge.

### udoc-viewer and udoc-editor

#### Fixed

- With several pages to a screen, `currentPage` and the page box give the
  first page at the top of the scroll and the last at its end, and the first
  page of a document that fits the screen, where they gave the page nearest
  the middle of the screen: a presentation opened in a tall pane started on
  slide 2, and the editor inserted, pasted and added slides there.

### udoc-editor

#### Added

- The ruler lights up the span the selection covers, across the top and down
  the side: a selected object's, an annotation's or a block of table cells'.
  It follows a move or a resize as it's dragged.
- While text is being edited, the ruler measures from its margins, as Word's
  does: the text area lights up between the darker margins of the page or the
  text box, and the paragraph the caret is in shows its indents (the first
  line's marker along the top edge, the left and right indents' along the
  bottom) and its tab stops, a mark for each by its alignment. Word documents
  and presentations show indents and tabs; a PDF text object shows its
  margins. Text turned on the page shows none of them.
- The ruler's margin edges, indent markers and tab stops can be dragged, as
  in Word: a dashed line follows the drag across the page, the drop lands on
  the nearest sixteenth of an inch (hold Alt to place it freely), and each
  drop is one undo step. A margin edge sets a Word section's page margins, a
  slide shape's text insets or a PDF text box's side; the indent markers and
  tab stops set the paragraphs'. A marker the selected paragraphs disagree on
  stays put.

#### Changed

- The ruler ticks eighths of an inch where the zoom leaves room for them, and
  thins its figures out to every 2, 5 or more inches as it zooms out, where it
  ticked quarters and numbered every inch at any zoom. Its ticks land whole on
  the screen's pixels, each as sharp as the next at any zoom or display scale.
- A presentation's ruler counts from the left edge of the text, inside the
  text box's margin, while that text is being edited, and a PDF's from the
  text object's own box, where they counted from the shape's or the object's
  origin.

## [0.8.5] - 2026-10-27

Built on `@docmentis/udoc-wasm` 0.8.7.

### udoc-viewer and udoc-editor

#### Fixed

- The search results group a presentation's matches by slide, where they
  named each group for a sheet, and a workbook's by sheet, where one with a
  single sheet grouped them by page.
- In a presentation's warped text, bent into an arch or a wave, a selection
  and a search match highlight the glyphs, the editor's caret sits among them,
  and a click or a drag picks the text under the pointer, where all of them
  landed on the text as laid out before the bend. A line that doesn't wrap
  highlights across all its text, even where it hangs past its box.
- Text in a font installed on the user's machine (`enableCanvasFonts`) bends
  with a text warp and draws its effects, 3-D and perspective, where a warped
  box in that font drew straight, a run of it among other fonts vanished, and
  its effects drew nothing.

### udoc-editor

#### Added

- A shape's text warp shows its adjust handles beside its outline's, and a
  drag on one reshapes the warp: an arch's sweep, a wave's height. A shape's
  adjust handles also stay, and drag, while its text is being edited.

## [0.8.4] - 2026-10-26

Built on `@docmentis/udoc-wasm` 0.8.6.

### udoc-viewer and udoc-editor

#### Added

- `enableAnnotation: false` keeps the user from annotating a PDF, and
  `enableFormFilling: false` from filling in its form, where the license
  allows both: the Annotate tab is gone, comments and annotations are there to
  read, and a press on a form field selects as on the page.
  `addPageAnnotation` and the rest still change the annotations.
- `--udoc-canvas-guide-background` sets the fill of the guide, the ruler or a
  spreadsheet's row and column headers, and
  `--udoc-canvas-scrollbar-background` that of the scrollbars beside a page.

#### Changed

- The guide and the scrollbars beside a page take the toolbar's color,
  `--udoc-color-surface-container`, by default, where they took the canvas's,
  so `--udoc-canvas-background` no longer recolors them.
- A scrollbar's thumb keeps 2px clear of its track's ends, as it does of its
  sides, so it no longer touches the view's edge or the corner where the two
  scrollbars meet.
- In a PDF or a presentation, the page count beside the page number, the
  pages it accepts and the thumbnails cover every page from the open, where
  they grew as pages composed ahead, and `pageCount` is the document's total.
- A presentation opens one slide at a time, in the `"spread"` scroll mode,
  where it opened scrolling continuously. The `scrollMode` option and
  `setScrollMode` set the scroll mode every document opens in, `null`
  restoring each doc type's own, and the view settings' Scroll section picks
  one for the open document alone, where its pick held for every document
  opened after.
- `document:edited` carries `pageCount`, the document's page count, for
  `composedPageCount`, and udoc-editor's `pageActions` and `pageInserts` take
  a `pageCount` option for `composedPageCount`.

#### Fixed

- In a PDF or a presentation, following a link, an outline item or a page
  number to a page not composed yet lands at once, where the viewer froze
  until every page before it had composed. Composing ahead asks for only the
  pages it adds, so its steps no longer slow down as a long document fills in.
- In a PDF whose text is set in a Type 3 font, as bitmap text often is, a
  selection highlights the lines it covers and a drag from between two lines
  selects them, where its lines had no height to highlight or to pick.
- A PDF page drawn from thousands of small pieces of text scrolls smoothly
  with the pointer resting on it, where each frame stalled on finding the text
  under the pointer.
- A link still being followed when the viewer is destroyed no longer logs
  "following a link failed".

### udoc-demo

#### Added

- `?sample=` opens the demo on a sample, by its file's name
  (`?sample=james-webb-space-telescope.pptx`), and the address keeps it in
  step as the sample changes.
- Co-edit shows it is preparing while it loads the whole document into the
  collaboration service both editors share, which takes longer than opening
  it in View or Edit.
- The Options dialog turns annotating and form filling off, under Features
  with copy, and groups the toolbar and view items under UI.

#### Changed

- Switching the mode or the document adds an entry to the browser's history,
  so Back returns to the one before.

## [0.8.3] - 2026-10-25

Built on `@docmentis/udoc-wasm` 0.8.5.

### udoc-viewer and udoc-editor

#### Fixed

- A document opened where another was open draws at once, where it stayed
  blank until the view changed size.
- A document opened where another was open scrolls whole, where a scroll
  redrew only the strip it brought into view and left the rest as it was.

### udoc-demo

#### Fixed

- The docMentis logo opens the site in the whole window, not inside the frame
  a page embeds the demo in.

## [0.8.2] - 2026-10-25

Built on `@docmentis/udoc-wasm` 0.8.4.

### All packages

#### Added

- A map chart shades its regions through a three-color scale, its middle color
  shown in the legend's bar as well, and labels each region with its name,
  placed as PowerPoint places it.

### udoc-viewer and udoc-editor

#### Added

- `exportToBytes("pdf")` exports the document as a PDF of its laid-out pages,
  and `exportPageToBytes(page, format)` a page as the bytes of a PNG,
  `{ png: { scale } }`, or an SVG, `"svg"`, as udoc-node's do. Both fetch the
  fonts the document names first, so none is drawn in a stand-in. A
  spreadsheet can't be exported to PDF yet.

### udoc-node

#### Added

- `exportToBytes("pdf")` exports the document as a PDF of its laid-out pages,
  in its own fonts, and `exportPageToBytes(index, "svg")` exports a page as
  SVG; both rejected before. A spreadsheet can't be exported to PDF yet.

#### Fixed

- `openRemote` with a `fetch` that answers in a Node `Buffer` gets the bytes it
  answered, where it threw, and stopped the process, on Node 21 and later.

### udoc-cli

#### Added

- `udoc render` writes a page as an SVG for an `--out` ending in `.svg`, and
  `udoc export <input> --out <file.pdf>` exports the document as a PDF of its
  laid-out pages.

#### Changed

- `udoc render` refuses an `--out` that isn't a `.png` or a `.svg`, where it
  wrote a PNG whatever the name.

### udoc-server

#### Added

- `GET /documents/:id/layout/pages/:index.svg` answers a page as an SVG, and
  `GET /documents/:id/layout/pages.pdf` the document exported as a PDF of its
  laid-out pages, `422 unsupported` for a spreadsheet.

#### Fixed

- A request that opens a kept document, for a page image, its page count or a
  saved copy, no longer stops the server.

### udoc-demo

#### Added

- Published to npm: a demo app showcasing udoc-viewer and udoc-editor.
- `?mode=view`, `edit`, `coedit` or `ai` opens the demo in that mode.

## [0.8.1] - 2026-10-24

Built on `@docmentis/udoc-wasm` 0.8.3.

### All packages

#### Added

- Emoji draw in color, from a font's color glyphs; one the document's fonts
  lack, or sets in Segoe UI Emoji or Apple Color Emoji, draws in Noto Color
  Emoji.
- Saving a DOCX, PPTX or XLSX keeps its edits, by `"delta"`, over the
  original, or `"rewrite"`, as a new file. A delta save gave back the original
  unchanged, and a rewrite was refused.

#### Changed

- A web font one provider can't supply is ordered from the next at once,
  without laying every page out again first.
- A `.udoc` package saved by 0.8.0 from a PPTX no longer loads a slide holding
  a link that jumps to a slide by its number, and a link into another deck
  opens it a slide later.

#### Fixed

- An emoji with a variation selector, such as ❤️, draws instead of leaving a
  gap, and a keycap such as 1️⃣ draws its digit once, not twice.

### udoc-viewer and udoc-editor

#### Added

- `goToSheet(sheet)` shows a workbook's sheet, by its 0-based index or its
  name, and resolves once it has painted; `sheetCount`, `currentSheet` and the
  `currentSheet:changed` event follow it, and an overlay frame's `sheet` says
  which sheet the frame shows.
- `sheets` lists a workbook's sheets, each with its name, visibility and tab
  color; `sheets:changed` fires as each sheet's color becomes known.

#### Changed

- A page is a 0-based index throughout the API: `goToPage`, `currentPage`,
  `currentPage:changed`, `renderPage` and `PrintOptions.pages` now count from
  0, as the annotation calls and `viewport:changed` already did.
- A hidden sheet has no tab, as in Excel, where only a very hidden one had
  none; and a workbook opens on the sheet it was saved showing, or its first
  visible one, rather than always its first.
- What the reader does — a sheet tab, a page turn, an edit — runs ahead of
  background work: web fonts, thumbnails, composing ahead and loading a
  workbook's other sheets, in that order. Background work waits, too, until the
  reader has paused for a moment, so scrolling, hovering or typing never lands
  behind it. A reader waits at most for the one background step already
  running, and its paint comes before the next.
- A large worksheet paints once it has loaded, without laying out every row
  first: the rows on screen are laid out for the first paint, and the rest in
  the background while the reader pauses. Issue #2's 32,863-row sheet paints
  in about 2 seconds, from about 20.
- A large worksheet no longer lays out every row again when a web font changes
  its rows' or columns' sizes, or before a jump into it.

#### Fixed

- A page narrower than the view, which shows centred, paints once per wheel
  step and relayout, not twice.

## [0.8.0] - 2026-10-23

Built on `@docmentis/udoc-wasm` 0.8.2.

### udoc-viewer

The viewer is rebuilt on the docMentis engine's new architecture: each
document renders in a worker, on one canvas, and the viewer is built on
`@docmentis/udoc-ui`, the document UI the docMentis packages share. Its API
changed;
[API-COMPARISON.md](packages/udoc-viewer/API-COMPARISON.md) maps every export
of 0.7 to what 0.8 offers in its place.

#### Added

- Form filling in PDFs, and audio and video playback.
- TSV and PSV files, opened as CSV is, and CSV files split by semicolons.
- Annotate tools: highlight, underline, strikeout, squiggly, note, text box, 14
  standard stamps, pen, and the rectangle, ellipse, line, arrow, polygon,
  polyline and cloud shapes.
- Comment replies, edits and deletion in the Comments panel.
- `renderPage(page, { scale })`, `goToNextPage()`, `goToPrevPage()`,
  `setFullscreen()` and `isFullscreen`.
- `open`'s `password` option, for a host that holds a document's password.
- An annotation with `ephemeral: true` is shown but never saved or printed.
- `setOverlay` draws any number of overlays over the pages.
- `showDeveloperButton`: diagnostics in the toolbar's menu.

#### Changed

- `UDocViewer.create(container, options)` replaces `UDocClient.create` and
  `client.createViewer`; `load` is `open`, which takes a URL, a `Blob` or
  bytes.
- Options say what they show rather than what they hide: `showToolbar: false`
  for `hideToolbar: true`, `showDownloadButton: false` for
  `disableDownload: true`, and so on.
- Events are named for what happened, ending in `ed` or `ing`: `page:change`
  is `currentPage:changed`, `download` is `document:downloaded`, `print` is
  `document:printed`, `annotation:add` is `annotation:inserted`, and so on.
- `currentPage` keeps its name; `pageCount` counts the pages laid out so far.
- The annotation calls and events take the engine's `Annotation` type and find
  an annotation by its `name`. Their events fire for undo and redo too.
- The engine is located with `wasm: { baseUrl, cdnUrl }`, and falls back to
  jsDelivr by default. The worker starts from a blob, so a Content Security
  Policy needs `worker-src blob:`.
- `locale` and `translations` are options of `create`, and `translations`
  takes the UI's keys (`Messages`). The built-in languages are 0.7's
  eleven; a Traditional Chinese tag such as `zh-HK` now reads Traditional
  Chinese rather than Simplified.
- Supported browsers: Chrome and Edge 91, Firefox 105, Safari 16.4 and later.
- The chrome is neutral gray, and its CSS variables are renamed:
  `--udoc-color-*` for every color it uses, `--udoc-color-primary` for your
  brand color, and a fill per region such as `--udoc-toolbar-background`.

#### Removed

- ico, tga, ppm, hdr, exr and qoi images.
- The fonts panel, slide transitions and animations, and the spreadsheet's
  paged view.
- `getOutline`, `getPageText`, `getPageInfo`, `getFontUsage`, `metadata`,
  `renderThumbnail` and `renderRegion`.
- The document utilities: `compose`, `splitByOutline`, `extractImages`,
  `extractFonts`, `parseFontInfo`, `compress` and `decompress`.
- The setters for chrome the options now fix at creation, such as
  `setToolbarVisible`.

### udoc-ui, udoc-editor, udoc-node, udoc-cli and udoc-server

The first release of each.
