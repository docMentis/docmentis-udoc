# UI Controls

The chrome has one of each control, in `udoc-ui/src/app/components/`, for its panels, its
dialogs and its menus, the editor's too. A browser's own look and open as the system has
them, so the chrome uses none: no `<select>`, and no spin buttons of an
`<input type="number">`. A PDF's form field is the exception, being the document's own.

## Where a menu opens

`placement.ts` has the one rule for a menu that floats over the page (`menuPlace`):

- Under its button, 4px off, their left edges in line, or their right edges where it
  would run past the app's right.
- Over the button where it doesn't fit under it and there is more room above.
- Never on the button. One taller than its room scrolls.
- With the button as its panel scrolls, closing once that is out of sight. A trackpad
  scrolls a little under many a press, so any scroll closing it would shut it at once.

A dropdown floats with `floats: true` (`createDropdownButton`), as one in a panel or a
dialog has to: their edges would cut it off. The shared context menu opens at a point for a
right-click (`openContextMenu`) and hangs from a button for a press of one
(`openMenuFrom`), which a second press closes.

## A menu's keys

`createMenuController` (`framework/menu.ts`) has them for every panel whose role is `menu`
or `listbox`, so a new menu has them by being one.

- **A menu opened by a key takes the focus**, on the item marked as the current one, by
  `aria-checked` or `aria-selected`, else on the first. One opened by the mouse leaves the
  focus where it was, so nothing looks different, and the first arrow or letter goes in.
- **The arrows go by where the items stand** (`menuStep`), not by what kind they are: down
  a list, along a row of buttons, across a grid of colors. A list goes round at its ends and
  a grid doesn't. Home, End and letters go through them all.
- **Right, Enter or Space opens a fly-out** and goes into it. Left or Escape goes back to
  its row.
- **Escape, Tab and choosing an item close the menu**, and the focus goes back to its
  button, or for a context menu to what had it. An edit then takes it to the document, as
  in Office.
- **A number's field keeps its own arrows.** The menu's pass over it, or going down a menu
  would change the number. Tab goes to it, and to each item in turn in a menu that has one.
- **Items built anew while the menu is open** keep the focus on the one of the same name.
  Until it closes, the document's typing field doesn't take the keyboard back
  (`menuHasKeyboard`).

- **Every item says what it is.** `createMenuItem` makes a `menuitem` unless told another
  role, and one marked as chosen is a `menuitemradio` or a `menuitemcheckbox`, as the look
  alone tells a screen reader nothing.
- **A divider in a menu is a row of its own** (`createMenuDivider`, or `separatorBefore` in a
  list of items), with the role `separator`: a border on the item after it would be seen and not
  heard. A listbox can't hold one.

The select and the font and size fields have `ownKeys`, as their field keeps the focus.

## Choices outside a menu

A control is what its role says, with the keys of that role, or it is a plain button.

- **One of a few is a radio group** (`wireRadioGroup`): a segment button, the tiles of a
  gradient, Portrait and Landscape. Tab stops at the one picked, and an arrow picks the next,
  round at the ends. Up and Down go by rows where there are several (`radioStep`). On the
  ribbon the arrows go from tool to tool and pick nothing: Enter does.
- **A grid of pictures is a listbox**, as the slide layouts are: one stop for Tab, arrows by
  where the items stand (`setupRovingTabindex` with `menuStep`), and Enter picks.
- **A tool that stays on says so** with `aria-pressed`. A dropdown whose menu has the tool
  says it with `aria-current`, as pressing it opens the menu.
- **A tablist holds tabs alone.** The ribbon's More Tabs button is beside it, and the same
  arrows reach it.
- **The search results are a listbox that has the focus itself** and names the current one
  (`aria-activedescendant`), as the thumbnails are. The arrows make the next current. Each
  page's are a group named by it.

## The Menu key and Shift+F10

Both open the context menu of what has the focus, with the first command that can be used
focused. `menu-key.ts` says what the keys are.

- **Everything listens to `contextmenu`**, the one event a browser makes of these keys as of
  a right-click, at the element with the focus. On a Mac most make none, so there the shell
  makes it (`askForMenu`). A new context menu needs no listener for keys.
