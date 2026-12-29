# Paper panel

A side panel for the word processor that knows the "Guideline for Term Papers in Literary & Cultural Studies" (Bonn, August 2024).

- **Paper**: title page, declaration, contents, margins, styles and page numbers, for a new paper or around existing text.
- **Quotes**: imports the `.quotes` file TrueScribe exports and lists the quotes by source. Inserts a whole quote, chosen words or a version with `[...]`, in your sentence or as a long quotation, with the citation behind it. Citations become ibid. (or ibid. and page) on their own; a click on one in the text opens it for changes. Citations without a quotation can start with cf., and placeholders (to find: …) are listed until they are replaced. Importing a file again adds only what is new.
- **Sources**: MLA 9 entries for nine kinds of source, import from `.bib` and `.ris`, citations in the text, and a bibliography that lists what is cited and sorts itself.
- **Length**: characters with spaces and footnotes, from the introduction to the conclusion, against the range for the kind of paper.
- **Check**: the mistakes the guideline names, each with a jump to the place.
- **Long quotation**: indents 1.5 cm, 10 pt, single spacing, removes the outer quotation marks.

The rules are plain data in `plugin/rules.js`. The sources are stored inside the document.

## Try it

It needs a small change to the editor engine. In a checkout of `sdkjs` at the commit of this repository:

    git apply ../CleanOffice/patches/sdkjs-10.0-paper-panel.patch
    python3 build/build.py --desktop --product word

Copy `deploy/sdkjs/word/sdk-all*.js` to `editors/sdkjs/word/` of an ONLYOFFICE Desktop Editors 10.0 folder and remove `sdk-all.bin` there. Copy `plugin/` to `editors/sdkjs-plugins/{3C1E7F52-6B0A-4D1D-9C57-0A7E5B1D5E57}/`. The panel is then on the Plugins tab.

The patch also corrects three faults of the editor:

- Updating a heading style from a selection no longer removes the heading from the table of contents.
- The style list no longer freezes after a plugin command that changes nothing.
- A language set in a paragraph style is no longer replaced by the language of the keyboard.

## Tests

    node --test "paper-panel/tests/*.test.js"

## Test AppImage

`build-appimage.sh` in the top folder builds an AppImage from the official one,
with this panel and without the AI and cloud parts. It needs both patches from
`patches/` applied. It still carries the ONLYOFFICE name and logo, so it is for
own testing only; a version that is passed on needs its own name and icon.
