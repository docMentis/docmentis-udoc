/**
 * Every string the chrome shows, by key: the shape of a language pack, and of
 * the `translations` option. A `{name}` in a string is a value filled in. A key ending in a plural category — `.one`, `.few`,
 * `.other`, … — is one form of a counted message, chosen by the count's
 * category in the language; `.other` is the one every language has, and the
 * rest are given where the language has them.
 */
export interface Messages {
    // Shared
    /** Cancel */
    "common.cancel": string;
    /** Save */
    "common.save": string;
    /** Close */
    "common.close": string;
    /** Delete */
    "common.delete": string;
    /** OK */
    "common.ok": string;

    // Numbers
    /** {percent}% */
    "format.percent": string;
    /** {points} pt */
    "format.points": string;

    // A key that runs a command, as a tooltip names it off a Mac
    /** Ctrl+{key} */
    "shortcut.control": string;
    /** Ctrl+Shift+{key} */
    "shortcut.controlShift": string;
    /** {label} ({shortcut}) */
    "shortcut.tooltip": string;

    // Regions
    /** Skip to document */
    "shell.skipToDocument": string;
    /** Toolbar */
    "shell.regionToolbar": string;
    /** Side panel */
    "shell.regionSidePanel": string;
    /** Document */
    "shell.regionDocument": string;
    /** Search and comments */
    "shell.regionSearchComments": string;
    /** Speaker notes */
    "shell.regionNotes": string;
    /** Gantt — a schedule's pane of bars on a timescale, beside its table */
    "shell.regionGantt": string;

    // Toolbar
    /** Document toolbar */
    "toolbar.label": string;
    /** Show Side Panel */
    "toolbar.showSidePanel": string;
    /** Hide Side Panel */
    "toolbar.hideSidePanel": string;
    /** Menu */
    "toolbar.menu": string;
    /** Search */
    "toolbar.search": string;
    /** Comments */
    "toolbar.comments": string;
    /** Print */
    "toolbar.print": string;
    /** Download */
    "toolbar.download": string;
    /** Dark Mode */
    "toolbar.darkMode": string;
    /** System Theme */
    "toolbar.systemTheme": string;
    /** Light Mode */
    "toolbar.lightMode": string;
    /** Fullscreen */
    "toolbar.fullscreen": string;
    /** Exit Fullscreen */
    "toolbar.exitFullscreen": string;
    /** Developer */
    "toolbar.developer": string;

    // The Developer dialog
    /** Show Performance Counter */
    "developer.performanceCounter": string;
    /** Overlay open / repaint timings (and rough fps) in the corner of the viewport. */
    "developer.performanceCounterDescription": string;
    /** Show Repaint Area */
    "developer.repaintArea": string;
    /** Outline the part of the canvas the latest frame actually repainted — the engine's dirty rect. */
    "developer.repaintAreaDescription": string;

    // The people button: the collaboration the document is in
    /** Co-editing */
    "collaboration.label": string;
    /** Co-editing Paused */
    "collaboration.paused": string;
    /** Reconnecting… */
    "collaboration.reconnecting": string;
    /** {name} (you) */
    "collaboration.you": string;
    /** Show Collaborators' Pointers */
    "collaboration.showPeerPointers": string;
    /** Show My Pointer */
    "collaboration.sharePointer": string;
    /** Pause Co-editing */
    "collaboration.pause": string;
    /** Resume Co-editing */
    "collaboration.resume": string;

    // Pointer tools
    /** Select */
    "pointerTool.select": string;
    /** Pan */
    "pointerTool.pan": string;
    /** Zoom */
    "pointerTool.zoom": string;
    /** Pointer Tool Options */
    "pointerTool.options": string;
    /** Pointer tools */
    "pointerTool.menu": string;
    /** Tool: {tool} */
    "pointerTool.tooltip": string;
    /** Pointer Tool: {tool} */
    "pointerTool.label": string;

    // Ribbon tabs
    /** Annotate */
    "ribbon.annotate": string;
    /** Present — the tab that plays a deck or a PDF over the screen */
    "ribbon.slideShow": string;
    /** View */
    "ribbon.review": string;
    "ribbon.view": string;

    // Ribbon
    /** Tool options */
    "ribbon.label": string;
    /** Tool tabs */
    "ribbon.tabs": string;
    /** More tools */
    "ribbon.more": string;
    /** More tabs */
    "ribbon.moreTabs": string;
    /** {label} options */
    "ribbon.paintOptions": string;

    // The rows of a tab's menu, by the group of commands on each
    /** Views — a heading over a document's views, as Pages and Pageless */
    "commandGroup.views": string;
    /** Scrolling — a heading over Single and Continuous */
    "commandGroup.scroll": string;
    /** Rotate — a heading over Rotate View Left and Right */
    "commandGroup.rotate": string;