- **`madeByKey` tells a key's event from a pointer's.** A menu opened by a key takes the
  focus, and where the event is at a list and not at an item, it is for the item the list
  stands at, as the thumbnails and the animations do.
- **On the document the selection stays as it is**, where a right-click may pick what is
  under it. The menu stands under the caret, under the end of the text selected, or in the
  middle of the cells or shapes selected (`menuPoint`), and in the middle of the view where
  none of that shows. In a table it has the table's commands, which are in no other menu.
- **Where nothing can be chosen** the menu itself takes the focus, so a screen reader says
  it is there.
- A control without a context menu leaves the key to the browser, as a text field's own.

## Keeping the focus

A browser takes the focus off an element that is disabled or taken away, and the next Tab
starts from the top of the page. So a command leaves the focus where it was, or gives it to
the document where that is what the key is for.

- **An edit gives it to the document**, as in Office, from a button or a menu, and so does a
  selection made here, a sheet, a mode or a display of tracked changes picked (`takeKeyboard`
  in `Canvas.ts`). Every edit made here goes through the shell's `commit`, which does it. A
  field, a list and the Format panel keep the focus (`mayTakeKeyboard`).
- **What comes by itself leaves it** with the control that has it: another person's edit or
  selection, an agent's tool, a document opening, a match or a comment on another sheet.
- **A button that turns itself off** goes through `setDisabled` (`a11y.ts`): Next on the
  last page, Undo with nothing left. While it has the focus it is only marked as disabled
  and does nothing, and it is disabled for good once the focus leaves.
- **A row with one stop for Tab** (`setupRovingTabindex`) remembers the item that had the
  focus. Its `refresh`, called after the items are built anew, gives the focus back to the
  one of the same name.
- **A text field in such a row** keeps Home, End and the arrows for its caret. From the end
  of its text an arrow goes on along the row, or a keyboard couldn't get past the field, but
  not with something typed in it (`movesCaret`).
- **A control that shows its state on its button** changes that button and doesn't build
  another, as the switch between modes does.
- **Enter in the page, zoom, font and size fields** goes to the document, as in Office. A
  page or zoom that can't be gone to stays in its field, selected. Enter in a field of a
  panel stays there.

## Tab in and out of the document

The document has one stop for Tab: the hidden field that takes the typing
(`HiddenTextInput.ts`) where the document has use for the keys, else the canvas's host.

- **Tab goes on to the next control, and Shift+Tab back**, with a shape selected, text
  selected in the viewer, or nothing. The field takes the focus back only from a press on
  something in the canvas, such as a page's button, and never from a key or a screen reader.
- **In text and in a grid Tab is the document's**: it types a tab or goes to the next cell,
  as in Word and Excel (`tab-keys.ts`, `cell-keys.ts`). F6 leaves them, which the field's
  description tells a screen reader.
- **The focus given to the host goes on to the field**, so code can focus either.

## Showing the focus

Whatever has the focus shows it with a ring, at 3:1 against what is beside it. The rules
under "Keyboard focus indicators" in `styles.ts` give one to every control, and
[ui-color-system.md](ui-color-system.md) says where it goes. A style that sets
`outline: none` gives the control something else that shows the focus.

- **The document has a ring inside its edges** where the focus came by a key: Tab, F6, Enter
  on a button that gives it to the document (`document-focus-ring.ts`). After a press there is
  none. Once a key types at the caret or moves it, the caret shows the focus in the ring's
  place, until no text is edited any more. Text selected from there with Shift keeps the
  ring away too, or it would come and go with each selection. A workbook keeps the ring, or it would come and go with
  each cell typed in. What marks the selection doesn't show the focus, as it looks the same
  while a control has it.
- **What shows only under the pointer shows with the focus too**, as the buttons beside a
  page do.
- **A button shows its tooltip** once the focus has rested on it for a moment, where the ring
  shows (`focus-tooltip.ts`), as most browsers show a `title` to the pointer alone. It says
  what the button's own words don't: the name of one with only an icon, or a shortcut. It is
  under the button, where a menu would hang, or beside one in a column, and any key or press
  takes it away. A button gets one by having a `title`, as `nameButton` gives it.
