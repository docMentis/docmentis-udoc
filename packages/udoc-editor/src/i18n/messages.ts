import type { Messages as UIMessages } from "@docmentis/udoc-ui";

/**
 * Every string the editor's chrome shows, by key: udoc-ui's, and the ones edit
 * mode adds — the shape of the `translations` option. As in udoc-ui's, a
 * `{name}` in a string is a value the editor fills in.
 */
export interface Messages extends UIMessages {
    // Modes
    /** Viewing */
    "mode.view": string;
    /** Editing */
    "mode.edit": string;
    /** Suggesting */
    "mode.review": string;
    /** Read and comment */
    "mode.viewDescription": string;
    /** Edit the document directly */
    "mode.editDescription": string;
    /** Track every change you make */
    "mode.reviewDescription": string;

    // Mode switcher
    /** Editor Mode */
    "modeSwitch.label": string;
    /** Editor Mode: {mode} */
    "modeSwitch.current": string;

    // Page controls
    /** Page {page} controls */
    "pageControls.label": string;
    /** Move Page Up */
    "pageControls.moveUp": string;
    /** Move Page {page} Up */
    "pageControls.moveUpLabel": string;
    /** Move Page Down */
    "pageControls.moveDown": string;
    /** Move Page {page} Down */
    "pageControls.moveDownLabel": string;
    /** Rotate Page Left */
    "pageControls.rotateLeft": string;
    /** Rotate Page {page} Left */
    "pageControls.rotateLeftLabel": string;
    /** Rotate Page Right */
    "pageControls.rotate": string;
    /** Rotate Page {page} Right */
    "pageControls.rotateLabel": string;
    /** Resize Page {page} */
    "pageControls.resizeLabel": string;
    /** Delete Page */
    "pageControls.delete": string;
    /** Delete Page {page} */
    "pageControls.deleteLabel": string;
    /** Insert Page Here */
    "pageControls.insert": string;
    /** Insert Page at the End */
    "pageControls.insertAtEnd": string;
    /** Insert Page Before Page {page} */
    "pageControls.insertBefore": string;

    // Page settings dialog
    /** Page {page} */
    "pageSettings.title": string;
    /** Page Size */
    "pageSettings.pageSize": string;
    /** Page size preset */
    "pageSettings.preset": string;
    /** Width */
    "pageSettings.width": string;
    /** Height */
    "pageSettings.height": string;
    /** Page width */
    "pageSettings.pageWidth": string;
    /** Page height */
    "pageSettings.pageHeight": string;
    /** Units */
    "pageSettings.units": string;
    /** in */
    "pageSettings.inches": string;
    /** mm */
    "pageSettings.millimeters": string;
    /** pt */
    "pageSettings.points": string;
    /** Portrait */
    "pageSettings.portrait": string;
    /** Landscape */
    "pageSettings.landscape": string;
    /** Layout */
    "pageSettings.layout": string;
    /** Apply Size */
    "pageSettings.applySize": string;

    // What a dialog asks for where a number typed in it isn't one it takes
    /** Enter a number from {min} to {max}. */
    "number.fromTo": string;
    /** Enter a whole number from {min} to {max}. */
    "number.wholeFromTo": string;
    /** Enter a number above {min}, up to {max}. */
    "number.aboveUpTo": string;

    // Page sizes, beside those udoc-ui's print dialog names too
    /** Legal */
    "pageSize.legal": string;
    /** A5 */
    "pageSize.a5": string;
    /** Custom */
    "pageSize.custom": string;

    // Ribbon tabs
    /** Image */
    "ribbon.image": string;
    /** Page */
    "ribbon.page": string;
    /** Insert */
    /** Slide */
    "ribbon.slide": string;
    /** Text */
    "ribbon.text": string;
    /** Shape */
    "ribbon.shape": string;
    /** Table */
    "ribbon.table": string;
    /** Object */
    "ribbon.object": string;
    /** Cell */
    "ribbon.cell": string;
    /** Automation */
    "ribbon.automation": string;
    /** Animation */
    "ribbon.animation": string;

    // Commands
    /** Ruler */
    "command.ruler": string;
    /** Accept */
    "command.acceptRevisions": string;
    /** Reject */
    "command.rejectRevisions": string;
    /** Accept and Move to Next */
    "review.acceptAndNext": string;
    /** Reject and Move to Next */
    "review.rejectAndNext": string;
    /** Accept This Change */
    "review.acceptThisChange": string;
    /** Accept All Changes Shown */
    "review.acceptAllShown": string;
    /** Accept All Changes */
    "review.acceptAll": string;
    /** Reject This Change */
    "review.rejectThisChange": string;
    /** Reject All Changes Shown */
    "review.rejectAllShown": string;
    /** Reject All Changes */
    "review.rejectAll": string;
    /** New Slide */
    "command.createSlide": string;
    /** Image */
    "command.insertImage": string;
    /** Table */
    "command.insertTable": string;
    /** {columns} × {rows} Table — the size Insert Table's grid points at */
    "command.insertTableSize": string;
    /** Equation — the button that opens the Equation dialog, and its title */
    "command.insertEquation": string;
    /** Link — the button and the context menu row that open the Link dialog */
    "command.insertLink": string;
    /** Breaks — a word document's menu of page and column breaks */
    "command.insertBreak": string;
    /** Page Break — the Breaks menu's row, Ctrl/Cmd+Enter */
    "command.pageBreak": string;
    /** Column Break — the Breaks menu's row, Ctrl/Cmd+Shift+Enter */
    "command.columnBreak": string;
    /** Section Break (Next Page) — the Breaks menu's row */
    "command.sectionBreakNextPage": string;
    /** Section Break (Continuous) — the Breaks menu's row */
    "command.sectionBreakContinuous": string;
    /** Section Break (Even Page) — the Breaks menu's row */
    "command.sectionBreakEvenPage": string;
    /** Section Break (Odd Page) — the Breaks menu's row */
    "command.sectionBreakOddPage": string;
    /** Header — a word document's button editing the current page's header,
     *  making one where it shows none */
    "command.insertHeader": string;
    /** Footer — the footer twin of Header */
    "command.insertFooter": string;
    /** Close Header and Footer — the button, while the caret is in a header or
     *  a footer, taking it back to the body */
    "command.closeHeaderFooter": string;
    "command.insertPageNumber": string;
    "command.insertFootnote": string;
    "command.insertEndnote": string;
    "command.removeHeader": string;
    "command.removeFooter": string;
    "command.linkToPrevious": string;
    /** Shapes */
    "command.insertShape": string;
    /** Change Shape */
    "command.changeShape": string;
    /** Change Layout — the layout picker's heading */
    "command.changeLayout": string;
    /** Layout — the button that opens the layout picker */
    "command.layout": string;
    /** Background — the button that opens Format Background */
    "command.slideBackground": string;
    /** Transition — the button that opens the gallery of transitions */
    "command.transition": string;
    /** Transition Options */
    "command.transitionOptions": string;
    /** Animation — the button that opens the gallery of animations, for the animations
     *  selected to play instead, or for one on the shapes selected */
    "command.animation": string;
    /** Add Animation — the button that opens the gallery of animations to add, the tab's and the panel's */
    "command.addAnimation": string;
    /** Effect Options — the options of the animations picked */
    "command.animationOptions": string;
    /** Timing — when the animations picked play: the menu, and the heading of the panel's fields */
    "command.animationTiming": string;
    /** Animation Panel — the panel listing a slide's animations */
    "command.animationPanel": string;
    /** Crop */
    "command.cropPage": string;
    /** Image Size */
    "command.resizePage": string;
    /** Resize Page */
    "command.pageResize": string;
    /** Paragraph Style */
    "command.paragraphStyle": string;
    /** Font */
    "command.fontFamily": string;
    /** Size */
    "command.fontSize": string;
    /** Increase Font Size */
    "command.increaseFontSize": string;
    /** Decrease Font Size */
    "command.decreaseFontSize": string;
    /** Bold */
    "command.bold": string;
    /** Italic */
    "command.italic": string;
    /** Underline */
    "command.underline": string;
    /** Strikethrough */
    "command.strikethrough": string;
    /** Superscript */
    "command.superscript": string;
    /** Subscript */
    "command.subscript": string;
    /** Scale */
    "command.widthScale": string;
    /** Text Color */
    "command.textFill": string;
    /** Highlight */
    "command.textHighlight": string;
    /** Align & Indent */
    "command.paragraphAlign": string;
    /** Line & Paragraph Spacing */
    "command.lineSpacing": string;
    /** Bulleted List */
    "command.bulletList": string;
    /** Numbered List */
    "command.numberList": string;
    /** Template */
    "command.template": string;
    /** Variable */
    "command.insertVariable": string;
    /** Repeat */
    "command.insertRepeat": string;
    /** Condition */
    "command.insertCondition": string;
    /** Choice */
    "command.insertChoice": string;
    /** Preview */
    "command.preview": string;
    /** Generate */
    "command.generate": string;
    /** The data to fill the template with, as JSON. */
    "generate.hint": string;
    /** Open File… */
    "generate.openFile": string;
    /** This isn't a JSON object. */
    "generate.invalid": string;
    /** The document couldn't be generated. */
    "generate.failed": string;
    /** Variable — a binding place's kind, on its tab */
    "bindingPlace.variable": string;
    /** Repeat */
    "bindingPlace.repeat": string;
    /** Condition */
    "bindingPlace.condition": string;
    /** Choice */
    "bindingPlace.choice": string;
    /** Option — one of a choice's */
    "bindingPlace.when": string;
    /** Otherwise — a choice's option for any other value */
    "bindingPlace.otherwise": string;
    /** Path — where in the data a binding place's value is */
    "bindingPlace.path": string;
    /** Default — what a variable shows with no value */
    "bindingPlace.default": string;
    /** Item — the name a repeat gives each item */
    "bindingPlace.item": string;
    /** Separator — written between a repeat's items */
    "bindingPlace.join": string;
    /** Last separator — written before a repeat's last item */
    "bindingPlace.last": string;
    /** Show when false — a condition kept when its value is false */
    "bindingPlace.not": string;
    /** Values — what an option is chosen by, separated by commas */
    "bindingPlace.values": string;
    /** Option shown — a choice's options, one picked to show while editing */
    "bindingPlace.shown": string;
    /** Remove — dissolve a binding place, keeping its content */
    "bindingPlace.remove": string;
    /** Add option */
    "bindingPlace.addOption": string;
    /** Add otherwise */
    "bindingPlace.addOtherwise": string;
    /** Remove option */
    "bindingPlace.removeOption": string;
    /** A path is names of letters, digits and _, joined by dots; a value holds no quote mark. */
    "bindingPlace.invalid": string;
    /** Binding Markup — show or hide the brackets and bars of a deck's binding places */
    "command.bindingMarkup": string;
    /** Refresh — fill an instance again from data */
    "command.refresh": string;
    /** Fill */
    "command.shapeFillColor": string;
    /** Line */
    "command.shapeStrokeColor": string;
    /** Effects — a shape's shadow, glow, reflection and soft edges */
    "command.shapeEffects": string;
    /** Format Panel — opens and closes it */
    "command.formatPanel": string;
    /** Fill */
    "command.objectFillColor": string;
    /** Line */
    "command.objectStrokeColor": string;