    // Ribbon commands, by command id
    /** Undo */
    "command.undo": string;
    /** Redo */
    "command.redo": string;
    /** Highlight */
    "command.annotateHighlight": string;
    /** Underline */
    "command.annotateUnderline": string;
    /** Strikethrough */
    "command.annotateStrikeOut": string;
    /** Squiggly */
    "command.annotateSquiggly": string;
    /** Note */
    "command.annotateNote": string;
    /** Text Box */
    "command.annotateTextBox": string;
    /** Stamp */
    "command.annotateStamp": string;
    /** Pen */
    "command.annotatePen": string;
    /** Shapes */
    "command.annotateShape": string;
    /** Color */
    "command.annotationColor": string;
    /** Fill */
    "command.annotationFill": string;
    /** Opacity */
    "command.annotationOpacity": string;
    /** Normal */
    "command.normalView": string;
    /** Notes Page */
    "command.notesPageView": string;
    /** Slide Master — a deck's view of its slide masters and their slide layouts */
    "command.slideMasterView": string;
    /** Pages */
    "command.pagesView": string;
    /** Pageless */
    "command.pagelessView": string;
    /** Page Layout — a workbook's view of a sheet as the paper it prints on */
    "command.pageLayoutView": string;
    /** Tasks — a schedule's view of its tasks, a table beside a Gantt */
    "command.projectTaskView": string;
    /** Task Usage — a schedule's view of its tasks' work over time, a table of
     *  them and the resources on them, beside a grid of hours */
    "command.projectTaskUsageView": string;
    /** Network Diagram — a schedule's view of its tasks in boxes, joined by their
     *  dependencies */
    "command.projectNetworkDiagramView": string;
    /** Calendar — a schedule's view of its tasks as bars over the days of each
     *  month */
    "command.projectCalendarView": string;
    /** Resources — a schedule's view of its resources, a table */
    "command.projectResourceView": string;
    /** Resource Usage — a schedule's view of its resources' work over time, a
     *  table of them and the tasks they're on, beside a grid of hours */
    "command.projectResourceUsageView": string;
    /** Resource Histogram — a schedule's view of its resources' work over time
     *  as bars, against what each can do */
    "command.projectResourceHistogramView": string;
    /** Notes */
    "command.notes": string;
    /** Present — the Present tab's dropdown of the ways to start the show:
     *  From Beginning, From Current Slide (or Page) */
    "command.slideShow": string;
    /** From Beginning — a deck's slide show, from the first slide it shows */
    "command.slideShowFromBeginning": string;
    /** From Current Slide — a deck's slide show, from the slide shown */
    "command.slideShowFromCurrent": string;
    /** From Current Page — a PDF's presentation, from the page shown */
    "command.slideShowFromCurrentPage": string;
    /** Presenter View — a deck's slide show, from the first slide it shows,
     *  with the presenter view in a window of its own */
    "command.presenterView": string;
    /** Set Up Presentation — how a deck's or a PDF's presentation plays: with
     *  the presenter view or not, full screen or over the UI, and on which
     *  screen */
    "command.setUpSlideShow": string;
    /** Preview */
    "command.previewSlide": string;
    /** Stop — Preview, while a slide preview plays */
    "command.stopSlidePreview": string;
    /** Single */
    "command.singleScroll": string;
    /** Continuous */
    "command.continuousScroll": string;
    /** Page Layout */
    "command.pageLayout": string;
    /** One Page */
    "pageLayout.onePage": string;
    /** Two Pages */
    "pageLayout.twoPages": string;
    /** Cover on the Right */
    "pageLayout.coverRight": string;
    /** Cover on the Left */
    "pageLayout.coverLeft": string;
    "command.revisionDisplay": string;
    "revisionDisplay.allMarkup": string;
    "revisionDisplay.simpleMarkup": string;
    "revisionDisplay.noMarkup": string;
    "revisionDisplay.original": string;
    "command.markupOptions": string;
    /** Timescale — the View tab's menu of what a schedule's timescale counts
     *  in, hours to years */
    "command.ganttTimescale": string;
    /** Format — the View tab's menu of how a schedule's table writes its
     *  values: the patterns of its dates and the unit of its durations */
    "command.projectFormat": string;
    "command.ganttBaseline": string;
    /** Columns — the View tab's menu of the columns a schedule's table shows */
    "command.tableColumns": string;
    "projectBaseline.none": string;
    "projectBaseline.planned": string;
    "projectBaseline.named": string;
    "markupOptions.insertionsAndDeletions": string;
    "markupOptions.formatting": string;
    /** Previous */
    "command.previousRevisionGroup": string;
    /** Next */
    "command.nextRevisionGroup": string;
    /** Rotate View Left */
    "command.rotateViewLeft": string;
    /** Rotate View Right */
    "command.rotateViewRight": string;
    /** Gapless */
    "command.gapless": string;
    /** Formatting Marks */
    "command.formattingMarks": string;
    "command.hideCommentMarkup": string;
    /** Formula Bar */
    "command.formulaBar": string;

    // Formula bar
    /** Formula bar */
    "formulaBar.label": string;
    /** Name Box */
    "formulaBar.nameBox": string;
    /** Cancel */
    "formulaBar.cancel": string;
    /** Enter */
    "formulaBar.enter": string;
    /** Contents */
    "formulaBar.input": string;
    /** Resize formula bar */
    "formulaBar.resize": string;

    // Shape pickers
    /** Rectangle */
    "shape.rectangle": string;
    /** Ellipse */
    "shape.ellipse": string;
    /** Line */
    "shape.line": string;
    /** Arrow */
    "shape.arrow": string;
    /** Polygon */
    "shape.polygon": string;
    /** Polyline */
    "shape.polyline": string;
    /** Cloud */
    "shape.cloud": string;

    // Standard stamps
    /** Approved */
    "stamp.approved": string;
    /** Experimental */
    "stamp.experimental": string;
    /** Not Approved */
    "stamp.notApproved": string;
    /** As Is */
    "stamp.asIs": string;
    /** Expired */
    "stamp.expired": string;
    /** Not for Public Release */
    "stamp.notForPublicRelease": string;
    /** Confidential */
    "stamp.confidential": string;
    /** Final */
    "stamp.final": string;
    /** Sold */
    "stamp.sold": string;
    /** Departmental */
    "stamp.departmental": string;
    /** For Comment */
    "stamp.forComment": string;
    /** Top Secret */
    "stamp.topSecret": string;
    /** Draft */
    "stamp.draft": string;
    /** For Public Release */
    "stamp.forPublicRelease": string;