- **`:has()` stands in a rule of its own.** The oldest browsers we support don't know it, and
  drop the whole rule it is in.

## Telling a screen reader of a change

A screen reader reads what has the focus. What changes elsewhere is announced to it once, in a
few words: "Page 5 of 12", "Zoom 125%", "Undone", "Deleted", "Comment saved".

- **Nothing on screen is read out as it changes** but a refusal: the page field, the zoom and
  a count change too often. What is announced goes into a hidden element
  (`createLiveRegion`): the announcer's (`announcer.ts`), the loading screen's, the slide
  show's or that of a dialog's error.
- **Of several announcements in a row, the first and the last are read**, as while a key is
  held.
- **The announcer follows the view on its own.** A page, a sheet or a zoom is announced once
  the view has been at rest for half a second, so a scroll says the page it stops at and not
  those it passes. A zoom is announced only when it was asked for, not when the window's size
  changes a fitted one (`view-changes.ts`).
- **What the focus reads out isn't announced too**, as the page in the thumbnails.
- **An edit is announced by what `commit` is given**: "Deleted" for one that takes away what
  was selected, and nothing where the button's name says it all, as Bold. Typing in the text
  or the cells, and deleting there, isn't announced.
- **Anything else is announced where it is done**, with the shell's `announce`, as the mode by
  the editor.
- **Loading is announced once**, as its screen shows, and then "Opened". An open too quick for
  the screen isn't announced at all. The bar on it says how far it is.
- **A search from the panel is announced once it is over**, by how many it found and for what,
  and then each result gone to. The count on the panel grows in silence.
- **A slide show announces its slides** in the window with the keyboard, each once and not at
  every step of its animations.

## Ids

Several viewers and editors may be on one page, where a label, a mask or a screen reader
goes to the first element with the id it is given. So an id is never a fixed word, which
each of them would have: `uniqueId` (`unique-id.ts`) makes one, and the rows of a list add
their own to the end of it. A label around its field needs none.

## The language of the words

The UI's root names the language its words are in (`lang`, from `I18n.wordsLanguage`), so
that a screen reader reads them in that language's voice on a page in another. So do the
root under the loading screen and the presenter view's window.

- **It is the locale asked for, or English where English stands in** for a language we don't
  ship (`i18n/language.ts`). With a host's `translations` over that English we can't tell
  which it is, so the root names none and the page's holds.
- **What we don't translate says it is English**: the performance counter, and the engine's
  message where it is shown as it is, as under the formula bar.
- **A comment's date names the locale**, as `Intl` writes it in that even where the words are
  English.
- **The document's own words name no language**, such as a comment or a sheet's name, nor do
  a host's elements over the pages. They are taken to be in the UI's.
- **The language picks more than the voice.** The browser takes the font of Chinese, Japanese
  and Korean by it, and Firefox the decimal sign of a number's field.
- **The direction isn't set.** In Arabic the layout runs left to right, and each message is
  isolated in its own direction (`i18n/index.ts`).

## Dialogs

Every dialog shows on a layer over the UI, made by `createModalLayer` (`modal-layer.ts`)
from its element on the UI's root. The layer holds the keyboard, so a dialog has no keys
code of its own but Enter in a field, for OK.

- **All else on the root is inert** while it shows, for the keyboard, the pointer and a
  screen reader. The document can't take the keyboard back either, which it otherwise does
  after an edit.
- **Tab goes round in it.** The layer moves the focus itself, as Safari's own Tab passes
  over buttons. One that Escape can't close, as the one asking for a password, lets Tab
  out to the page around the UI, which a keyboard couldn't reach otherwise.
- **Its keys are its own.** The shell, which holds it, hears none: Escape closes the dialog
  and not the panel behind it, and Delete on a button of it deletes nothing. A list open in
  it takes Escape first.
- **Closing gives the focus back** to what had it, and for one opened from a menu to the
  menu's button (`focusAfterMenus`). An edit then takes it to the document, as in Office.
  The Link and Equation dialogs always go to the document.
- **One can show over another**, as a wait does over a dialog. The one on top has the
  keyboard, and gives it back to the one under it.

### What is wrong with a form

OK refuses what makes no sense: it never puts an old value back without a word. The dialog
stays open and says what it takes, as "Enter a number from 0 to 22", on a line made by
`createFormError` (`FormError.ts`).