    // The layout picker, New Slide's and Change Layout's
    /** New slide layout */
    "newSlide.label": string;
    /** Slide layouts */
    "newSlide.layouts": string;
    /** Layout {index} */
    "newSlide.layout": string;

    // Format panel
    /** Format — the panel's heading, of the fill, line and effects of what is selected */
    "format.title": string;
    /** Select a shape to format it. — the panel with nothing to format */
    "format.nothing": string;
    /** Mixed — a fill, a line or an effect of shapes that differ in it */
    "format.mixed": string;
    /** More Effect Options… — opens the panel, under the Effects menu's choices */
    "format.moreEffects": string;
    /** Reset Background — gives the slides their layout's background again */
    "background.reset": string;

    // The Format panel's fills
    /** Solid */
    "fill.solid": string;
    /** Gradient */
    "fill.gradient": string;
    /** Pattern */
    "fill.pattern": string;
    /** Picture */
    "fill.picture": string;
    /** Color */
    "fill.color": string;
    /** Type — a gradient's: linear, radial, rectangular or path */
    "fill.type": string;
    /** Linear */
    "fill.linear": string;
    /** Radial */
    "fill.radial": string;
    /** Rectangular */
    "fill.rectangular": string;
    /** Path — a gradient following its shape's outline */
    "fill.path": string;
    /** Angle */
    "fill.angle": string;
    /** Direction */
    "fill.direction": string;
    /** From Center */
    "fill.fromCenter": string;
    /** From Top Left Corner */
    "fill.fromTopLeft": string;
    /** From Top Right Corner */
    "fill.fromTopRight": string;
    /** From Bottom Left Corner */
    "fill.fromBottomLeft": string;
    /** From Bottom Right Corner */
    "fill.fromBottomRight": string;
    /** Rotate with Shape — whether a gradient turns as its shape does */
    "fill.rotateWithShape": string;
    /** Stop {index} — a gradient's color stop, by number */
    "fill.stop": string;
    /** Position */
    "fill.position": string;
    /** Add Stop */
    "fill.addStop": string;
    /** Remove Stop */
    "fill.removeStop": string;
    /** Foreground — a pattern's hatch color */
    "fill.foreground": string;
    /** Background — the color behind a pattern's hatch */
    "fill.background": string;
    /** Pattern {index} — a preset pattern of the gallery, by number */
    "fill.patternPreset": string;
    /** Choose Picture… */
    "fill.choosePicture": string;
    /** Layout — whether a picture is stretched over what it fills or tiled */
    "fill.layout": string;
    /** Stretch — a picture to fill the area */
    "fill.stretch": string;
    /** Tile — a picture, repeated */
    "fill.tile": string;
    /** Scale — a tiled picture's size, in percent */
    "fill.scale": string;
    /** Apply to All */
    "fill.applyToAll": string;

    // Shared
    /** Done */
    "common.done": string;

    // Ribbon
    /** No matching fonts */
    "ribbon.noMatchingFonts": string;
    /** {label} Options */
    "ribbon.listOptions": string;
    /** {label} styles */
    "ribbon.listStyles": string;

    // Paragraph Style — Word's built-in styles, by the names Word gives them
    /** Normal */
    "paragraphStyle.normal": string;
    /** No Spacing */
    "paragraphStyle.noSpacing": string;
    /** Heading {level} */
    "paragraphStyle.heading": string;
    /** Title */
    "paragraphStyle.title": string;
    /** Subtitle */
    "paragraphStyle.subtitle": string;
    /** Quote */
    "paragraphStyle.quote": string;
    /** Intense Quote */
    "paragraphStyle.intenseQuote": string;
    /** List Paragraph */
    "paragraphStyle.listParagraph": string;
    /** Normal (Web) */
    "paragraphStyle.normalWeb": string;
    /** HTML Preformatted */
    "paragraphStyle.htmlPreformatted": string;

    // Align & Indent, Line & Paragraph Spacing
    /** Align Left */
    "paragraph.alignLeft": string;
    /** Center */
    "paragraph.center": string;
    /** Align Right */
    "paragraph.alignRight": string;
    /** Justify */
    "paragraph.justify": string;
    /** Increase Indent */
    "paragraph.increaseIndent": string;
    /** Decrease Indent */
    "paragraph.decreaseIndent": string;
    /** Single */
    "paragraph.lineSpacingSingle": string;
    /** Double */
    "paragraph.lineSpacingDouble": string;
    /** {lines} */
    "paragraph.lineSpacingLines": string;
    /** Space Before Paragraph */
    "paragraph.spaceBefore": string;
    /** Space After Paragraph */
    "paragraph.spaceAfter": string;
    /** Line Spacing Options */
    "paragraph.lineSpacingOptions": string;

    // Bullet and numbering galleries, by style id
    /** Filled Round Bullets */
    "list.disc": string;
    /** Hollow Round Bullets */
    "list.circle": string;
    /** Filled Square Bullets */
    "list.square": string;
    /** Diamond Bullets */
    "list.diamond": string;
    /** Arrow Bullets */
    "list.arrow": string;
    /** Dash Bullets */
    "list.dash": string;
    /** Numbers Followed by a Period */
    "list.decimal": string;
    /** Numbers Followed by a Parenthesis */
    "list.decimalParen": string;
    /** Lowercase Letters */
    "list.lowerLetter": string;
    /** Uppercase Letters */
    "list.upperLetter": string;
    /** Lowercase Roman Numerals */
    "list.lowerRoman": string;
    /** Uppercase Roman Numerals */
    "list.upperRoman": string;

    // Arrange
    /** Bring to Front */
    "arrange.bringToFront": string;
    /** Bring Forward */
    "arrange.bringForward": string;
    /** Send Backward */
    "arrange.sendBackward": string;
    /** Send to Back */
    "arrange.sendToBack": string;
    /** Align Left */
    "arrange.alignLeft": string;
    /** Align Center */
    "arrange.alignCenter": string;
    /** Align Right */
    "arrange.alignRight": string;
    /** Align Top */
    "arrange.alignTop": string;
    /** Align Middle */
    "arrange.alignMiddle": string;
    /** Align Bottom */
    "arrange.alignBottom": string;
    /** Distribute Horizontally */
    "arrange.distributeHorizontally": string;
    /** Distribute Vertically */
    "arrange.distributeVertically": string;
    /** Align to Page */
    "arrange.alignToPage": string;
    /** Rotate 90° Right */
    "arrange.rotateRight": string;
    /** Rotate 90° Left */
    "arrange.rotateLeft": string;
    /** Flip Horizontal */
    "arrange.flipHorizontal": string;
    /** Flip Vertical */
    "arrange.flipVertical": string;
    /** Order */
    "arrange.order": string;
    /** Align */
    "arrange.align": string;
    /** Rotate */
    "arrange.rotate": string;
    /** Group */
    "arrange.group": string;
    /** Ungroup */
    "arrange.ungroup": string;
    /** {degrees}° — the angle a rotation grip's drag turns an object to, beside the pointer */
    "arrange.rotationAngle": string;

    // The Format panel's lines
    /** Compound — how many lines a line draws as */
    "line.compound": string;
    /** Single */
    "line.single": string;
    /** Double */
    "line.double": string;
    /** Thick Thin */
    "line.thickThin": string;
    /** Thin Thick */
    "line.thinThick": string;
    /** Triple */
    "line.triple": string;
    /** Cap — the shape of a line's, and its dashes', ends */
    "line.cap": string;
    /** Flat Cap */
    "line.capFlat": string;
    /** Square Cap */
    "line.capSquare": string;
    /** Round Cap */
    "line.capRound": string;
    /** Join — how a line turns a corner */
    "line.join": string;
    /** Miter Join */
    "line.joinMiter": string;
    /** Round Join */
    "line.joinRound": string;
    /** Bevel Join */
    "line.joinBevel": string;
    /** Short Dash */
    "line.shortDash": string;
    /** Short Dot */
    "line.shortDot": string;
    /** Short Dash Dot */
    "line.shortDashDot": string;
    /** Short Dash Dot Dot */
    "line.shortDashDotDot": string;
    /** Long Dash */
    "line.longDash": string;
    /** Long Dash Dot */
    "line.longDashDot": string;
    /** Long Dash Dot Dot */
    "line.longDashDotDot": string;
    /** Stealth Arrow */
    "line.stealthArrow": string;
    /** Size {index} — an arrowhead's, of nine, by number */
    "line.arrowSize": string;
    /** Arrow Size — names the group of the nine, to a screen reader */
    "line.arrowSizes": string;

    // Effects, in their menu and the Format panel
    /** Shadow */
    "effects.shadow": string;
    /** None — no fill, no line, no shadow, no glow */
    "effects.none": string;
    /** Outer — a shadow behind the shape */
    "effects.outer": string;
    /** Inner — a shadow inside the shape's edges */
    "effects.inner": string;
    /** Blur — how far a shadow's or a reflection's edge fades */
    "effects.blur": string;
    /** Distance — how far a shadow or a reflection is from its shape */
    "effects.distance": string;
    /** Size — a shadow's, a glow's, a reflection's or soft edges' */
    "effects.size": string;
    /** Glow */
    "effects.glow": string;
    /** Reflection */
    "effects.reflection": string;
    /** Soft Edges */
    "effects.softEdges": string;
    /** Tight — a short reflection */
    "effects.tight": string;
    /** Half — a reflection of about half the shape */
    "effects.half": string;
    /** Full — a reflection of most of the shape */
    "effects.full": string;
    /** 3-D Bevel — how a shape's edge is cut */
    "effects.bevel": string;
    /** 3-D Rotation */
    "effects.rotation3d": string;
    /** 3-D Depth — how far back a shape in 3-D reaches */
    "effects.depth": string;
    /** 3-D Contour — a rim round a shape in 3-D */
    "effects.contour": string;
    /** 3-D Material — what a shape in 3-D is made of */
    "effects.material": string;
    /** {axis} Rotation — how far a shape in 3-D is turned about an axis: X, Y or Z */
    "effects.rotationAxis": string;
    /** Perspective — how wide the camera sees, which is how much nearer edges grow */
    "effects.perspective": string;
    /** Lighting — the lights a shape in 3-D is seen in */
    "effects.lighting": string;