    // Color and line panel
    /** No Fill */
    "paint.noFill": string;
    /** No Line */
    "paint.noLine": string;
    /** No Color */
    "paint.noColor": string;
    /** More Fill Options… */
    "paint.moreFillOptions": string;
    /** More Line Options… */
    "paint.moreLineOptions": string;
    /** More Color Options… */
    "paint.moreColorOptions": string;
    /** Theme Colors */
    "paint.themeColors": string;
    /** Standard Colors */
    "paint.standardColors": string;
    /** Recent Colors */
    "paint.recentColors": string;
    /** More Colors… */
    "paint.moreColors": string;
    /** Custom Color */
    "paint.customColor": string;
    /** Saturation and brightness */
    "paint.saturationBrightness": string;
    /** Saturation {saturation}%, brightness {brightness}% */
    "paint.saturationBrightnessValue": string;
    /** Hue */
    "paint.hue": string;
    /** Hex */
    "paint.hex": string;
    /** Eyedropper */
    "paint.eyedropper": string;
    /** Text 1 */
    "paint.text1": string;
    /** Background 1 */
    "paint.background1": string;
    /** Text 2 */
    "paint.text2": string;
    /** Background 2 */
    "paint.background2": string;
    /** Accent 1 */
    "paint.accent1": string;
    /** Accent 2 */
    "paint.accent2": string;
    /** Accent 3 */
    "paint.accent3": string;
    /** Accent 4 */
    "paint.accent4": string;
    /** Accent 5 */
    "paint.accent5": string;
    /** Accent 6 */
    "paint.accent6": string;
    /** Lighter {percent}% */
    "paint.lighter": string;
    /** Darker {percent}% */
    "paint.darker": string;
    /** {color}, {variant} */
    "paint.themeVariant": string;
    /** Weight */
    "paint.weight": string;
    /** Dashes */
    "paint.dashes": string;
    /** Solid */
    "paint.solid": string;
    /** Dashed */
    "paint.dashed": string;
    /** Dotted */
    "paint.dotted": string;
    /** Dash Dot */
    "paint.dashDot": string;
    /** Start */
    "paint.start": string;
    /** End */
    "paint.end": string;

    // Standard colors
    /** Dark Red */
    "color.darkRed": string;
    /** Red */
    "color.red": string;
    /** Orange */
    "color.orange": string;
    /** Yellow */
    "color.yellow": string;
    /** Light Green */
    "color.lightGreen": string;
    /** Green */
    "color.green": string;
    /** Light Blue */
    "color.lightBlue": string;
    /** Blue */
    "color.blue": string;
    /** Dark Blue */
    "color.darkBlue": string;
    /** Purple */
    "color.purple": string;

    // Line endings
    /** None */
    "lineEnding.none": string;
    /** Open Arrow */
    "lineEnding.openArrow": string;
    /** Closed Arrow */
    "lineEnding.closedArrow": string;
    /** Circle */
    "lineEnding.circle": string;
    /** Square */
    "lineEnding.square": string;
    /** Diamond */
    "lineEnding.diamond": string;

    // Page navigation
    /** Page navigation and zoom */
    "viewControls.pageNavigation": string;
    /** Slide navigation and zoom */
    "viewControls.slideNavigation": string;
    /** Previous Page */
    "viewControls.previousPage": string;
    /** Next Page */
    "viewControls.nextPage": string;
    /** Page number */
    "viewControls.pageNumber": string;
    /** Previous Slide */
    "viewControls.previousSlide": string;
    /** Next Slide */
    "viewControls.nextSlide": string;
    /** Slide number */
    "viewControls.slideNumber": string;

    // Zoom
    /** Zoom */
    "zoom.label": string;
    /** Zoom In */
    "zoom.zoomIn": string;
    /** Zoom Out */
    "zoom.zoomOut": string;
    /** Zoom Level */
    "zoom.level": string;
    /** Zoom Options */
    "zoom.options": string;
    /** Zoom levels */
    "zoom.levels": string;
    /** Fit Width */
    "zoom.fitWidth": string;
    /** Fit Height */
    "zoom.fitHeight": string;
    /** Fit Page */
    "zoom.fitPage": string;
    /** Fit Slide */
    "zoom.fitSlide": string;

    // Status bar
    /** Status bar */
    "statusBar.label": string;

    // Sheets
    /** Sheets */
    "sheet.tabs": string;
    /** All sheets */
    "sheet.all": string;
    /** Scroll tabs left */
    "sheet.scrollLeft": string;
    /** Scroll tabs right */
    "sheet.scrollRight": string;
    /** Sheet {sheet} */
    "sheet.unnamed": string;
    /** New sheet */
    "sheet.new": string;
    /** Insert Sheet */
    "sheet.insert": string;
    /** Delete */
    "sheet.delete": string;
    /** Rename */
    "sheet.rename": string;
    /** Sheet name */
    "sheet.nameInput": string;
    /** Tab Color */
    "sheet.tabColor": string;
    /** No Color */
    "sheet.noColor": string;
    /** Hide */
    "sheet.hide": string;
    /** Unhide */
    "sheet.unhide": string;
    /** {name} — a hidden sheet, in the Unhide menu */
    "sheet.hiddenName": string;

    // Left panel
    /** Panel tabs */
    "leftPanel.tabs": string;
    /** Thumbnails */
    "leftPanel.thumbnails": string;
    /** Outline */
    "leftPanel.outline": string;
    /** Layers */
    "leftPanel.layers": string;
    /** Attachments */
    "leftPanel.attachments": string;
    /** Resize side panel */
    "leftPanel.resizeHandle": string;
    /** {panel} — nothing here yet */
    "leftPanel.placeholder": string;

    // Notes pane
    /** Resize notes */
    "notes.resizeHandle": string;

