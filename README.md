# CardCraft

**Live site: [cardcraft.deadlymind.com](https://cardcraft.deadlymind.com)**

A free business card designer with print-ready export that runs entirely in the browser. There is no backend, database, authentication, analytics or paid API: cards are designed, saved and exported on the user's device, and nothing they type or upload leaves it.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/cardcraft/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

- **Eight original templates**, each with a front and a back: minimal, bold, classic, creative, corporate, dark, photo and vertical. The people and companies on them are made up.
- **Fill in once**: a details form (name, job title, company, phone, email, website, address, social handles, tagline) feeds linked text on both sides, the QR code and the contact file. A linked line disappears when its field is empty, and any line can be unlinked and typed freely.
- **Canvas editor**: select, drag, resize and rotate, with snapping to the card, the safe margin and other elements, and alignment guides while you drag. Marquee and shift-click selection, align buttons, duplicate, copy and paste, arrow-key nudging for one element or a group, and undo and redo.
- **Text**: 12 bundled font families (27 styles), size, weight, colour, letter spacing, line height, alignment and upper case. Double-click a line to edit it in place.
- **Shapes, lines and icons**: boxes with rounded corners, ellipses, lines, fills and outlines, and 18 line icons for contact rows.
- **Logo or photo**: PNG, JPEG, WebP, GIF, AVIF or SVG, read by the browser and stored inside the design. Fill or fit, rounded corners, and a readout of the effective print resolution.
- **Backgrounds**: a colour, a linear or radial gradient, or an image with an optional colour overlay, per side.
- **Layers**: a list per side with reorder, hide and lock, labelled by what each layer contains.
- **Card sizes**: US and Canada 3.5 × 2 in, Europe 85 × 55 mm, ISO credit card 85.6 × 53.98 mm, square 2.5 × 2.5 in, or a custom size, each horizontal or vertical, in millimetres or inches.
- **Print guides**: bleed, trim and safe-margin guides on the canvas, with adjustable bleed and margin.
- **QR code**: generated locally from the details as a vCard (or as a plain link), as crisp vectors, with colour, background, quiet zone, error correction and size controls, and a warning when the code is too small to scan reliably.
- **Brand colour quick-swap**: pick a new brand colour and both sides are recoloured in one step. Tints and shades of the old colour follow; neutrals stay as they are.
- **Export**:
  - **Print-ready PDF** at the exact physical size, with optional bleed and crop marks, the front and back as two pages, real text with embedded fonts, vector shapes, icons and QR codes, and `TrimBox` and `BleedBox` set.
  - **Print sheet**: as many cards as fit on A4 or US Letter (10 standard cards on either), with cut marks, an optional second page of backs that lines up for double-sided printing, and optional bleed gutters.
  - **PNG** of the front and back at 300 DPI (or 150 and 600), with or without bleed, with the resolution written into the file.
  - **vCard** (`.vcf`) of the details.
- **Save and reopen**: every change is saved automatically in the browser (IndexedDB). Keep several cards, duplicate or delete them, and move one to another device as a JSON file.
- **Pages and SEO**: landing page, FAQ (with FAQPage JSON-LD), privacy policy, light and dark mode (the card itself always looks the same), Open Graph image, `sitemap.xml`, `robots.txt` and a web manifest.

### Keyboard

| Keys                        | Action                                   |
| --------------------------- | ---------------------------------------- |
| Arrow keys                  | Nudge the selection (Shift for bigger steps) |
| `Ctrl+Z`, `Ctrl+Y`          | Undo, redo                               |
| `Ctrl+A`                    | Select everything on this side           |
| `Ctrl+C`, `Ctrl+X`, `Ctrl+V`| Copy, cut, paste                         |
| `Ctrl+D`                    | Duplicate                                |
| `Delete`                    | Delete                                   |
| `Enter`                     | Edit the selected text                   |
| `[` and `]`                 | Send backward, bring forward             |
| `Esc`                       | Clear the selection                      |
| Hold `Alt` while dragging   | Move without snapping                    |

Elements can also be selected from the Layers list, so the whole editor works without a mouse.

## Tech stack

Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · SVG canvas · pdf-lib and fontkit · qrcode-generator · IndexedDB · Lucide icons · next-themes · Sonner

## Getting started

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Try http://localhost:3000/editor/?template=bold to start a new card from a template.

### Scripts

| Script              | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `npm run dev`       | Starts the development server                                        |
| `npm run build`     | Builds the static site into `out/` (then runs the export fix below)  |
| `npm start`         | Serves `out/` locally (runs `npx serve`)                             |
| `npm run lint`      | Runs ESLint                                                          |
| `npm run typecheck` | Generates route types and runs `tsc --noEmit`                        |
| `npm run check`     | Runs lint, type check and build together                             |

`node scripts/make-assets.mjs` regenerates the sample photo in `public/samples/` and the Open Graph image; all of that artwork is drawn by the script. `node scripts/font-metrics.mjs` regenerates `src/lib/card/font-metrics.json` from the fonts in `public/fonts/` and needs to be run after adding or replacing a font.

## Configuration

| Variable               | Purpose                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Your production URL, for example `https://cardcraft.example.com`. Used for canonical URLs, Open Graph, the sitemap and robots.txt. Defaults to `http://localhost:3000`. **Set it at build time.** |

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

On Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_SITE_URL="https://your-domain.com"; npm run build
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` produces a fully static site in `out/` that any static host can serve. The site uses trailing slashes (`/editor/` maps to `/editor/index.html`), so no rewrites are needed.

### Vercel

1. Import the repository in Vercel. The Next.js preset is detected automatically.
2. Add the `NEXT_PUBLIC_SITE_URL` environment variable.
3. Deploy. Vercel serves the static export.

### Netlify

- Build command: `npm run build`
- Publish directory: `out`
- Environment variable: `NEXT_PUBLIC_SITE_URL`

### Cloudflare Pages

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_SITE_URL`, and `NODE_VERSION=20` if needed

### GitHub Pages

Deploy the `out/` folder, for example with the `actions/upload-pages-artifact` and `actions/deploy-pages` actions after running `npm ci && npm run build`. Add an empty `out/.nojekyll` file so the `_next` folder is served.

The site expects to be served from the root of a domain (a custom domain or a `username.github.io` repository). To serve it from a project subpath such as `/cardcraft`, add `basePath: "/cardcraft"` to `next.config.ts`, include the subpath in `NEXT_PUBLIC_SITE_URL`, and update the absolute paths in `src/app/manifest.ts`, `fontUrl` in `src/lib/card/fonts.ts`, the sample photo path in `src/lib/card/templates.ts` and `src/lib/card/ops.ts`, and the sitemap link in `src/components/site/site-footer.tsx`.

### Any other static host (S3, nginx, Apache, …)

Upload the contents of `out/`. Serve `404.html` for unknown paths. For nginx:

```nginx
location / {
  try_files $uri $uri/ $uri.html =404;
}
error_page 404 /404.html;
```

### Building on Windows

Next.js 16.5 writes the per-page prefetch files of a static export with Windows path separators, which breaks client-side navigation (the next page stays empty). `scripts/fix-export.mjs` runs automatically after `npm run build` and renames those files. It does nothing on macOS and Linux, where the export is already correct.

## Project structure

```
src/
  app/
    (site)/               Landing page, editor (/editor), FAQ and privacy
    layout.tsx            Root layout, metadata, fonts, theme and toasts
    sitemap.ts, robots.ts, manifest.ts, icon.svg
  components/
    card/
      card-svg.tsx        The one renderer: a design side as SVG (canvas, previews and PNG export)
    editor/
      editor.tsx          Shell: loading, autosave, toolbar, keyboard shortcuts
      store.ts            Editor state, selection, undo history, saved-card library
      canvas.tsx          Drag, resize, rotate, marquee, snapping, guides, in-place text editing
      left-panels.tsx     Templates, details, elements, card settings, saved cards
      inspector.tsx       Properties of the selection
      layers.tsx          Layers list
      export-dialog.tsx   PDF, print sheet, PNG and vCard export
    site/                 Header, footer, logo, theme toggle
    ui/                   shadcn/ui components
  lib/
    card/
      types.ts            The design model (all lengths in points)
      sizes.ts            Card sizes, paper sizes, units
      templates.ts        The eight templates
      fonts.ts            Bundled fonts and their metrics
      text.ts, measure.ts Line breaking and text measurement
      geometry.ts         Bounds, rotation and snapping
      ops.ts              Pure edits: restack, recolour, resize, import and export of JSON
      color.ts            Colour conversion and the brand-colour mapper
      vcard.ts, qr.ts     vCard text and QR code paths
      image.ts            Reading uploads into the design
      storage.ts          IndexedDB persistence
      export/
        pdf.ts            Card PDF and print sheet (pdf-lib)
        png.tsx           PNG at a chosen DPI
        font-data.ts, download.ts
scripts/
  make-assets.mjs         Generates the sample photo and the Open Graph image
  font-metrics.mjs        Reads ascent and descent from the bundled fonts
  fix-export.mjs          Post-build fix for static exports built on Windows
public/
  fonts/                  Bundled fonts and their licences
  samples/                Sample photo used by the photo template
  og.png                  Open Graph image
```

A design is plain JSON: a trim size, bleed and safe margin, the details, and a front and a back, each with a background and a list of elements. Every length is in PostScript points, with the origin at the top-left corner of the trimmed card, so the same numbers drive the screen and the printed page.

One SVG component draws a side. The editor canvas, the template previews and the PNG export all use it, and the PDF export walks the same model with pdf-lib, so what is on screen is what gets exported. Text is laid out from the fonts' own metrics with kerning and ligatures switched off in both places, which keeps line breaks and positions identical between the canvas and the PDF.

## Privacy

Nothing a user types or adds is sent anywhere. The app is static HTML, CSS and JavaScript. Images are read with the browser File API and stored inside the design; PDFs, PNGs, vCards and JSON files are generated as local downloads. Designs are saved in the browser's IndexedDB, and the theme, the open card and a few editor preferences in `localStorage`. There are no accounts and no analytics. The one cookie there is remembers the design if you change it.

## Limitations

- Colours are RGB. The PDF is not converted to CMYK and carries no output intent; most online printers convert on their side, but check with yours if exact colour matters.
- Text uses the bundled fonts only. Whole font files are embedded in the PDF rather than subsets, so a file is typically 80 to 300 KB. Characters a font does not contain (for example Arabic, CJK or emoji) are not drawn correctly.
- Kerning and ligatures are switched off so the canvas and the PDF agree.
- Text with letter spacing is positioned glyph by glyph in the PDF, so copying it out of a PDF viewer can show spaces between the letters.
- SVG uploads are turned into a bitmap at up to 2400 px; uploaded images are capped at that size too.
- On the print sheet the backs are centred on their page so they sit behind the fronts, but how well the two sides line up still depends on the printer's own duplex accuracy.
- Saved cards live in one browser profile. Clearing site data removes them; export a JSON file to keep a copy.
- Built and tested in Chromium. Firefox and Safari use the same standard APIs but were not tested.

## Credits

- Fonts: DM Sans, Outfit, Space Grotesk, Manrope, Playfair Display, Lora, Libre Baskerville, DM Serif Display, Bebas Neue, Oswald, Space Mono and Caveat, each under the SIL Open Font License 1.1. The licence texts are in `public/fonts/licenses/`.
- Contact-row icons are derived from [Feather](https://feathericons.com) (MIT).
- PDF writing by [pdf-lib](https://pdf-lib.js.org), QR matrices by [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator).