    // Bevels, the shapes an edge is cut to
    /** Round — a rounded edge */
    "bevel.circle": string;
    /** Relaxed Inset */
    "bevel.relaxedInset": string;
    /** Cross */
    "bevel.cross": string;
    /** Cool Slant */
    "bevel.coolSlant": string;
    /** Angle */
    "bevel.angle": string;
    /** Soft Round */
    "bevel.softRound": string;
    /** Convex */
    "bevel.convex": string;
    /** Slope */
    "bevel.slope": string;
    /** Divot */
    "bevel.divot": string;
    /** Riblet */
    "bevel.riblet": string;
    /** Hard Edge */
    "bevel.hardEdge": string;
    /** Art Deco */
    "bevel.artDeco": string;

    // 3-D rotations, by their cameras
    /** Isometric: Left Down */
    "camera.isometricLeftDown": string;
    /** Isometric: Right Up */
    "camera.isometricRightUp": string;
    /** Isometric: Top Up */
    "camera.isometricTopUp": string;
    /** Isometric: Bottom Down */
    "camera.isometricBottomDown": string;
    /** Off Axis 1: Left */
    "camera.isometricOffAxis1Left": string;
    /** Off Axis 1: Right */
    "camera.isometricOffAxis1Right": string;
    /** Off Axis 1: Top */
    "camera.isometricOffAxis1Top": string;
    /** Off Axis 2: Left */
    "camera.isometricOffAxis2Left": string;
    /** Off Axis 2: Right */
    "camera.isometricOffAxis2Right": string;
    /** Off Axis 2: Top */
    "camera.isometricOffAxis2Top": string;
    /** Perspective: Front */
    "camera.perspectiveFront": string;
    /** Perspective: Left */
    "camera.perspectiveLeft": string;
    /** Perspective: Right */
    "camera.perspectiveRight": string;
    /** Perspective: Below */
    "camera.perspectiveBelow": string;
    /** Perspective: Above */
    "camera.perspectiveAbove": string;
    /** Perspective: Relaxed Moderately */
    "camera.perspectiveRelaxedModerately": string;
    /** Perspective: Relaxed */
    "camera.perspectiveRelaxed": string;
    /** Perspective: Contrasting Left */
    "camera.perspectiveContrastingLeftFacing": string;
    /** Perspective: Contrasting Right */
    "camera.perspectiveContrastingRightFacing": string;
    /** Perspective: Heroic Extreme Left */
    "camera.perspectiveHeroicExtremeLeftFacing": string;
    /** Perspective: Heroic Extreme Right */
    "camera.perspectiveHeroicExtremeRightFacing": string;
    /** Oblique: Top Left */
    "camera.obliqueTopLeft": string;
    /** Oblique: Top Right */
    "camera.obliqueTopRight": string;
    /** Oblique: Bottom Left */
    "camera.obliqueBottomLeft": string;
    /** Oblique: Bottom Right */
    "camera.obliqueBottomRight": string;

    // Materials of a shape in 3-D
    /** Matte */
    "material.matte": string;
    /** Warm Matte */
    "material.warmMatte": string;
    /** Plastic */
    "material.plastic": string;
    /** Metal */
    "material.metal": string;
    /** Dark Edge */
    "material.darkEdge": string;
    /** Soft Edge */
    "material.softEdge": string;
    /** Flat — a material with no shading of its edges */
    "material.flat": string;
    /** Wire Frame */
    "material.legacyWireframe": string;
    /** Powder */
    "material.powder": string;
    /** Translucent Powder */
    "material.translucentPowder": string;
    /** Clear */
    "material.clear": string;

    // Lights on a shape in 3-D
    /** Three Point */
    "light.threePoint": string;
    /** Balanced */
    "light.balanced": string;
    /** Soft */
    "light.soft": string;
    /** Harsh */
    "light.harsh": string;
    /** Flood */
    "light.flood": string;
    /** Contrasting */
    "light.contrasting": string;
    /** Morning */
    "light.morning": string;
    /** Sunrise */
    "light.sunrise": string;
    /** Sunset */
    "light.sunset": string;
    /** Chilly */
    "light.chilly": string;
    /** Freezing */
    "light.freezing": string;
    /** Flat — a light the same from everywhere */
    "light.flat": string;
    /** Two Point */
    "light.twoPoint": string;
    /** Glow */
    "light.glow": string;
    /** Bright Room */
    "light.brightRoom": string;

    // Busy hold
    /** Loading {font}… */
    "busy.loadingFont": string;
    /** Laying out the document… */
    "busy.layingOut": string;

    // Paste
    /** Can't paste this here. It uses fonts, pictures or colors that aren't
     *  copied with it. — over the page */
    "paste.refused": string;

    // Context menu
    /** Cut */
    "contextMenu.cut": string;
    /** Paste */
    "contextMenu.paste": string;
    /** Delete */
    "contextMenu.delete": string;
    /** Edit Equation */
    "contextMenu.editEquation": string;
    /** Edit Link — and the Link dialog's title on a link */
    "contextMenu.editLink": string;
    /** Paragraph — the Paragraph dialog */
    "contextMenu.paragraph": string;
    /** Open Link */
    "contextMenu.openLink": string;
    /** Copy Link — its address */
    "contextMenu.copyLink": string;
    /** Remove Link — and the Link dialog's button */
    "contextMenu.removeLink": string;
    /** Convert to Endnote — on a footnote */
    "contextMenu.convertToEndnote": string;
    /** Convert to Footnote — on an endnote */
    "contextMenu.convertToFootnote": string;

    // Context menu over a table
    /** Row */
    "table.row": string;
    /** Column */
    "table.column": string;
    /** Table */
    "table.table": string;
    /** Row Above */
    "table.rowAbove": string;
    /** Row Below */
    "table.rowBelow": string;
    /** Column Left */
    "table.columnLeft": string;
    /** Column Right */
    "table.columnRight": string;
    /** Rows */
    "table.rows": string;
    /** Columns */
    "table.columns": string;
    /** Select */
    "table.select": string;
    /** Insert */
    "table.insert": string;
    /** Delete */
    "table.delete": string;

    // A workbook's grid, its context menu's Select
    /** Sheet */
    "grid.sheet": string;

    // The Cell tab, a workbook's
    /** Fill Color */
    "cell.fillColor": string;
    /** Horizontal Alignment */
    "cell.horizontalAlignment": string;
    /** Vertical Alignment */
    "cell.verticalAlignment": string;
    /** Top Align */
    "cell.alignTop": string;
    /** Middle Align */
    "cell.alignMiddle": string;
    /** Bottom Align */
    "cell.alignBottom": string;
    /** Wrap Text */
    "cell.wrapText": string;
    /** Merge & Center */
    "cell.mergeAndCenter": string;
    /** Merge Across */
    "cell.mergeAcross": string;
    /** Number Format */
    "cell.numberFormat": string;
    /** General */
    "cell.formatGeneral": string;
    /** Number */
    "cell.formatNumber": string;
    /** Short Date */
    "cell.formatShortDate": string;
    /** Time */
    "cell.formatTime": string;
    /** Percentage */
    "cell.formatPercentage": string;
    /** Fraction */
    "cell.formatFraction": string;
    /** Scientific */
    "cell.formatScientific": string;
    /** Text */
    "cell.formatText": string;
    /** Custom */
    "cell.formatCustom": string;
    /** Increase Decimal */
    "cell.increaseDecimal": string;
    /** Decrease Decimal */
    "cell.decreaseDecimal": string;
    /** Clear Formats */
    "cell.clearFormats": string;
    /** Orientation */
    "cell.orientation": string;
    /** Angle Counterclockwise */
    "cell.angleCounterclockwise": string;
    /** Angle Clockwise */
    "cell.angleClockwise": string;
    /** Vertical Text */
    "cell.verticalText": string;
    /** Rotate Text Up */
    "cell.rotateTextUp": string;
    /** Rotate Text Down */
    "cell.rotateTextDown": string;
    /** Format Cell Alignment */
    "cell.formatAlignment": string;

    // The Format Cell Alignment dialog
    /** Text alignment */
    "cellAlignment.textAlignment": string;
    /** Horizontal */
    "cellAlignment.horizontal": string;
    /** Indent */
    "cellAlignment.indent": string;
    /** Vertical */
    "cellAlignment.vertical": string;
    /** Justify distributed */
    "cellAlignment.justifyDistributed": string;
    /** Text control */
    "cellAlignment.textControl": string;
    /** Wrap text */
    "cellAlignment.wrapText": string;
    /** Shrink to fit */
    "cellAlignment.shrinkToFit": string;
    /** Text direction */
    "cellAlignment.textDirection": string;
    /** Degrees */
    "cellAlignment.degrees": string;
    /** Vertical text */
    "cellAlignment.verticalText": string;
    /** General */
    "cellAlignment.general": string;
    /** Left (Indent) */
    "cellAlignment.left": string;
    /** Center */
    "cellAlignment.center": string;
    /** Right (Indent) */
    "cellAlignment.right": string;
    /** Fill */
    "cellAlignment.fill": string;
    /** Justify */
    "cellAlignment.justify": string;
    /** Center Across Selection */
    "cellAlignment.centerAcross": string;
    /** Distributed (Indent) */
    "cellAlignment.distributed": string;
    /** Top */
    "cellAlignment.top": string;
    /** Center */
    "cellAlignment.middle": string;
    /** Bottom */
    "cellAlignment.bottom": string;
    /** Justify */
    "cellAlignment.verticalJustify": string;
    /** Distributed */
    "cellAlignment.verticalDistributed": string;
    /** Context */
    "cellAlignment.context": string;
    /** Left-to-Right */
    "cellAlignment.leftToRight": string;
    /** Right-to-Left */
    "cellAlignment.rightToLeft": string;