    // A schedule's table and Gantt
    /** Resize table — the splitter between a schedule's table and its Gantt */
    "gantt.resizeHandle": string;
    /** ID — the column of a task's ID */
    "schedule.columnId": string;
    /** Name — the column of a task's name */
    "schedule.columnName": string;
    /** Duration */
    "schedule.columnDuration": string;
    /** Start — the column of a task's start date */
    "schedule.columnStart": string;
    /** Finish — the column of a task's finish date */
    "schedule.columnFinish": string;
    /** % Complete — the column of how complete a task is */
    "schedule.columnPercentComplete": string;
    /** Predecessors — the column naming the tasks a task follows */
    "schedule.columnPredecessors": string;
    /** Resource Names — the column of the resources assigned to a task */
    "schedule.columnResourceNames": string;
    /** Total Float — the column of how long a task can slip without delaying
     *  the project (MS Project's Total Slack) */
    "schedule.columnTotalFloat": string;
    /** Status — the column saying whether a task is not started, in progress
     *  or completed */
    "schedule.columnStatus": string;
    /** Successors — the column naming the tasks following a task */
    "schedule.columnSuccessors": string;
    /** Free Float — the column of how long a task can slip without delaying
     *  the next (MS Project's Free Slack) */
    "schedule.columnFreeFloat": string;
    /** Critical — the column saying whether a task is on the critical path */
    "schedule.columnCritical": string;
    /** Actual Start — the column of the date a task started */
    "schedule.columnActualStart": string;
    /** Actual Finish — the column of the date a task finished */
    "schedule.columnActualFinish": string;
    /** Baseline Start — the column of a task's start in the baseline the
     *  Gantt draws */
    "schedule.columnBaselineStart": string;
    /** Baseline Finish */
    "schedule.columnBaselineFinish": string;
    /** Baseline Duration */
    "schedule.columnBaselineDuration": string;
    /** Constraint — the column of what holds a task to a date, and the date
     *  (MS Project's Constraint Type and Constraint Date) */
    "schedule.columnConstraint": string;
    /** Deadline — the column of a task's deadline */
    "schedule.columnDeadline": string;
    /** Calendar — the column of the working calendar a task or a project
     *  follows */
    "schedule.columnCalendar": string;
    /** Notes — the column of a task's notes */
    "schedule.columnNotes": string;
    /** Work — the column of a task's work at completion, in hours */
    "schedule.columnWork": string;
    /** Actual Work — the column of the work done */
    "schedule.columnActualWork": string;
    /** Remaining Work — the column of the work left */
    "schedule.columnRemainingWork": string;
    /** Cost — the column of a task's cost at completion */
    "schedule.columnCost": string;
    /** Actual Cost — the column of the cost incurred */
    "schedule.columnActualCost": string;
    /** Remaining Cost — the column of the cost left */
    "schedule.columnRemainingCost": string;
    /** Type — the column of what a resource is: people, equipment, a material
     *  or a cost */
    "schedule.columnType": string;
    /** Unit of Measure — the column of the unit a material is counted in (MS
     *  Project's Material Label) */
    "schedule.columnUnitOfMeasure": string;
    /** Initials — the column of a resource's initials */
    "schedule.columnInitials": string;
    /** Group — the column of the group a resource is in */
    "schedule.columnGroup": string;
    /** Primary Role — the column of the role a resource plays first */
    "schedule.columnPrimaryRole": string;
    /** Max Units — the column of how much of a resource there is, a percentage */
    "schedule.columnMaxUnits": string;
    /** Standard Rate — the column of what an hour of a resource costs, or a unit
     *  of a material */
    "schedule.columnStandardRate": string;
    /** Overtime Rate — the column of what an hour of a resource's overtime costs */
    "schedule.columnOvertimeRate": string;
    /** Cost Per Use — the column of what each use of a resource costs */
    "schedule.columnCostPerUse": string;
    /** Accrue At — the column of when a resource's cost falls due: at the start,
     *  at the end or as the work is done */
    "schedule.columnAccrual": string;
    /** Code — the column of a resource's code */
    "schedule.columnCode": string;
    /** {name} — a column the schedule's file defines, a custom field, in the
     *  View tab's Columns: `{name}` the field's name, as the file writes it */
    "schedule.columnNamed": string;
    /** {example} — a pattern in the View tab's Format's Dates: `{example}` a
     *  date written by it, as the table would write it */
    "schedule.dateFormatExample": string;
    /** Dates — the View tab's Format's submenu of the patterns a schedule's
     *  table writes its dates by */
    "schedule.formatDates": string;
    /** Durations — the View tab's Format's submenu of the units a schedule's
     *  table shows its durations in */
    "schedule.formatDurations": string;
    /** As Saved — in the View tab's Format's Durations and Costs, each value
     *  written as the file saved it: a duration in the unit it was entered
     *  in, an amount to its currency's digits */
    "schedule.formatAsSaved": string;
    /** Minutes — in the View tab's Format's Durations, every duration in
     *  minutes */
    "schedule.durationsMinutes": string;
    /** Hours — in the View tab's Format's Durations, every duration in hours */
    "schedule.durationsHours": string;
    /** Days — in the View tab's Format's Durations, every duration in days */
    "schedule.durationsDays": string;
    /** Weeks — in the View tab's Format's Durations, every duration in weeks */
    "schedule.durationsWeeks": string;
    /** Months — in the View tab's Format's Durations, every duration in
     *  months */
    "schedule.durationsMonths": string;
    /** Costs — the View tab's Format's submenu of the ways a schedule's table
     *  writes its amounts of money */
    "schedule.formatCosts": string;
    /** Whole Amounts — in the View tab's Format's Costs, every amount rounded
     *  to a whole one ($1,235) */
    "schedule.costsWhole": string;
    /** Compact (1.2K) — in the View tab's Format's Costs, every amount short,
     *  in thousands, millions or billions ($1.2K, $3.4M); the example stays
     *  as it is */
    "schedule.costsCompact": string;
    /** Progress — the submenu of the View tab's Columns holding % Complete,
     *  Status, Actual Start and Actual Finish */
    "schedule.columnsProgress": string;
    /** Links — the submenu of the View tab's Columns holding Predecessors and
     *  Successors */
    "schedule.columnsLinks": string;
    /** Work & Cost — the submenu of the View tab's Columns holding Work,
     *  Actual Work, Remaining Work, Cost, Actual Cost and Remaining Cost */
    "schedule.columnsWorkCost": string;
    /** Float — the submenu of the View tab's Columns holding Total Float, Free
     *  Float and Critical (MS Project's slack) */
    "schedule.columnsFloat": string;
    /** Baseline — the submenu of the View tab's Columns holding the baseline's
     *  start, finish and duration */
    "schedule.columnsBaseline": string;
    /** Constraints — the submenu of the View tab's Columns holding Constraint
     *  and Deadline */
    "schedule.columnsConstraints": string;
    /** Custom Fields — the submenu of the View tab's Columns holding the
     *  fields the schedule's file defines (MS Project's custom fields, P6's
     *  user-defined fields and codes) */
    "schedule.columnsCustom": string;
    /** Q{quarter} — a quarter of a year in a Gantt's timescale, `{quarter}`
     *  `1` to `4` */
    "schedule.quarter": string;
    /** W{week} — an ISO 8601 week of a year in a Gantt's timescale, `{week}`
     *  `1` to `53` */
    "schedule.week": string;
    /** {week} ({start} - {end}) — a week in a Gantt's timescale above its
     *  days: `{week}` as `schedule.week` writes it, `{start}` and `{end}` its
     *  Monday and Sunday, a day and a month each */
    "schedule.weekDates": string;
    /** Hours to Years — what a schedule's timescale counts in below, in the
     *  View tab's Timescale */
    "schedule.timescaleHours": string;
    "schedule.timescaleDays": string;
    "schedule.timescaleWeeks": string;
    "schedule.timescaleMonths": string;
    "schedule.timescaleQuarters": string;
    "schedule.timescaleYears": string;
    /** No row selected — the Details panel with nothing to show */
    "schedule.detailsNone": string;

