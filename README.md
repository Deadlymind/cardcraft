![The CardCraft editor: a business card on a cutting mat with rulers, its details on the left and its paper, colours and size on the right](.github/screenshot.jpg)

# CardCraft

**[cardcraft.deadlymind.com](https://cardcraft.deadlymind.com)**

Business cards, from the first word to the file a printer accepts. Write your details once and they stand on both sides, in the QR code and in the contact file. CardCraft finds what a print shop would ring you about, and makes a card for everybody in a team. It runs in the browser, and nothing you type or open is uploaded.

It is one of the free [Loadout](https://deadlymind.com/en/loadout) apps.

## What it does

- **Twelve templates**, each with a front and a back, or an empty card. Another template keeps your details, the size and the name of the card. The people on them are made up.
- **Details in one place.** Eleven of them, from the name to the tagline. Fill them in by hand or from a contact file of your phone (`.vcf`).
- **A mat with rulers.** Pick up a part, turn it, pull it larger. It snaps to the card, the safe margin and its neighbours, and shows the distances while it moves. Several parts line up and spread out together. Everything also works from the keyboard.
- **Text, pictures, shapes, icons, QR codes.** Twelve typefaces in 27 styles, logos and photos in six formats, 18 icons, codes with your contact or a link. Every side has a colour, a gradient or a picture as its ground.
- **A print check** for text under 5 pt, parts outside the safe margin, pictures under 250 DPI, weak contrast, missing bleed, covered or overlapping words, thin lines and codes that phones cannot read. A click shows the place. Most of it is put right with a second one.
- **A team.** Paste rows from a spreadsheet, or open a CSV or an address book of up to 500 people. Each of them gets a card, is looked at by the print check and can be corrected alone.
- **A preview in 3D**, with paper from 0.2 to 2 mm, a coloured edge, and foil or raised varnish. It is a preview: the PDF adds a black page for the parts that get the finish.
- **Files.** A PDF at the exact size with bleed, crop marks and real text; print sheets for A4 and US Letter with the backs mirrored behind their fronts; PNG at up to 600 DPI; a contact file. For a team as one PDF or as a ZIP.
- **Nothing lost.** Every step can be undone and every card is kept in the browser. Cards can be saved as a file and opened elsewhere. The editor works without a connection once it has been open.

US, European, ISO and square sizes or your own from 25 to 210 mm, in millimetres or inches. Twenty languages, light and dark, on phones too.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/cardcraft/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works.

## Privacy

There is no server behind it, no account and no tracking. Pictures and lists are read, cards are drawn and PDFs are written on the device. Cards stay in the storage of the browser; the privacy page lists what is kept there and clears it.

## How it is built

A static [Next.js](https://nextjs.org) site in strict TypeScript. [pdf-lib](https://pdf-lib.js.org) and fontkit write the PDF and load when somebody exports one. A small library works out the squares of the QR codes. The ZIP, the spreadsheet rows and the contact files are read and written by a few lines of its own.

- **One model, two pens.** A card is plain JSON in points, measured from the corner of the cut card. [`card-svg.tsx`](src/lib/card/card-svg.tsx) draws it for the mat, the previews and the PNG, and [`draw.ts`](src/lib/card/export/draw.ts) writes the same numbers into the PDF. Unit tests open the PDF again and look at its pages, its cutting edge, its words and its fonts.
- **Letters stand where you saw them.** [`text.ts`](src/lib/card/text.ts) breaks and shrinks lines with the metrics of the bundled fonts, and the kerning of every pair is written into the PDF. A letter that the chosen typeface lacks comes from the nearest bundled one that has it ([`faces.ts`](src/lib/card/faces.ts)). Words in a script that none of them has are drawn by the browser and go into the file as sharp shapes.
- **What is hidden is not in the file.** A phone number below a white box, a text beside the card and the cropped part of a photo are left out, not just covered. That is the work of [`hidden.ts`](src/lib/card/hidden.ts), and of `cropPicture` in [`image.ts`](src/lib/card/image.ts).
- **The print check calculates instead of guessing.** [`behind.ts`](src/lib/card/behind.ts) works out the colour behind each letter from the model, through gradients, pictures and transparent shapes. [`check.ts`](src/lib/card/check.ts) returns a repair with most findings. The tests hold every template to it: at the usual sizes none has a fault, and on a square card one click removes them all.
- **Sizes are not just stretched.** [`resize.ts`](src/lib/card/resize.ts) keeps what stands at a margin at that margin when a card gets another shape.
- **Cards of the classic design arrive.** It keeps them under names of its own. [`classic.ts`](src/lib/card/classic.ts) reads them, whatever is new or changed becomes a card here, and nothing over there is touched. A browser test makes cards in one design and looks for them in the other.

The folders: `src/lib/card` is the engine and knows nothing about the workspace, `src/desk` the workspace, `src/home` the front page, `src/site` the frame and the other pages, `src/kit` what all Loadout apps share.

## Development

Use Node.js 26.

```sh
npm ci
npm run dev        # http://localhost:3000
npm run check      # lint, types, unit tests and a production build
npm run e2e        # browser tests against the built site
```

`npm run build` writes the whole site to `out/`. `node scripts/font-metrics.mjs` has to run after a font in `public/fonts` was added or replaced, and `node scripts/make-assets.mjs` draws the sample photo.

The typefaces that print on cards are open fonts; their licences are in [`public/fonts/licenses`](public/fonts/licenses).