    // The Paragraph dialog
    /** Paragraph */
    "paragraphDialog.title": string;
    /** General */
    "paragraphDialog.general": string;
    /** Alignment */
    "paragraphDialog.alignment": string;
    /** Left */
    "paragraphDialog.alignLeft": string;
    /** Centered */
    "paragraphDialog.alignCenter": string;
    /** Right */
    "paragraphDialog.alignRight": string;
    /** Justified */
    "paragraphDialog.alignJustify": string;
    /** Distributed */
    "paragraphDialog.alignDistributed": string;
    /** Indentation */
    "paragraphDialog.indentation": string;
    /** Left */
    "paragraphDialog.indentLeft": string;
    /** Right */
    "paragraphDialog.indentRight": string;
    /** Before text */
    "paragraphDialog.beforeText": string;
    /** Special */
    "paragraphDialog.special": string;
    /** (none) */
    "paragraphDialog.none": string;
    /** First line */
    "paragraphDialog.firstLine": string;
    /** Hanging */
    "paragraphDialog.hanging": string;
    /** By */
    "paragraphDialog.by": string;
    /** Mirror indents */
    "paragraphDialog.mirrorIndents": string;
    /** Spacing */
    "paragraphDialog.spacing": string;
    /** Before */
    "paragraphDialog.before": string;
    /** After */
    "paragraphDialog.after": string;
    /** Line spacing */
    "paragraphDialog.lineSpacing": string;
    /** 1.5 lines */
    "paragraphDialog.onePointFiveLines": string;
    /** At least */
    "paragraphDialog.atLeast": string;
    /** Exactly */
    "paragraphDialog.exactly": string;
    /** Multiple */
    "paragraphDialog.multiple": string;
    /** At */
    "paragraphDialog.at": string;
    /** Don't add space between paragraphs of the same style */
    "paragraphDialog.contextualSpacing": string;
    /** Pagination */
    "paragraphDialog.pagination": string;
    /** Widow/Orphan control */
    "paragraphDialog.widowControl": string;
    /** Keep with next */
    "paragraphDialog.keepWithNext": string;
    /** Keep lines together */
    "paragraphDialog.keepLinesTogether": string;
    /** Page break before */
    "paragraphDialog.pageBreakBefore": string;

    // The Page Setup dialog, the caret's section's
    /** Page Setup */
    "pageSetup.title": string;
    /** Margins */
    "pageSetup.margins": string;
    /** Top */
    "pageSetup.top": string;
    /** Bottom */
    "pageSetup.bottom": string;
    /** Left */
    "pageSetup.left": string;
    /** Right */
    "pageSetup.right": string;
    /** Orientation */
    "pageSetup.orientation": string;
    /** Paper */
    "pageSetup.paper": string;
    /** Section start */
    "pageSetup.sectionStart": string;
    /** Continuous */
    "pageSetup.startContinuous": string;
    /** New column */
    "pageSetup.startNewColumn": string;
    /** New page */
    "pageSetup.startNewPage": string;
    /** Even page */
    "pageSetup.startEvenPage": string;
    /** Odd page */
    "pageSetup.startOddPage": string;
    /** Different first page */
    "pageSetup.differentFirstPage": string;
    "pageSetup.differentOddEven": string;
    /** Header from edge */
    "pageSetup.headerFromEdge": string;
    /** Footer from edge */
    "pageSetup.footerFromEdge": string;
    /** The left and right margins leave no room for the text. */
    "pageSetup.marginsTooWide": string;
    /** The top and bottom margins leave no room for the text. */
    "pageSetup.marginsTooTall": string;

    // The Footnote and Endnote dialog, the caret's section's notes
    /** Footnote and Endnote */
    "noteOptions.title": string;
    /** Footnotes */
    "noteOptions.footnotes": string;
    /** Endnotes */
    "noteOptions.endnotes": string;
    /** Location */
    "noteOptions.location": string;
    /** Bottom of page */
    "noteOptions.bottomOfPage": string;
    /** Below text */
    "noteOptions.belowText": string;
    /** Number format */
    "noteOptions.numberFormat": string;
    /** Start at */
    "noteOptions.startAt": string;
    /** Numbering */
    "noteOptions.numbering": string;
    /** Continuous */
    "noteOptions.continuous": string;
    /** Restart each section */
    "noteOptions.restartEachSection": string;
    /** Restart each page */
    "noteOptions.restartEachPage": string;
    /** End of section — where the document's endnotes stand */
    "noteOptions.endOfSection": string;
    /** End of document */
    "noteOptions.endOfDocument": string;
    /** Convert Notes */
    "noteOptions.convertNotes": string;
    /** Convert — which notes OK makes again as the other kind */
    "noteOptions.convert": string;
    /** None */
    "noteOptions.convertNone": string;
    /** All footnotes to endnotes */
    "noteOptions.footnotesToEndnotes": string;
    /** All endnotes to footnotes */
    "noteOptions.endnotesToFootnotes": string;
    /** Swap footnotes and endnotes */
    "noteOptions.swapNotes": string;

    // The tags on a word document's header and footer, while the caret is in one
    /** First Page Header */
    "bandTag.firstPageHeader": string;
    /** First Page Footer */
    "bandTag.firstPageFooter": string;
    /** Even Page Header */
    "bandTag.evenPageHeader": string;
    /** Even Page Footer */
    "bandTag.evenPageFooter": string;
    /** Odd Page Header */
    "bandTag.oddPageHeader": string;
    /** Odd Page Footer */
    "bandTag.oddPageFooter": string;
    /** {band} -Section {section}- — a band's tag, `band` one of the above or Header / Footer, where the document has more than one section */
    "bandTag.section": string;
    /** Same as Previous — the tag at the right of a band its section shows from the section above */
    "bandTag.sameAsPrevious": string;

    // The Table tab's dropdowns, whose buttons show only an icon
    /** Select Row */
    "table.selectRow": string;
    /** Select Column */
    "table.selectColumn": string;
    /** Select Table */
    "table.selectTable": string;
    /** Insert Row Above */
    "table.insertRowAbove": string;
    /** Insert Row Below */
    "table.insertRowBelow": string;
    /** Insert Column Left */
    "table.insertColumnLeft": string;
    /** Insert Column Right */
    "table.insertColumnRight": string;
    /** Delete Rows */
    "table.deleteRows": string;
    /** Delete Columns */
    "table.deleteColumns": string;
    /** Delete Table */
    "table.deleteTable": string;
    /** Merge Cells */
    "table.mergeCells": string;
    /** Unmerge Cells */
    "table.unmergeCells": string;
    /** Cells */
    "table.cells": string;
    /** Distribute Columns */
    "table.distributeColumns": string;
    /** Shading */
    "table.shading": string;
    /** Border */
    "table.border": string;
    /** Border Options */
    "table.borderOptions": string;
    /** Border Color */
    "table.borderColor": string;
    /** All Borders */
    "table.borderAll": string;
    /** Outside Borders */
    "table.borderOutside": string;
    /** Inside Borders */
    "table.borderInside": string;
    /** Top Border */
    "table.borderTop": string;
    /** Bottom Border */
    "table.borderBottom": string;
    /** Left Border */
    "table.borderLeft": string;
    /** Right Border */
    "table.borderRight": string;
    /** Inside Horizontal Border */
    "table.borderInsideHorizontal": string;
    /** Inside Vertical Border */
    "table.borderInsideVertical": string;
    /** Diagonal Down Border */
    "table.borderDiagonalDown": string;
    /** Diagonal Up Border */
    "table.borderDiagonalUp": string;
    /** No Border */
    "table.borderNone": string;
    /** Cell Alignment */
    "table.cellAlignment": string;
    /** Top */
    "table.alignTop": string;
    /** Center */
    "table.alignCenter": string;
    /** Bottom */
    "table.alignBottom": string;
    /** Text Direction */
    "table.textDirection": string;
    /** Horizontal */
    "table.directionHorizontal": string;
    /** Rotate 90° */
    "table.directionRotate90": string;
    /** Rotate 270° */
    "table.directionRotate270": string;
    /** Stacked */
    "table.directionStacked": string;
    /** Style Options */
    "table.styleOptions": string;
    /** Header Row */
    "table.headerRow": string;
    /** Total Row */
    "table.totalRow": string;
    /** Banded Rows */
    "table.bandedRows": string;
    /** First Column */
    "table.firstColumn": string;
    /** Last Column */
    "table.lastColumn": string;
    /** Banded Columns */
    "table.bandedColumns": string;
    /** Table Properties */
    "table.properties": string;
    /** Size */
    "table.size": string;
    /** Row height */
    "table.rowHeight": string;
    /** Column width */
    "table.columnWidth": string;
    /** Cell margins */
    "table.cellMargins": string;
    /** Top */
    "table.marginTop": string;
    /** Bottom */
    "table.marginBottom": string;
    /** Left */
    "table.marginLeft": string;
    /** Right */
    "table.marginRight": string;
    /** Repeat as header row on each page */
    "table.repeatHeaderRow": string;

    // The Link dialog
    /** Insert Link — its title on text with no link */
    "link.insert": string;
    /** Text to display — the text the link shows */
    "link.text": string;
    /** Address — a web or an email address */
    "link.address": string;
    /** Enter a web address, such as example.com, or an email address. */
    "link.invalidAddress": string;

    // The Equation dialog
    /** Type the equation in LaTeX, such as {example}. */
    "equation.hint": string;
    /** {latex} isn't supported. — a command */
    "equation.unknownCommand": string;
    /** The {latex} environment isn't supported. */
    "equation.unknownEnvironment": string;
    /** Nothing closes {latex}. — an opening bracket, as LaTeX writes it */
    "equation.unclosed": string;
    /** {latex} isn't expected here. — a character or a command */
    "equation.unexpected": string;
    /** {latex} needs an argument. */
    "equation.missingArgument": string;
    /** Two {latex} on one base: put braces around the first. — `^` or `_` */
    "equation.doubleScript": string;
    /** The equation is nested too deeply. */
    "equation.tooDeep": string;

    // Crop mode and the Image Size dialog
    /** Aspect Ratio */
    "image.aspectRatio": string;
    /** Free */
    "image.free": string;
    /** Original */
    "image.original": string;
    /** Square */
    "image.square": string;
    /** {ratio} — a preset aspect, `4:3` */
    "image.ratio": string;
    /** {width} × {height} px */
    "image.cropSize": string;
    /** Reset */
    "image.reset": string;
    /** Apply */
    "image.apply": string;
    /** Keep Aspect Ratio */
    "image.keepRatio": string;
    /** Original: {width} × {height} px */
    "image.originalSize": string;
    /** px */
    "image.pixels": string;