    // Presentation
    /** End of presentation, click to exit. — over the black past a
     *  presentation's last slide or page */
    "slideShow.end": string;
    /** Presentation — what the screen a presentation fills shows, and the
     *  title of a window of its own it plays in */
    "slideShow.window": string;

    // Presenter view
    /** Presenter View */
    "presenter.label": string;
    /** Slide {slide} of {count} — the count a range, as in "Slide 6 of 5–8",
     *  where the first slide's number isn't 1 */
    "presenter.slideOf": string;
    /** Page {page} of {count} — a PDF's */
    "presenter.pageOf": string;
    /** Previous — the step or slide before */
    "presenter.previous": string;
    /** Next — the next step or slide */
    "presenter.next": string;
    /** End Show */
    "presenter.endShow": string;
    /** Next Slide — over the picture of the slide the show goes to next */
    "presenter.nextSlide": string;
    /** Next Page — a PDF's, over the picture of the page the show goes to next */
    "presenter.nextPage": string;
    /** End of presentation — where the next slide or page would be, after the last */
    "presenter.endOfShow": string;
    /** Pause Timer */
    "presenter.pauseTimer": string;
    /** Resume Timer */
    "presenter.resumeTimer": string;
    /** Restart Timer */
    "presenter.restartTimer": string;
    /** Swap Screens — the show onto the presenter view's screen, and the
     *  presenter view onto the show's */
    "presenter.swap": string;
    /** Make the Text Larger — the notes' */
    "presenter.largerText": string;
    /** Make the Text Smaller — the notes' */
    "presenter.smallerText": string;

    // Set Up Presentation
    /** Screens — the dialog's screens, which one is picked from */
    "screens.label": string;
    /** Only one screen is connected. */
    "screens.oneScreen": string;
    /** Set Up Presentation: whether the deck's show starts again after its last
     *  slide, until it is ended. */
    "slideShowSetup.loop": string;
    /** Show in — what a presentation covers: the screen, the browser window,
     *  or the viewer's or the editor's own box */
    "slideShowSetup.showIn": string;
    /** Browser Window — Show in's choice of a presentation covering the
     *  browser window the page shows in */
    "slideShowSetup.browserWindow": string;
    /** In Place — Show in's choice of a presentation covering the viewer or
     *  the editor, over its own box on the page */
    "slideShowSetup.inPlace": string;
    /** Display on — the screen a presentation that fills the screen fills */
    "slideShowSetup.displayOn": string;
    /** Set Up Screens — let the UI place windows on each of the computer's
     *  screens, so a presentation fills the one chosen at a press */
    "slideShowSetup.setUpScreens": string;
    /** Let the browser place windows on your screens to choose the one the presentation fills. */
    "slideShowSetup.screensMessage": string;
    /** The browser didn't allow it. Allow window management in the site's settings, then try again. */
    "slideShowSetup.screensRefused": string;

    // Thumbnails
    /** Page thumbnails */
    "thumbnails.pages": string;
    /** Slide thumbnails */
    "thumbnails.slides": string;
    /** Page {page} */
    "thumbnails.page": string;
    /** Slide {page} */
    "thumbnails.slide": string;
    /** Slide {page}, hidden */
    "thumbnails.hiddenSlide": string;
    /** {label} — no slides: an empty slide binding place's mark in the strip,
     *  where its slides would be written, by its binding's label ("If deal.global") */
    "thumbnails.emptyBinding": string;
    /** Slide master thumbnails — the strip in a deck's Slide Master view */
    "thumbnails.slideMasters": string;
    /** Slide Master {number} — a slide master's thumbnail, numbered in the deck's order */
    "thumbnails.slideMaster": string;
    /** {name} Layout — a slide layout's thumbnail, by its name ("Title Slide") */
    "thumbnails.slideLayout": string;
    /** Layout — a slide layout's thumbnail, where it has no name */
    "thumbnails.untitledSlideLayout": string;
    /** New Page */
    "thumbnails.newPage": string;
    /** Duplicate Page */
    "thumbnails.duplicatePage": string;
    /** Rotate Right */
    "thumbnails.rotateRight": string;
    /** Rotate Left */
    "thumbnails.rotateLeft": string;
    /** Delete Page */
    "thumbnails.deletePage": string;
    /** New Slide */
    "thumbnails.newSlide": string;
    /** Duplicate Slide */
    "thumbnails.duplicateSlide": string;
    /** Hide Slide */
    "thumbnails.hideSlide": string;
    /** Delete Slide */
    "thumbnails.deleteSlide": string;
    /** Section {name} */
    "thumbnails.section": string;
    /** Collapse Section */
    "thumbnails.collapseSection": string;
    /** Expand Section */
    "thumbnails.expandSection": string;
    /** Section name */
    "thumbnails.sectionName": string;
    /** Add Section */
    "thumbnails.addSection": string;
    /** Untitled Section */
    "thumbnails.untitledSection": string;
    /** Rename Section */
    "thumbnails.renameSection": string;
    /** Move Section Up */
    "thumbnails.moveSectionUp": string;
    /** Move Section Down */
    "thumbnails.moveSectionDown": string;
    /** Collapse All */
    "thumbnails.collapseAll": string;
    /** Expand All */
    "thumbnails.expandAll": string;
    /** Remove Section */
    "thumbnails.removeSection": string;
    /** Remove Section & Slides */
    "thumbnails.removeSectionAndSlides": string;
    /** Remove All Sections */
    "thumbnails.removeAllSections": string;