- **The field at fault is marked as invalid**, tied to the message, and has the focus. Its text
  is selected, but for one of several lines. Two fields that only together make no sense are
  both marked, as a left and a right margin wider than the page.
- **Changing one takes the message away**, and the marks with it. Leaving one doesn't check it,
  and only the Equation dialog says what is wrong before OK, once the typing rests.
- **A screen reader hears the message once**: with the field as that gets the focus, or
  announced where it has it already, as after Enter in it.
- **An error moves nothing** where it has the room: a line is kept free for it, or it stands
  beside OK. On a narrow phone a long one makes the dialog higher.
- **What a number's field takes is one `NumberRange`** (`number-range.ts` in the editor), which
  the field is read and stepped in, and which words the message. `refuseNumbers` checks all of
  a dialog's.
- **Only dialogs do so**, and the popover of a binding. A field on the toolbar, in a menu or in
  a side panel goes back to the value it had, or to the nearest it takes, as in Office.
- **A refusal of the engine's**, of a formula or a sheet's name, shows by its field, which is
  marked and tied to it in the same way (`setInvalid`).

## Side panels and F6

- **A closed panel is inert.** It is only 0 wide, or beside the screen on a phone, so Tab
  and a screen reader would still find what is in it.
- **Closed with the focus in it, a panel gives that back** to what opened it, or to the
  document.
- **Its resize handle** is one part for both sides (`PanelResizeHandle.ts`), which says how
  wide the panel is as it's dragged, stepped or opened.
- **A row of tabs is one stop for Tab**, on the tab shown. The arrows go from one to the
  next, and Enter shows it.
- **The outline is a tree**, with one stop for Tab, at the item that last had the focus.
  The tree item's role is on the part of it that has the focus, which says its level, its
  place and whether it is open. Up and Down go through what is shown, Right opens an item
  and goes in, Left closes it and goes out, and Enter follows it. An edit that changes the
  headings leaves the focus with the same one (`outline-place.ts`).
- **F6 goes through the regions**, and Shift+F6 back: the toolbar, the ribbon, the left
  panel, the document, the floating page and zoom controls, the right panel and the status
  bar. It passes over one with nothing to focus (`stepRegion` in `shell.ts`).

## The select

`createSelect` (`Select.ts`) is a field over a list, with a browser's keys: the arrows,
Home, End, Page Up and Down, letters, Enter and Escape. The field keeps the focus, and a
screen reader hears a combo box and its options. In the list, the option a key goes to
has the focus ring, and the one picked the tint and border of what is selected. Set to
`undefined`, it shows its blank, as where several shapes differ.

## The font and size fields

`createComboBox` (the editor's `ComboBox.ts`) is a field one types in, over a list.

- **The field keeps the focus**, and Up, Down, Page Up and Page Down go through the list from
  the option the field holds (`createOptionKeys`). Up or Down opens it. Left, Right,
  Home and End stay with the text.
- **Enter takes the option the keys are on**, else what was typed. Typing lets go of the
  option, so what is typed is never replaced by one that only starts the same.
- **Escape closes the list**, and then leaves the field as it was. Tab closes the list and
  goes on.
- **Typing narrows the fonts.** Opened on a name half typed, the list starts narrowed.
- **Only the fonts in view are in the page**, and the one the keys are on, so each says its
  place and how many there are.
- The font box in Effect Options has the same keys over a list that is always open.

## The stepper

`createStepper` (`Stepper.ts`) puts up and down buttons in a number's field, and gives its
arrow keys the same steps.

- **A step goes to the next whole step**, as in Office: 1.2 seconds goes up to 1.25 and
  down to 1. Each field says its step: a quarter of a second or a point, a tenth of an
  inch, else 1.
- **A button held goes on stepping.** Each step is an `input` event and letting go is the
  one `change`, so a field that applies on `change` makes one edit of a press. The Format
  panel applies each step, in one undo step.
- **Cmd+Z after a step** undoes it in the document, as nothing is being typed.

## Text in a control

A label is written as text (`setLabel`), never as markup: many come from the document, a
shape's text or a sheet's name, and a document isn't to be trusted.