    // The shape gallery (a deck's Slide tab, an image's Image tab): each
    // group's heading, and each shape's name, its tooltip
    /** Lines */
    "shapeGroup.lines": string;
    /** Rectangles */
    "shapeGroup.rectangles": string;
    /** Basic Shapes */
    "shapeGroup.basicShapes": string;
    /** Block Arrows */
    "shapeGroup.blockArrows": string;
    /** Equation Shapes */
    "shapeGroup.equationShapes": string;
    /** Flowchart */
    "shapeGroup.flowchart": string;
    /** Stars and Banners */
    "shapeGroup.starsAndBanners": string;
    /** Callouts */
    "shapeGroup.callouts": string;
    /** Action Buttons */
    "shapeGroup.actionButtons": string;
    /** Line */
    "shapeName.line": string;
    /** Line Arrow */
    "shapeName.lineArrow": string;
    /** Line Arrow: Double */
    "shapeName.lineDoubleArrow": string;
    /** Connector: Elbow */
    "shapeName.bentConnector3": string;
    /** Connector: Elbow Arrow */
    "shapeName.bentConnector3Arrow": string;
    /** Connector: Elbow Double-Arrow */
    "shapeName.bentConnector3DoubleArrow": string;
    /** Connector: Curved */
    "shapeName.curvedConnector3": string;
    /** Connector: Curved Arrow */
    "shapeName.curvedConnector3Arrow": string;
    /** Connector: Curved Double-Arrow */
    "shapeName.curvedConnector3DoubleArrow": string;
    /** Connector: Elbow, One Bend */
    "shapeName.bentConnector2": string;
    /** Connector: Elbow, Three Bends */
    "shapeName.bentConnector4": string;
    /** Connector: Elbow, Four Bends */
    "shapeName.bentConnector5": string;
    /** Connector: Curved, One Bend */
    "shapeName.curvedConnector2": string;
    /** Connector: Curved, Three Bends */
    "shapeName.curvedConnector4": string;
    /** Connector: Curved, Four Bends */
    "shapeName.curvedConnector5": string;
    /** Rectangle */
    "shapeName.rect": string;
    /** Rectangle: Rounded Corners */
    "shapeName.roundRect": string;
    /** Rectangle: Single Corner Snipped */
    "shapeName.snip1Rect": string;
    /** Rectangle: Top Corners Snipped */
    "shapeName.snip2SameRect": string;
    /** Rectangle: Diagonal Corners Snipped */
    "shapeName.snip2DiagRect": string;
    /** Rectangle: Top Corners One Rounded and One Snipped */
    "shapeName.snipRoundRect": string;
    /** Rectangle: Single Corner Rounded */
    "shapeName.round1Rect": string;
    /** Rectangle: Top Corners Rounded */
    "shapeName.round2SameRect": string;
    /** Rectangle: Diagonal Corners Rounded */
    "shapeName.round2DiagRect": string;
    /** Oval */
    "shapeName.ellipse": string;
    /** Isosceles Triangle */
    "shapeName.triangle": string;
    /** Right Triangle */
    "shapeName.rtTriangle": string;
    /** Parallelogram */
    "shapeName.parallelogram": string;
    /** Trapezoid */
    "shapeName.trapezoid": string;
    /** Trapezoid: Non-isosceles */
    "shapeName.nonIsoscelesTrapezoid": string;
    /** Diamond */
    "shapeName.diamond": string;
    /** Regular Pentagon */
    "shapeName.pentagon": string;
    /** Hexagon */
    "shapeName.hexagon": string;
    /** Heptagon */
    "shapeName.heptagon": string;
    /** Octagon */
    "shapeName.octagon": string;
    /** Decagon */
    "shapeName.decagon": string;
    /** Dodecagon */
    "shapeName.dodecagon": string;
    /** Partial Circle */
    "shapeName.pie": string;
    /** Pie Wedge */
    "shapeName.pieWedge": string;
    /** Chord */
    "shapeName.chord": string;
    /** Teardrop */
    "shapeName.teardrop": string;
    /** Frame */
    "shapeName.frame": string;
    /** Half Frame */
    "shapeName.halfFrame": string;
    /** L-Shape */
    "shapeName.corner": string;
    /** Diagonal Stripe */
    "shapeName.diagStripe": string;
    /** Cross */
    "shapeName.plus": string;
    /** Plaque */
    "shapeName.plaque": string;
    /** Cylinder */
    "shapeName.can": string;
    /** Cube */
    "shapeName.cube": string;
    /** Rectangle: Beveled */
    "shapeName.bevel": string;
    /** Circle: Hollow */
    "shapeName.donut": string;
    /** “Not Allowed” Symbol */
    "shapeName.noSmoking": string;
    /** Block Arc */
    "shapeName.blockArc": string;
    /** Rectangle: Folded Corner */
    "shapeName.foldedCorner": string;
    /** Smiley Face */
    "shapeName.smileyFace": string;
    /** Heart */
    "shapeName.heart": string;
    /** Lightning Bolt */
    "shapeName.lightningBolt": string;
    /** Sun */
    "shapeName.sun": string;
    /** Moon */
    "shapeName.moon": string;
    /** Cloud */
    "shapeName.cloud": string;
    /** Arc */
    "shapeName.arc": string;
    /** Double Bracket */
    "shapeName.bracketPair": string;
    /** Double Brace */
    "shapeName.bracePair": string;
    /** Left Bracket */
    "shapeName.leftBracket": string;
    /** Right Bracket */
    "shapeName.rightBracket": string;
    /** Left Brace */
    "shapeName.leftBrace": string;
    /** Right Brace */
    "shapeName.rightBrace": string;
    /** Gear: 6 Teeth */
    "shapeName.gear6": string;
    /** Gear: 9 Teeth */
    "shapeName.gear9": string;
    /** Funnel */
    "shapeName.funnel": string;
    /** Corner Tabs */
    "shapeName.cornerTabs": string;
    /** Square Tabs */
    "shapeName.squareTabs": string;
    /** Plaque Tabs */
    "shapeName.plaqueTabs": string;
    /** Chart: X */
    "shapeName.chartX": string;
    /** Chart: Star */
    "shapeName.chartStar": string;
    /** Chart: Plus */
    "shapeName.chartPlus": string;
    /** Arrow: Right */
    "shapeName.rightArrow": string;
    /** Arrow: Left */
    "shapeName.leftArrow": string;
    /** Arrow: Up */
    "shapeName.upArrow": string;
    /** Arrow: Down */
    "shapeName.downArrow": string;
    /** Arrow: Left-Right */
    "shapeName.leftRightArrow": string;
    /** Arrow: Up-Down */
    "shapeName.upDownArrow": string;
    /** Arrow: Quad */
    "shapeName.quadArrow": string;
    /** Arrow: Left-Right-Up */
    "shapeName.leftRightUpArrow": string;
    /** Arrow: Bent */
    "shapeName.bentArrow": string;
    /** Arrow: U-Turn */
    "shapeName.uTurnArrow": string;
    /** Arrow: Left-Up */
    "shapeName.leftUpArrow": string;
    /** Arrow: Bent-Up */
    "shapeName.bentUpArrow": string;
    /** Arrow: Curved Right */
    "shapeName.curvedRightArrow": string;
    /** Arrow: Curved Left */
    "shapeName.curvedLeftArrow": string;
    /** Arrow: Curved Up */
    "shapeName.curvedUpArrow": string;
    /** Arrow: Curved Down */
    "shapeName.curvedDownArrow": string;
    /** Arrow: Striped Right */
    "shapeName.stripedRightArrow": string;
    /** Arrow: Notched Right */
    "shapeName.notchedRightArrow": string;
    /** Arrow: Pentagon */
    "shapeName.homePlate": string;
    /** Arrow: Chevron */
    "shapeName.chevron": string;
    /** Callout: Right Arrow */
    "shapeName.rightArrowCallout": string;
    /** Callout: Down Arrow */
    "shapeName.downArrowCallout": string;
    /** Callout: Left Arrow */
    "shapeName.leftArrowCallout": string;
    /** Callout: Up Arrow */
    "shapeName.upArrowCallout": string;
    /** Callout: Left-Right Arrow */
    "shapeName.leftRightArrowCallout": string;
    /** Callout: Up-Down Arrow */
    "shapeName.upDownArrowCallout": string;
    /** Callout: Quad Arrow */
    "shapeName.quadArrowCallout": string;
    /** Arrow: Circular */
    "shapeName.circularArrow": string;
    /** Arrow: Circular Left */
    "shapeName.leftCircularArrow": string;
    /** Arrow: Circular Left-Right */
    "shapeName.leftRightCircularArrow": string;
    /** Arrow: Swoosh */
    "shapeName.swooshArrow": string;
    /** Plus Sign */
    "shapeName.mathPlus": string;
    /** Minus Sign */
    "shapeName.mathMinus": string;
    /** Multiplication Sign */
    "shapeName.mathMultiply": string;
    /** Division Sign */
    "shapeName.mathDivide": string;
    /** Equals */
    "shapeName.mathEqual": string;
    /** Not Equal */
    "shapeName.mathNotEqual": string;
    /** Flowchart: Process */
    "shapeName.flowChartProcess": string;
    /** Flowchart: Alternate Process */
    "shapeName.flowChartAlternateProcess": string;
    /** Flowchart: Decision */
    "shapeName.flowChartDecision": string;
    /** Flowchart: Data */
    "shapeName.flowChartInputOutput": string;
    /** Flowchart: Predefined Process */
    "shapeName.flowChartPredefinedProcess": string;
    /** Flowchart: Internal Storage */
    "shapeName.flowChartInternalStorage": string;
    /** Flowchart: Document */
    "shapeName.flowChartDocument": string;
    /** Flowchart: Multidocument */
    "shapeName.flowChartMultidocument": string;
    /** Flowchart: Terminator */
    "shapeName.flowChartTerminator": string;
    /** Flowchart: Preparation */
    "shapeName.flowChartPreparation": string;
    /** Flowchart: Manual Input */
    "shapeName.flowChartManualInput": string;
    /** Flowchart: Manual Operation */
    "shapeName.flowChartManualOperation": string;
    /** Flowchart: Connector */
    "shapeName.flowChartConnector": string;
    /** Flowchart: Off-page Connector */
    "shapeName.flowChartOffpageConnector": string;
    /** Flowchart: Card */
    "shapeName.flowChartPunchedCard": string;
    /** Flowchart: Punched Tape */
    "shapeName.flowChartPunchedTape": string;
    /** Flowchart: Summing Junction */
    "shapeName.flowChartSummingJunction": string;
    /** Flowchart: Or */
    "shapeName.flowChartOr": string;
    /** Flowchart: Collate */
    "shapeName.flowChartCollate": string;
    /** Flowchart: Sort */
    "shapeName.flowChartSort": string;
    /** Flowchart: Extract */
    "shapeName.flowChartExtract": string;
    /** Flowchart: Merge */
    "shapeName.flowChartMerge": string;
    /** Flowchart: Stored Data */
    "shapeName.flowChartOnlineStorage": string;
    /** Flowchart: Offline Storage */
    "shapeName.flowChartOfflineStorage": string;
    /** Flowchart: Delay */
    "shapeName.flowChartDelay": string;
    /** Flowchart: Sequential Access Storage */
    "shapeName.flowChartMagneticTape": string;
    /** Flowchart: Magnetic Disk */
    "shapeName.flowChartMagneticDisk": string;
    /** Flowchart: Direct Access Storage */
    "shapeName.flowChartMagneticDrum": string;
    /** Flowchart: Display */
    "shapeName.flowChartDisplay": string;
    /** Explosion: 8 Points */
    "shapeName.irregularSeal1": string;
    /** Explosion: 14 Points */
    "shapeName.irregularSeal2": string;
    /** Star: 4 Points */
    "shapeName.star4": string;
    /** Star: 5 Points */
    "shapeName.star5": string;
    /** Star: 6 Points */
    "shapeName.star6": string;
    /** Star: 7 Points */
    "shapeName.star7": string;
    /** Star: 8 Points */
    "shapeName.star8": string;
    /** Star: 10 Points */
    "shapeName.star10": string;
    /** Star: 12 Points */
    "shapeName.star12": string;
    /** Star: 16 Points */
    "shapeName.star16": string;
    /** Star: 24 Points */
    "shapeName.star24": string;
    /** Star: 32 Points */
    "shapeName.star32": string;
    /** Ribbon: Tilted Up */
    "shapeName.ribbon2": string;
    /** Ribbon: Tilted Down */
    "shapeName.ribbon": string;
    /** Ribbon: Curved and Tilted Up */
    "shapeName.ellipseRibbon2": string;
    /** Ribbon: Curved and Tilted Down */
    "shapeName.ellipseRibbon": string;
    /** Ribbon: Left-Right */
    "shapeName.leftRightRibbon": string;
    /** Scroll: Vertical */
    "shapeName.verticalScroll": string;
    /** Scroll: Horizontal */
    "shapeName.horizontalScroll": string;
    /** Wave */
    "shapeName.wave": string;
    /** Double Wave */
    "shapeName.doubleWave": string;
    /** Speech Bubble: Rectangle */
    "shapeName.wedgeRectCallout": string;
    /** Speech Bubble: Rectangle with Corners Rounded */
    "shapeName.wedgeRoundRectCallout": string;
    /** Speech Bubble: Oval */
    "shapeName.wedgeEllipseCallout": string;
    /** Thought Bubble: Cloud */
    "shapeName.cloudCallout": string;
    /** Callout: Line */
    "shapeName.borderCallout1": string;
    /** Callout: Bent Line */
    "shapeName.borderCallout2": string;
    /** Callout: Double Bent Line */
    "shapeName.borderCallout3": string;
    /** Callout: Line with Accent Bar */
    "shapeName.accentCallout1": string;
    /** Callout: Bent Line with Accent Bar */
    "shapeName.accentCallout2": string;
    /** Callout: Double Bent Line with Accent Bar */
    "shapeName.accentCallout3": string;
    /** Callout: Line with No Border */
    "shapeName.callout1": string;
    /** Callout: Bent Line with No Border */
    "shapeName.callout2": string;
    /** Callout: Double Bent Line with No Border */
    "shapeName.callout3": string;
    /** Callout: Line with Border and Accent Bar */
    "shapeName.accentBorderCallout1": string;
    /** Callout: Bent Line with Border and Accent Bar */
    "shapeName.accentBorderCallout2": string;
    /** Callout: Double Bent Line with Border and Accent Bar */
    "shapeName.accentBorderCallout3": string;
    /** Action Button: Back or Previous */
    "shapeName.actionButtonBackPrevious": string;
    /** Action Button: Forward or Next */
    "shapeName.actionButtonForwardNext": string;
    /** Action Button: Beginning */
    "shapeName.actionButtonBeginning": string;
    /** Action Button: End */
    "shapeName.actionButtonEnd": string;
    /** Action Button: Home */
    "shapeName.actionButtonHome": string;
    /** Action Button: Information */
    "shapeName.actionButtonInformation": string;
    /** Action Button: Return */
    "shapeName.actionButtonReturn": string;
    /** Action Button: Video */
    "shapeName.actionButtonMovie": string;
    /** Action Button: Document */
    "shapeName.actionButtonDocument": string;
    /** Action Button: Sound */
    "shapeName.actionButtonSound": string;
    /** Action Button: Help */
    "shapeName.actionButtonHelp": string;
    /** Action Button: Blank */
    "shapeName.actionButtonBlank": string;