    // Outline panel
    /** Loading outline… */
    "outline.loading": string;
    /** Couldn't read the outline */
    "outline.readFailed": string;
    /** No outline in this document */
    "outline.empty": string;

    // Layers panel
    /** Loading layers… */
    "layers.loading": string;
    /** Couldn't read the layers */
    "layers.readFailed": string;
    /** No layers in this document */
    "layers.empty": string;
    /** Locked */
    "layers.locked": string;
    /** Hide Layer */
    "layers.hide": string;
    /** Show Layer */
    "layers.show": string;
    /** Layers in {layer} */
    "layers.nested": string;

    // Right panel
    /** Search */
    "rightPanel.search": string;
    /** Comments */
    "rightPanel.comments": string;
    /** Revisions */
    "rightPanel.revisions": string;
    /** Data */
    "rightPanel.data": string;
    /** Details — the panel showing a schedule's selected row */
    "rightPanel.details": string;
    /** Resize panel */
    "rightPanel.resizeHandle": string;
    /** Close Panel */
    "rightPanel.close": string;

    // Revisions panel
    /** Changes: {count} */
    "revisions.count": string;
    /** No tracked changes */
    "revisions.none": string;
    "revisions.group.zero"?: string;
    /** {group}, {count} change */
    "revisions.group.one"?: string;
    "revisions.group.two"?: string;
    "revisions.group.few"?: string;
    "revisions.group.many"?: string;
    /** {group}, {count} changes */
    "revisions.group.other": string;
    /** Inserted */
    "revisions.insertion": string;
    /** Deleted */
    "revisions.deletion": string;
    /** Moved */
    "revisions.move": string;
    /** Formatted */
    "revisions.formatting": string;
    /** Formatted paragraph */
    "revisions.paragraphFormatting": string;
    /** Inserted row */
    "revisions.rowInsertion": string;
    /** Deleted row */
    "revisions.rowDeletion": string;
    /** Inserted cell */
    "revisions.cellInsertion": string;
    /** Deleted cell */
    "revisions.cellDeletion": string;
    /** Merged cells */
    "revisions.cellMerge": string;
    /** Formatted table */
    "revisions.tableFormatting": string;
    /** Inserted tag */
    "revisions.tagInsertion": string;
    /** Deleted tag */
    "revisions.tagDeletion": string;

    // Data panel
    /** No variables yet */
    "data.none": string;
    /** Its braces are only text until it is a template. — a plain deck's note in the list's place */
    "data.plainNote": string;
    /** Errors — the heading over the tags that are wrong */
    "data.errors": string;
    /** No closing }} — a tag's braces never closed in its paragraph */
    "data.error.unclosedTag": string;
    /** A quote isn't closed */
    "data.error.unclosedQuote": string;
    /** Nothing between the braces */
    "data.error.empty": string;
    /** Can't read this tag — something the syntax doesn't allow */
    "data.error.unexpected": string;
    /** Never closed — an opening tag no closing tag closes */
    "data.error.unclosedPair": string;
    /** Doesn't close the last tag opened */
    "data.error.unmatchedClose": string;
    /** Outside a choice, or after its otherwise — a misplaced option */
    "data.error.misplacedOption": string;
    /** Holds no option — a choice's opening tag, where the choice has no option */
    "data.error.emptyChoice": string;
    /** Text before its first option — a choice's opening tag, where text stands before its first option */
    "data.error.textBeforeOption": string;
    /** Not placed like its opening tag — alone in its paragraph or sharing it, unlike the tag that opened the pair */
    "data.error.splitPair": string;
    /** Add — adds an item to an array in the sample data */
    "data.add": string;
    /** Remove — takes an item out of an array in the sample data */
    "data.remove": string;
    /** Used as another type elsewhere — a binding that implies another type than an earlier one at its path */
    "data.error.conflictingType": string;
    /** Slides take no separators — a repeat over slides with a join or a last, which nothing between two slides takes */
    "data.error.separatorsOnSlides": string;
    /** Table rows take no separators — a repeat over a table's rows with a join or a last, which nothing between two rows takes */
    "data.error.separatorsOnRows": string;
    "data.bindingPlaces.zero"?: string;
    /** Used in {count} place — a name's count of the binding places that bind it, as its tooltip
     *  says it */
    "data.bindingPlaces.one"?: string;
    "data.bindingPlaces.two"?: string;
    "data.bindingPlaces.few"?: string;
    "data.bindingPlaces.many"?: string;
    /** Used in {count} places */
    "data.bindingPlaces.other": string;
    "data.items.zero"?: string;
    /** {count} item — how many items an array holds in the sample data */
    "data.items.one"?: string;
    "data.items.two"?: string;
    "data.items.few"?: string;
    "data.items.many"?: string;
    /** {count} items */
    "data.items.other": string;
    /** Other… — a choice's value that is none of its options' */
    "data.other": string;
    /** Load JSON — the Data panel's action filling its form from a file */
    "data.loadJson": string;
    /** Fill the form from a JSON file */
    "data.loadJsonHint": string;
    /** That file holds no JSON object. — a file Load JSON can't take */
    "data.notJson": string;
    /** Generate Sample Data — a template's action making up what its sample data lacks */
    "data.sampleData": string;
    /** Make up a value for each name without one */
    "data.sampleDataHint": string;
    /** Clear — a template's action emptying its sample data */
    "data.clear": string;
    /** Take every value out of the sample data */
    "data.clearHint": string;
    /** Reset — an instance's action putting its data back */
    "data.reset": string;
    /** Put back the data the deck was last filled with */
    "data.resetHint": string;