    // The Animation tab: Transition Options, and the gallery of transitions, as
    // PowerPoint names them
    /** Duration — how long the transition takes, beside the field for it: "1.5 s" */
    "transitionOptions.duration": string;
    /** Advance on Click — a click moves the show past the slide */
    "transitionOptions.onClick": string;
    /** Advance After — the show moves past the slide by itself after this long, beside the
     *  field for it: "3 s" */
    "transitionOptions.after": string;
    /** Apply to All Slides */
    "transitionOptions.applyToAll": string;
    /** Subtle */
    "transitionSection.subtle": string;
    /** Exciting */
    "transitionSection.exciting": string;
    /** Dynamic Content */
    "transitionSection.dynamicContent": string;
    /** None */
    "transition.none": string;
    /** Morph */
    "transition.morph": string;
    /** Fade */
    "transition.fade": string;
    /** Push */
    "transition.push": string;
    /** Wipe */
    "transition.wipe": string;
    /** Split */
    "transition.split": string;
    /** Reveal */
    "transition.reveal": string;
    /** Cut */
    "transition.cut": string;
    /** Random Bars */
    "transition.randomBars": string;
    /** Shape */
    "transition.shape": string;
    /** Uncover */
    "transition.uncover": string;
    /** Cover */
    "transition.cover": string;
    /** Flash */
    "transition.flash": string;
    /** Fall Over */
    "transition.fallOver": string;
    /** Drape */
    "transition.drape": string;
    /** Curtains */
    "transition.curtains": string;
    /** Wind */
    "transition.wind": string;
    /** Prestige */
    "transition.prestige": string;
    /** Fracture */
    "transition.fracture": string;
    /** Crush */
    "transition.crush": string;
    /** Peel Off */
    "transition.peelOff": string;
    /** Page Curl */
    "transition.pageCurl": string;
    /** Airplane */
    "transition.airplane": string;
    /** Origami */
    "transition.origami": string;
    /** Dissolve */
    "transition.dissolve": string;
    /** Checkerboard */
    "transition.checkerboard": string;
    /** Blinds */
    "transition.blinds": string;
    /** Clock */
    "transition.clock": string;
    /** Ripple */
    "transition.ripple": string;
    /** Honeycomb */
    "transition.honeycomb": string;
    /** Glitter */
    "transition.glitter": string;
    /** Vortex */
    "transition.vortex": string;
    /** Shred */
    "transition.shred": string;
    /** Switch */
    "transition.switch": string;
    /** Flip */
    "transition.flip": string;
    /** Gallery */
    "transition.gallery": string;
    /** Cube */
    "transition.cube": string;
    /** Doors */
    "transition.doors": string;
    /** Box */
    "transition.box": string;
    /** Comb */
    "transition.comb": string;
    /** Zoom */
    "transition.zoom": string;
    /** Random */
    "transition.random": string;
    /** Pan */
    "transition.pan": string;
    /** Ferris Wheel */
    "transition.ferrisWheel": string;
    /** Conveyor */
    "transition.conveyor": string;
    /** Rotate */
    "transition.rotate": string;
    /** Window */
    "transition.window": string;
    /** Orbit */
    "transition.orbit": string;
    /** Fly Through */
    "transition.flyThrough": string;
    /** Smoothly */
    "transitionOption.smoothly": string;
    /** Through Black */
    "transitionOption.throughBlack": string;
    /** Objects */
    "transitionOption.objects": string;
    /** Words */
    "transitionOption.words": string;
    /** Characters */
    "transitionOption.characters": string;
    /** From Left */
    "transitionOption.fromLeft": string;
    /** From Top */
    "transitionOption.fromTop": string;
    /** From Right */
    "transitionOption.fromRight": string;
    /** From Bottom */
    "transitionOption.fromBottom": string;
    /** From Top-Left */
    "transitionOption.fromTopLeft": string;
    /** From Top-Right */
    "transitionOption.fromTopRight": string;
    /** From Bottom-Left */
    "transitionOption.fromBottomLeft": string;
    /** From Bottom-Right */
    "transitionOption.fromBottomRight": string;
    /** Center */
    "transitionOption.center": string;
    /** Horizontal */
    "transitionOption.horizontal": string;
    /** Vertical */
    "transitionOption.vertical": string;
    /** In */
    "transitionOption.in": string;
    /** Out */
    "transitionOption.out": string;
    /** Horizontal In */
    "transitionOption.horizontalIn": string;
    /** Horizontal Out */
    "transitionOption.horizontalOut": string;
    /** Vertical In */
    "transitionOption.verticalIn": string;
    /** Vertical Out */
    "transitionOption.verticalOut": string;
    /** Circle */
    "transitionOption.circle": string;
    /** Diamond */
    "transitionOption.diamond": string;
    /** Plus */
    "transitionOption.plus": string;
    /** Left */
    "transitionOption.left": string;
    /** Right */
    "transitionOption.right": string;
    /** Single Left */
    "transitionOption.singleLeft": string;
    /** Single Right */
    "transitionOption.singleRight": string;
    /** Double Left */
    "transitionOption.doubleLeft": string;
    /** Double Right */
    "transitionOption.doubleRight": string;
    /** Clockwise */
    "transitionOption.clockwise": string;
    /** Counterclockwise */
    "transitionOption.counterclockwise": string;
    /** Wedge */
    "transitionOption.wedge": string;
    /** Diamonds from Left */
    "transitionOption.diamondsFromLeft": string;
    /** Diamonds from Top */
    "transitionOption.diamondsFromTop": string;
    /** Diamonds from Right */
    "transitionOption.diamondsFromRight": string;
    /** Diamonds from Bottom */
    "transitionOption.diamondsFromBottom": string;
    /** Hexagons from Left */
    "transitionOption.hexagonsFromLeft": string;
    /** Hexagons from Top */
    "transitionOption.hexagonsFromTop": string;
    /** Hexagons from Right */
    "transitionOption.hexagonsFromRight": string;
    /** Hexagons from Bottom */
    "transitionOption.hexagonsFromBottom": string;
    /** In with Bounce */
    "transitionOption.inWithBounce": string;
    /** Out with Bounce */
    "transitionOption.outWithBounce": string;
    /** Smoothly From Left */
    "transitionOption.smoothlyFromLeft": string;
    /** Smoothly From Right */
    "transitionOption.smoothlyFromRight": string;
    /** Through Black From Left */
    "transitionOption.throughBlackFromLeft": string;
    /** Through Black From Right */
    "transitionOption.throughBlackFromRight": string;
    /** Strips In */
    "transitionOption.stripsIn": string;
    /** Strips Out */
    "transitionOption.stripsOut": string;
    /** Particles In */
    "transitionOption.particlesIn": string;
    /** Particles Out */
    "transitionOption.particlesOut": string;
    /** Zoom and Rotate */
    "transitionOption.zoomAndRotate": string;

    // The Animation tab: the gallery of animations, and the Animation Panel, as
    // PowerPoint names them
    /** As One Object — a shape's text plays with the shape, as one */
    "animationOptions.asOneObject": string;
    /** All at Once — each paragraph of a shape's text plays on its own, all together */
    "animationOptions.allAtOnce": string;
    /** By Paragraph — a shape's text plays a paragraph at a time */
    "animationOptions.byParagraph": string;
    /** Group Text — which levels of a text's paragraphs each come in on their own, those under them with the one before: 1st Level to 5th Level */
    "animationOptions.groupText": string;
    "animationOptions.level1": string;
    "animationOptions.level2": string;
    "animationOptions.level3": string;
    "animationOptions.level4": string;
    "animationOptions.level5": string;
    /** In Reverse Order — a text's last paragraph plays first, or its last word or letter */
    "animationOptions.reverseOrder": string;
    /** Advance Automatically — a text's paragraphs come in one after another, without a click for each */
    "animationOptions.advanceAutomatically": string;
    /** Delay Between Paragraphs — how long after one paragraph the next starts, typed beside it */
    "animationOptions.paragraphDelay": string;
    /** Animate Attached Shape — the shape a text is in, its fill and outline, plays ahead of the text's paragraphs */
    "animationOptions.attachedShape": string;
    /** Color — the color an animation brings, as Fill Color does */
    "animationOptions.color": string;
    /** Custom — the number typed for how large, how far or how often, beside the steps named */
    "animationOptions.custom": string;
    /** Reverse Path — a motion path is walked from its end to its start */
    "animationOptions.reversePath": string;
    /** Smooth Start — how long an animation speeds up for as it starts */
    "animationOptions.smoothStart": string;
    /** Smooth End — how long an animation slows down for as it ends */
    "animationOptions.smoothEnd": string;
    /** Bounce End — how long an animation bounces for as it ends: past where it stops, and back */
    "animationOptions.bounceEnd": string;
    /** Auto-Reverse — an animation plays back again each time it has played */
    "animationOptions.autoReverse": string;
    /** After Animation — the menu of what becomes of a shape once its animation has played */
    "animationOptions.afterAnimation": string;
    /** Don't Dim — the shape stays as its animation leaves it */
    "animationAfterEffect.stay": string;
    /** Hide After Animation — the shape goes as its animation ends */
    "animationAfterEffect.hide": string;
    /** Hide on Next Click — the shape goes on the click after its animation */
    "animationAfterEffect.hideOnNextClick": string;
    /** Dim to Color — the shape turns the color picked on the click after its animation */
    "animationAfterEffect.dim": string;
    /** Animate Text — the menu of what an animation plays its shape's text by */
    "animationOptions.animateText": string;
    /** All at Once — an animation plays all of a text together, no word or letter on its own */
    "animationTextUnit.together": string;
    /** By Word — an animation plays a text word by word */
    "animationTextUnit.word": string;
    /** By Letter — an animation plays a text letter by letter */
    "animationTextUnit.letter": string;
    /** Delay Between Words — how long after one word the next starts, typed beside it */
    "animationTextUnit.wordDelay": string;
    /** Delay Between Letters — how long after one letter the next starts, typed beside it */
    "animationTextUnit.letterDelay": string;
    /** Start — what an animation starts on */
    "animationTiming.start": string;
    /** Duration — how long an animation takes */
    "animationTiming.duration": string;
    /** Delay — how long an animation waits before it plays */
    "animationTiming.delay": string;
    /** Repeat — how often an animation plays */
    "animationTiming.repeat": string;
    /** Rewind When Done Playing — what an animation plays on is as it was before it once it ends */
    "animationTiming.rewind": string;
    /** Trigger — the menu of the shapes whose click can play an animation */
    "animationTiming.trigger": string;
    /** (none) — played the once, not repeated */
    "animationRepeat.once": string;
    /** {times} — played this many times over */
    "animationRepeat.times": string;
    /** For — played again and again for a time, typed beside it in seconds */
    "animationRepeat.time": string;
    /** For {time} — played again and again for `time`, as `7s` */
    "animationRepeat.for": string;
    /** Until Next Click */
    "animationRepeat.untilNextClick": string;
    /** Until End of Slide */
    "animationRepeat.untilSlideEnds": string;
    /** On Click */
    "animationStart.onClick": string;
    /** With Previous — at once with the animation before it */
    "animationStart.withPrevious": string;
    /** After Previous — as the animation before it ends */
    "animationStart.afterPrevious": string;
    /** None — an animation no shape's click plays: the slide show does as it moves on */
    "animationTrigger.none": string;
    /** Entrance — animations that bring a shape in */
    "animationClass.entrance": string;
    /** Emphasis — animations that stress a shape shown */
    "animationClass.emphasis": string;
    /** Exit — animations that take a shape out */
    "animationClass.exit": string;
    /** Motion Paths — animations that move a shape */
    "animationClass.path": string;
    /** Custom Path — a motion path a person draws, and the menu of the ways to */
    "animationPath.custom": string;
    /** Line — draws a straight motion path */
    "animationPath.line": string;
    /** Curve — draws a motion path that curves through each point clicked */
    "animationPath.curve": string;
    /** Freeform — draws a motion path by clicked corners, or by hand */
    "animationPath.freeform": string;
    /** Basic */
    "animationSection.basic": string;
    /** Subtle */
    "animationSection.subtle": string;
    /** Moderate */
    "animationSection.moderate": string;
    /** Exciting */
    "animationSection.exciting": string;
    /** Lines & Curves */
    "animationSection.linesAndCurves": string;
    /** Special */
    "animationSection.special": string;
    /** This slide has no animations. Select a shape and choose Add Animation. — the panel over a slide that plays none */
    "animationPanel.none": string;
    /** These animations can't be edited one by one, only removed all together. — over a list that can only be removed whole */
    "animationPanel.notEditable": string;
    /** Custom — an animation that is no preset */
    "animationPanel.custom": string;
    /** No shape — an animation that plays on no shape */
    "animationPanel.noShape": string;
    /** Paragraph {number} — a paragraph of a shape's text, which an animation plays on alone */
    "animationPanel.paragraph": string;
    /** Paragraphs {first}–{last} — paragraphs of a shape's text, which an animation plays on alone */
    "animationPanel.paragraphs": string;
    /** {duration} for {time} — each play of an animation, as `2s`, and how long it repeats for */
    "animationPanel.playsFor": string;
    /** On Click of {shape} — the heading of the animations a click on a shape plays, and the choice of that shape */
    "animationPanel.onClickOf": string;
    /** Options for {animation} — the button opening an animation's menu */
    "animationPanel.menu": string;
    /** Play — the menu row playing the animations picked */
    "animationPanel.play": string;
    /** Play Selected — the panel's button, with animations picked */
    "animationPanel.playSelected": string;
    /** Play All — the panel's button, with none picked: the whole slide */
    "animationPanel.playAll": string;
    /** Move Earlier — the menu row moving an animation in the order they play */
    "animationPanel.moveEarlier": string;
    /** Move Later — the menu row moving an animation in the order they play */
    "animationPanel.moveLater": string;
    /** Remove — take the animations picked away: the panel's button, and a menu row */
    "animationPanel.remove": string;
    /** Remove All — take every animation of the slide away */
    "animationPanel.removeAll": string;
    /** Shape — what an animation plays on, with no text and no name */
    "animationShape.shape": string;
    /** Picture — the same, of a picture */
    "animationShape.picture": string;
    /** Group — the same, of shapes grouped */
    "animationShape.group": string;
    /** Line — the same, of a line */
    "animationShape.connector": string;
    /** Object — the same, of a table, a chart or a diagram */
    "animationShape.graphicFrame": string;
    /** None — takes the animations away */
    "animation.none": string;
    /** Appear */
    "animation.appear": string;
    /** Disappear */
    "animation.disappear": string;
    /** Fly In */
    "animation.flyIn": string;
    /** Fly Out */
    "animation.flyOut": string;
    /** Blinds */
    "animation.blinds": string;
    /** Box */
    "animation.box": string;
    /** Checkerboard */
    "animation.checkerboard": string;
    /** Crawl In */
    "animation.crawlIn": string;
    /** Crawl Out */
    "animation.crawlOut": string;
    /** Dissolve In */
    "animation.dissolveIn": string;
    /** Dissolve Out */
    "animation.dissolveOut": string;
    /** Fade */
    "animation.fade": string;
    /** Flash Once */
    "animation.flashOnce": string;
    /** Peek In */
    "animation.peekIn": string;
    /** Peek Out */
    "animation.peekOut": string;
    /** Spiral In */
    "animation.spiralIn": string;
    /** Spiral Out */
    "animation.spiralOut": string;
    /** Split */
    "animation.split": string;
    /** Stretch */
    "animation.stretch": string;
    /** Collapse */
    "animation.collapse": string;
    /** Strips */
    "animation.strips": string;
    /** Basic Swivel */
    "animation.basicSwivel": string;
    /** Wheel */
    "animation.wheel": string;
    /** Wipe */
    "animation.wipe": string;
    /** Boomerang */
    "animation.boomerang": string;
    /** Bounce */
    "animation.bounce": string;
    /** Color Typewriter */
    "animation.colorTypewriter": string;
    /** Credits */
    "animation.credits": string;
    /** Ease In */
    "animation.easeIn": string;
    /** Ease Out */
    "animation.easeOut": string;
    /** Float */
    "animation.float": string;
    /** Grow & Turn */
    "animation.growAndTurn": string;
    /** Shrink & Turn */
    "animation.shrinkAndTurn": string;
    /** Light Speed */
    "animation.lightSpeed": string;
    /** Pinwheel */
    "animation.pinwheel": string;
    /** Rise Up */
    "animation.riseUp": string;
    /** Sink Down */
    "animation.sinkDown": string;
    /** Drop */
    "animation.drop": string;
    /** Thread */
    "animation.thread": string;
    /** Unfold */
    "animation.unfold": string;
    /** Whip */
    "animation.whip": string;
    /** Center Revolve */
    "animation.centerRevolve": string;
    /** Swivel */
    "animation.swivel": string;
    /** Sling */
    "animation.sling": string;
    /** Spinner */
    "animation.spinner": string;
    /** Compress */
    "animation.compress": string;
    /** Stretchy */
    "animation.stretchy": string;
    /** Magnify */
    "animation.magnify": string;
    /** Curve Up */
    "animation.curveUp": string;
    /** Curve Down */
    "animation.curveDown": string;
    /** Glide */
    "animation.glide": string;
    /** Expand */
    "animation.expand": string;
    /** Contract */
    "animation.contract": string;
    /** Flip */
    "animation.flip": string;
    /** Fold */
    "animation.fold": string;
    /** Float In */
    "animation.floatIn": string;
    /** Float Out */
    "animation.floatOut": string;
    /** Basic Zoom */
    "animation.basicZoom": string;
    /** Fill Color */
    "animation.fillColor": string;
    /** Change Font */
    "animation.changeFont": string;
    /** Font Color */
    "animation.fontColor": string;
    /** Change Font Size */
    "animation.changeFontSize": string;
    /** Change Font Style */
    "animation.changeFontStyle": string;
    /** Grow/Shrink */
    "animation.growShrink": string;
    /** Line Color */
    "animation.lineColor": string;
    /** Spin */
    "animation.spin": string;
    /** Transparency */
    "animation.transparency": string;
    /** Bold Flash */
    "animation.boldFlash": string;
    /** Blast */
    "animation.blast": string;
    /** Bold Reveal */
    "animation.boldReveal": string;
    /** Brush Color */
    "animation.brushColor": string;
    /** Underline */
    "animation.underline": string;
    /** Object Color */
    "animation.objectColor": string;
    /** Color Wave */
    "animation.colorWave": string;
    /** Complementary Color */
    "animation.complementaryColor": string;
    /** Complementary Color 2 */
    "animation.complementaryColor2": string;
    /** Contrasting Color */
    "animation.contrastingColor": string;
    /** Darken */
    "animation.darken": string;
    /** Desaturate */
    "animation.desaturate": string;
    /** Pulse */
    "animation.pulse": string;
    /** Color Pulse */
    "animation.colorPulse": string;
    /** Grow With Color */
    "animation.growWithColor": string;
    /** Lighten */
    "animation.lighten": string;
    /** Style Emphasis */
    "animation.styleEmphasis": string;
    /** Teeter */
    "animation.teeter": string;
    /** Vertical Highlight */
    "animation.verticalHighlight": string;
    /** Shimmer */
    "animation.shimmer": string;
    /** Lines */
    "animation.lines": string;
    /** Arcs */
    "animation.arcs": string;
    /** Turns */
    "animation.turns": string;
    /** Right Triangle */
    "animation.rightTriangle": string;
    /** Hexagon */
    "animation.hexagon": string;
    /** 5 Point Star */
    "animation.star5": string;
    /** Crescent Moon */
    "animation.crescentMoon": string;
    /** Square */
    "animation.square": string;
    /** Trapezoid */
    "animation.trapezoid": string;
    /** Heart */
    "animation.heart": string;
    /** Octagon */
    "animation.octagon": string;
    /** 6 Point Star */
    "animation.star6": string;
    /** Football */
    "animation.football": string;
    /** Equal Triangle */
    "animation.equalTriangle": string;
    /** Parallelogram */
    "animation.parallelogram": string;
    /** Pentagon */
    "animation.pentagon": string;
    /** 4 Point Star */
    "animation.star4": string;
    /** 8 Point Star */
    "animation.star8": string;
    /** Teardrop */
    "animation.teardrop": string;
    /** Pointy Star */
    "animation.pointyStar": string;
    /** Curved Square */
    "animation.curvedSquare": string;
    /** Curved X */
    "animation.curvedX": string;
    /** Vertical Figure 8 */
    "animation.verticalFigure8": string;
    /** Curvy Star */
    "animation.curvyStar": string;
    /** Loop de Loop */
    "animation.loopDeLoop": string;
    /** Buzz Saw */
    "animation.buzzSaw": string;
    /** Horizontal Figure 8 */
    "animation.horizontalFigure8": string;
    /** Peanut */
    "animation.peanut": string;
    /** Figure 8 Four */
    "animation.figure8Four": string;
    /** Neutron */
    "animation.neutron": string;
    /** Swoosh */
    "animation.swoosh": string;
    /** Bean */
    "animation.bean": string;
    /** Inverted Triangle */
    "animation.invertedTriangle": string;
    /** Inverted Square */
    "animation.invertedSquare": string;
    /** Zigzag */
    "animation.zigzag": string;
    /** S Curve 1 */
    "animation.sCurve1": string;
    /** S Curve 2 */
    "animation.sCurve2": string;
    /** Sine Wave */
    "animation.sineWave": string;
    /** Bounce Left */
    "animation.bounceLeft": string;
    /** Bounce Right */
    "animation.bounceRight": string;
    /** Heartbeat */
    "animation.heartbeat": string;
    /** Spiral Left */
    "animation.spiralLeft": string;
    /** Spiral Right */
    "animation.spiralRight": string;
    /** Curvy Left */
    "animation.curvyLeft": string;
    /** Curvy Right */
    "animation.curvyRight": string;
    /** Diagonal Down Right */
    "animation.diagonalDownRight": string;
    /** Diagonal Up Right */
    "animation.diagonalUpRight": string;
    /** Funnel */
    "animation.funnel": string;
    /** Spring */
    "animation.spring": string;
    /** Stairs Down */
    "animation.stairsDown": string;
    /** Decaying Wave */
    "animation.decayingWave": string;
    /** Circle */
    "animation.circle": string;
    /** Circle */
    "animation.circlePath": string;
    /** Diamond */
    "animation.diamond": string;
    /** Diamond */
    "animation.diamondPath": string;
    /** Plus */
    "animation.plus": string;
    /** Plus */
    "animation.plusPath": string;
    /** Random Bars */
    "animation.randomBars": string;
    /** Wedge */
    "animation.wedge": string;
    /** Zoom */
    "animation.zoom": string;
    /** Wave */
    "animation.wave": string;
    /** Wave */
    "animation.wavePath": string;
    /** Up */
    "animationOption.up": string;
    /** Down */
    "animationOption.down": string;
    /** To Bottom */
    "animationOption.toBottom": string;
    /** To Left */
    "animationOption.toLeft": string;
    /** To Right */
    "animationOption.toRight": string;
    /** To Top */
    "animationOption.toTop": string;
    /** To Bottom-Left */
    "animationOption.toBottomLeft": string;
    /** To Bottom-Right */
    "animationOption.toBottomRight": string;
    /** To Top-Left */
    "animationOption.toTopLeft": string;
    /** To Top-Right */
    "animationOption.toTopRight": string;
    /** Across */
    "animationOption.across": string;
    /** Left Down */
    "animationOption.leftDown": string;
    /** Left Up */
    "animationOption.leftUp": string;
    /** Right Down */
    "animationOption.rightDown": string;
    /** Right Up */
    "animationOption.rightUp": string;
    /** 1 Spoke */
    "animationOption.spokes1": string;
    /** 2 Spokes */
    "animationOption.spokes2": string;
    /** 3 Spokes */
    "animationOption.spokes3": string;
    /** 4 Spokes */
    "animationOption.spokes4": string;
    /** 8 Spokes */
    "animationOption.spokes8": string;
    /** Float Up */
    "animationOption.floatUp": string;
    /** Float Down */
    "animationOption.floatDown": string;
    /** In */
    "animationOption.inward": string;
    /** Out */
    "animationOption.outward": string;
    /** In */
    "animationOption.zoomIn": string;
    /** Out */
    "animationOption.zoomOut": string;
    /** In Slightly */
    "animationOption.zoomInSlightly": string;
    /** Out Slightly */
    "animationOption.zoomOutSlightly": string;
    /** In From Screen Center */
    "animationOption.zoomInFromCenter": string;
    /** Out From Screen Bottom */
    "animationOption.zoomOutFromBottom": string;
    /** Out To Screen Center */
    "animationOption.zoomOutToCenter": string;
    /** In To Screen Bottom */
    "animationOption.zoomInToBottom": string;
    /** Object Center */
    "animationOption.objectCenter": string;
    /** Slide Center */
    "animationOption.slideCenter": string;
    /** Tiny (25%) */
    "animationOption.tiny": string;
    /** Smaller (50%) */
    "animationOption.smaller": string;
    /** Larger (150%) */
    "animationOption.larger": string;
    /** Huge (400%) */
    "animationOption.huge": string;
    /** Both */
    "animationOption.both": string;
    /** Quarter Spin (90°) */
    "animationOption.quarterSpin": string;
    /** Half Spin (180°) */
    "animationOption.halfSpin": string;
    /** Full Spin (360°) */
    "animationOption.fullSpin": string;
    /** Two Spins (720°) */
    "animationOption.twoSpins": string;
    /** 25% */
    "animationOption.percent25": string;
    /** 50% */
    "animationOption.percent50": string;
    /** 75% */
    "animationOption.percent75": string;
    /** 100% */
    "animationOption.percent100": string;
    /** Turn Down */
    "animationOption.turnDown": string;
    /** Turn Down Right */
    "animationOption.turnDownRight": string;
    /** Turn Up */
    "animationOption.turnUp": string;
    /** Turn Up Right */
    "animationOption.turnUpRight": string;
}

/** The strings edit mode adds, and udoc-ui's it words its own way — the
 *  toolbar's label, and the empty Data panel's, which points to the Automation
 *  tab edit mode has: the shape of each of the editor's language packs. */
export type EditMessages = Omit<Messages, keyof UIMessages> &
    Pick<UIMessages, "toolbar.label" | "data.none" | "data.plainNote">;