    // Announcements — what only a screen reader says, of a change away from its focus: to be
    // heard, where "5/12" would be read as a fraction
    /** Opened — the document it heard loading */
    "announcement.opened": string;
    /** Page {page} of {count} — the page gone to */
    "announcement.page": string;
    /** Slide {slide} of {count} — the slide gone to; the count is a range, as in "Slide 6 of 5–8", where the first slide's number isn't 1 */
    "announcement.slide": string;
    /** Zoom {percent} — the zoom now, as "Zoom 125%" */
    "announcement.zoom": string;
    /** Undone — the last edit */
    "announcement.undone": string;
    /** Redone — the edit last undone */
    "announcement.redone": string;
    /** Deleted — what was selected, the page, slide or sheet in view, or a comment */
    "announcement.deleted": string;
    /** Comment saved — a new one, a reply, or one changed */
    "announcement.commentSaved": string;
    "announcement.results.zero"?: string;
    /** {count} result for “{query}” — what a search found, once it is over */
    "announcement.results.one"?: string;
    "announcement.results.two"?: string;
    "announcement.results.few"?: string;
    "announcement.results.many"?: string;
    /** {count} results for “{query}” */
    "announcement.results.other": string;
    /** No results for “{query}” */
    "announcement.noResults": string;
    /** Result {current} of {total} — the search result gone to */
    "announcement.result": string;

    // Search panel
    /** Search in document */
    "search.placeholder": string;
    /** Search text */
    "search.label": string;
    /** Clear Search */
    "search.clear": string;
    /** Match Case */
    "search.matchCase": string;
    /** Fuzzy Match */
    "search.fuzzyMatch": string;
    /** Use Regular Expression */
    "search.regex": string;
    /** Previous Match */
    "search.previousMatch": string;
    /** Previous Match (Shift+Enter) */
    "search.previousMatchTooltip": string;
    /** Next Match */
    "search.nextMatch": string;
    /** Next Match (Enter) */
    "search.nextMatchTooltip": string;
    /** Search results */
    "search.results": string;
    /** {current} of {total} */
    "search.status": string;
    /** {current} of {total}+ */
    "search.statusRunning": string;
    /** Searching… */
    "search.searching": string;
    /** No results */
    "search.noResults": string;
    /** Invalid regular expression */
    "search.invalidPattern": string;
    /** Page {page} */
    "search.page": string;
    /** Slide {page} */
    "search.slide": string;
    /** Replace with — the Replace field's placeholder, in edit mode */
    "search.replacePlaceholder": string;
    /** Replacement text */
    "search.replaceLabel": string;
    /** Replace — type the replacement over the current match */
    "search.replace": string;
    /** Replace (Enter) */
    "search.replaceTooltip": string;
    /** Replace All — type the replacement over every match */
    "search.replaceAll": string;
    "search.replaced.zero"?: string;
    /** Replaced {count} match — what Replace All did */
    "search.replaced.one"?: string;
    "search.replaced.two"?: string;
    "search.replaced.few"?: string;
    "search.replaced.many"?: string;
    /** Replaced {count} matches */
    "search.replaced.other": string;

    // Comments panel
    /** Page {page} */
    "comments.page": string;
    /** Slide {slide} */
    "comments.slide": string;
    /** {sheet}!{cell} — a sheet's cell, as Excel names it */
    "comments.cell": string;
    /** New comment — opens a field for a new comment thread */
    "comments.new": string;
    /** No comments in this document */
    "comments.empty": string;
    /** Loading comments… */
    "comments.loading": string;
    "comments.group.zero"?: string;
    /** {group}, {count} comment */
    "comments.group.one"?: string;
    "comments.group.two"?: string;
    "comments.group.few"?: string;
    "comments.group.many"?: string;
    /** {group}, {count} comments */
    "comments.group.other": string;

    // A comment thread
    /** Comment */
    "comment.label": string;
    /** Add a comment */
    "comment.placeholder": string;
    /** Reply */
    "comment.reply": string;
    /** Edit */
    "comment.edit": string;
    /** Cancel Editing */
    "comment.cancelEditing": string;
    /** Save Comment */
    "comment.save": string;
    /** Reply */
    "comment.replyField": string;
    /** Cancel Reply */
    "comment.cancelReply": string;
    /** Save Reply */
    "comment.saveReply": string;
    "comment.replies.zero"?: string;
    /** {count} reply */
    "comment.replies.one"?: string;
    "comment.replies.two"?: string;
    "comment.replies.few"?: string;
    "comment.replies.many"?: string;
    /** {count} replies */
    "comment.replies.other": string;
    /** Locked: can't be deleted or moved */
    "comment.locked": string;
    /** Locked: text can't be edited */
    "comment.lockedContents": string;
    /** Locked: can't be deleted, moved or edited */
    "comment.lockedBoth": string;
    /** Resolved — an Office comment's status */
    "comment.resolved": string;
    /** Closed — an Office comment's status */
    "comment.closed": string;
    /** Resolve — mark a comment thread resolved */
    "comment.resolve": string;
    /** Reopen — mark a resolved comment thread active again */
    "comment.reopen": string;

    // An annotation's kind, as a comment names it
    /** Note */
    "annotationKind.note": string;
    /** Text Box */
    "annotationKind.textBox": string;
    /** Line */
    "annotationKind.line": string;
    /** Rectangle */
    "annotationKind.rectangle": string;
    /** Ellipse */
    "annotationKind.ellipse": string;
    /** Polygon */
    "annotationKind.polygon": string;
    /** Polyline */
    "annotationKind.polyline": string;
    /** Highlight */
    "annotationKind.highlight": string;
    /** Underline */
    "annotationKind.underline": string;
    /** Squiggly */
    "annotationKind.squiggly": string;
    /** Strikethrough */
    "annotationKind.strikethrough": string;
    /** Stamp */
    "annotationKind.stamp": string;
    /** Pen */
    "annotationKind.pen": string;
    /** Attachment */
    "annotationKind.attachment": string;
    /** Caret */
    "annotationKind.caret": string;
    /** Sound */
    "annotationKind.sound": string;
    /** Redaction */
    "annotationKind.redaction": string;

    // Annotation bar
    /** Annotation */
    "annotationBar.label": string;

    // Print dialog
    /** Print */
    "print.title": string;
    /** Print */
    "print.print": string;
    /** Pages */
    "print.pages": string;
    /** Slides */
    "print.slides": string;
    /** All Pages */
    "print.allPages": string;
    /** All Slides */
    "print.allSlides": string;
    /** Current Page ({page}) */
    "print.currentPage": string;
    /** Current Slide ({page}) */
    "print.currentSlide": string;
    /** to */
    "print.to": string;
    /** First page */
    "print.firstPage": string;
    /** First slide */
    "print.firstSlide": string;
    /** Last page */
    "print.lastPage": string;
    /** Last slide */
    "print.lastSlide": string;
    /** Custom */
    "print.custom": string;
    /** e.g. 1,3,5-8 */
    "print.customPlaceholder": string;
    /** Custom pages */
    "print.customPages": string;
    /** Custom slides */
    "print.customSlides": string;
    /** Quality */
    "print.quality": string;
    /** Draft (150 DPI) */
    "print.qualityDraft": string;
    /** Standard (300 DPI) */
    "print.qualityStandard": string;
    /** High (600 DPI) */
    "print.qualityHigh": string;
    /** Sheets — which of a workbook's print */
    "print.sheets": string;
    /** Current Sheet */
    "print.currentSheet": string;
    /** All Sheets */
    "print.allSheets": string;
    /** Print Layout — what of a deck prints: its slides or its notes pages */
    "print.layout": string;
    /** Full Page Slides — a deck printed one slide to a page */
    "print.layoutSlides": string;
    /** Notes Pages — a deck printed as each slide's notes page */
    "print.layoutNotesPages": string;
    /** View — which view of a schedule prints: its tasks or its resources */
    "print.view": string;
    /** Paper Size — what a schedule prints on, in the print dialog and the
     *  View tab */
    "print.paperSize": string;
    /** Letter */
    "pageSize.letter": string;
    /** Tabloid */
    "pageSize.tabloid": string;
    /** A3 */
    "pageSize.a3": string;
    /** A4 */
    "pageSize.a4": string;
    /** Timescale — how a schedule's is spread over the pages it prints on:
     *  its whole span fitted across one, or at the zoom it shows at */
    "print.timescale": string;
    /** Fit to One Page Wide — in the print dialog, and first in the View tab's
     *  Timescale in Page Layout view, over Hours to Years */
    "print.timescaleFitted": string;
    /** As Shown */
    "print.timescaleAsShown": string;
    /** Enter pages from {first} to {last}. */
    "print.pagesFromToInvalid": string;
    /** Enter slides from {first} to {last}. */
    "print.slidesFromToInvalid": string;
    /** The first page can't come after the last. */
    "print.pagesFromAfterTo": string;
    /** The first slide can't come after the last. */
    "print.slidesFromAfterTo": string;
    /** Enter pages and ranges from {first} to {last}, like 1,3,5-8. */
    "print.pagesCustomInvalid": string;
    /** Enter slides and ranges from {first} to {last}, like 1,3,5-8. */
    "print.slidesCustomInvalid": string;
    /** None of those pages is shown. */
    "print.pagesNoneShown": string;
    /** None of those slides is shown. */
    "print.slidesNoneShown": string;

    // Password dialog
    /** Password Required */
    "password.title": string;
    /** This document is protected. Please enter the password to open it. */
    "password.message": string;
    /** Enter password */
    "password.placeholder": string;
    /** Password */
    "password.label": string;
    /** Show Password */
    "password.show": string;
    /** Hide Password */
    "password.hide": string;
    /** Unlock */
    "password.unlock": string;
    /** Incorrect password */
    "password.incorrect": string;

    // Delimiter dialog
    /** Choose a Delimiter */
    "delimiter.title": string;
    /** Choose the character that separates the fields in this file. */
    "delimiter.message": string;
    /** The file's first lines */
    "delimiter.preview": string;
    /** Comma */
    "delimiter.comma": string;
    /** Semicolon */
    "delimiter.semicolon": string;
    /** Tab */
    "delimiter.tab": string;
    /** Vertical bar */
    "delimiter.pipe": string;
    /** Other */
    "delimiter.other": string;
    /** Other delimiter */
    "delimiter.otherLabel": string;
    /** Enter one ASCII character other than a double quote. */
    "delimiter.otherInvalid": string;
    /** Open */
    "delimiter.open": string;

    // Signatures dialog
    /** Download Without Signatures? */
    "signatures.title": string;
    /** This PDF is signed, but the file you download won't be. It was signed by: — the signers follow, one a row */
    "signatures.message": string;
    /** Name not given ({field}) — for a signature whose field, `field`, names no signer */
    "signatures.unnamed": string;
    /** Download Anyway */
    "signatures.download": string;

    // Busy hold
    /** Preparing to print… */
    "busy.preparingPrint": string;
    /** Preparing page {page} of {count}… */
    "busy.preparingPage": string;
    /** Preparing slide {page} of {count}… */
    "busy.preparingSlide": string;

    // Loading overlay
    /** Preparing… — while the UI starts, before it opens anything */
    "loading.preparing": string;
    /** Opening… */
    "loading.opening": string;
    /** Downloading… */
    "loading.downloading": string;
    /** {loaded} / {total} MB */
    "loading.progress": string;

    // Media
    /** Open on {site} — a YouTube or Vimeo video that won't play here, on its own site */
    "media.openOnSite": string;

    // Web page
    /** Open in new tab — the page a web page document frames, in a tab of its own */
    "webpage.openInNewTab": string;

    // License notice
    /** Invalid License */
    "license.invalidLicense": string;
    /** Free Mode Unavailable */
    "license.permitRefused": string;
    /** Cannot Activate Free Mode */
    "license.cannotVerify": string;
    /** Please contact the site owner. */
    "license.contactOwner": string;

    // The docMentis decal's link
    /** Powered by docMentis */
    "branding.title": string;
    /** Powered by docMentis — opens docmentis.com */
    "branding.label": string;

    // The text input that takes typing
    /** Document text */
    "textInput.label": string;
    /** Press F6 to leave the document */
    "textInput.leave": string;

    // Context menu
    /** Document actions */
    "contextMenu.label": string;
    /** Copy */
    "contextMenu.copy": string;
}
