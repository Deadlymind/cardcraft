export interface Question {
  ask: string;
  answer: string;
}

/** Whole sentences, so that every answer can be translated as one text. */
export const questions: readonly Question[] = [
  {
    ask: "Is CardCraft really free?",
    answer: "Yes. There is no account, no watermark, no export limit and no paid tier. Every template, font and export format is available to everyone.",
  },
  {
    ask: "Are my details, logo or photos uploaded anywhere?",
    answer:
      "No. The editor is a static web page that runs in your browser. Your name, contact details, logo and photos are read and processed on your own device, and the PDF, PNG and vCard files are generated there too. There is no server that receives them.",
  },
  {
    ask: "What does the print check look at?",
    answer:
      "Letters under 5 points, words that touch the safe margin or lie under something else, pictures under 250 DPI at their size on the card, words that are hard to read on what is behind them, hairlines, frames and photos that end close to the cut, missing bleed, and QR codes that are too fine, too pale, covered or too tight for a phone. Click a finding to select the part it is about. Most of them have a button that puts it right.",
  },
  {
    ask: "What do bleed, trim and safe margin mean?",
    answer:
      "The trim line is where the card is cut. Bleed is extra artwork past the trim, usually 3 mm or 1/8 in, so a slightly off cut never leaves a white sliver; run backgrounds and edge-to-edge shapes out to it. The safe margin is the area that will certainly survive the cut; keep text and logos inside it.",
  },
  {
    ask: "Is the PDF really print-ready?",
    answer:
      "Each side gets its own PDF page at the finished card size, plus any bleed you select. The typefaces are part of the file, and text, shapes, icons and QR codes stay sharp at every size. Black and grey are stored as such, so they print with black ink alone. TrimBox and BleedBox tell the printer where to cut and how far the artwork extends. Crop marks are optional. Other colours are RGB, which most online printers accept and convert. Check whether yours requires CMYK.",
  },
  {
    ask: "How do I make cards for a whole team?",
    answer:
      "Open Team in the editor and paste a table from a spreadsheet, or open a CSV file. Columns such as name, job title, phone and email are recognised in many languages and replace those details on the card. If a column has an unusual name, you say what stands in it. Look through the people one by one, then download everybody in one PDF, on shared print sheets, or as a ZIP with a file for each person.",
  },
  {
    ask: "Can I print the cards myself?",
    answer:
      "Yes. Choose Print sheet to fit several cards on A4 or US Letter paper. The number depends on card size and the space between cards. For double-sided printing, include the backs: they are laid out in mirrored order, and the export window names the printer setting that fits, “Flip on long edge” or “Flip on short edge”. Print on card stock at 100% scale with “Fit to page” turned off, then cut along the marks.",
  },
  {
    ask: "Can I order foil or raised print?",
    answer:
      "The editor shows what foil or a raised finish could look like, as a preview. For the printer, the PDF can hold an extra page with only those parts in solid black, which is how most of them want it. Which finishes are possible, and on which paper, is up to your printer.",
  },
  {
    ask: "Which card sizes are supported?",
    answer:
      "US and Canada (3.5 × 2 in), Europe (85 × 55 mm), ISO credit-card size (85.6 × 53.98 mm), a 2.5 in square, and your own size from 25 to 210 mm on each side, horizontal or vertical. When you change the size, the design is fitted to the new card.",
  },
  {
    ask: "What does the QR code contain, and where is it generated?",
    answer:
      "By default it holds your details as a vCard, so a phone camera offers to save the contact without any app or internet lookup. You can switch it to a link instead. The code is generated in your browser and encodes the data directly; it does not pass through a redirect or tracking service, so it never expires.",
  },
  {
    ask: "How big should the QR code be?",
    answer:
      "About 20 mm (0.8 in) or larger is a safe size for a contact code, with a dark code on a light background and the quiet zone left on. The more details you fill in, the denser the code becomes; if it looks very fine, drop a field you do not need or use a link code.",
  },
  {
    ask: "Which fonts can I use?",
    answer:
      "CardCraft includes 12 open-source font families in a range of styles and weights. If one of them lacks letters, for example Vietnamese, Cyrillic or Greek ones, the closest font that has them takes its place and the print check tells you. Arabic, Hindi, Chinese and other scripts use a font of your device and go into the PDF as sharp shapes. You can’t upload your own fonts.",
  },
  {
    ask: "Where are my cards saved, and how do I move one to another device?",
    answer:
      "Cards are saved automatically in this browser on this device, and you can keep several. To move or back up a card, save it as a file from My cards and open that file in another browser. Clearing your browser's site data removes saved cards.",
  },
  {
    ask: "What does the brand colour swap do?",
    answer:
      "It recolours both sides of the card in one step. The template's main colour becomes the colour you pick, its tints and shades follow, and neutral colours such as black, white and grey stay as they are.",
  },
  {
    ask: "What is the .vcf file for?",
    answer: "It is a standard contact file made from the same details as the card. Attach it to an email or share it in a message and the recipient can add you to their contacts with one tap.",
  },
  {
    ask: "Can I use the templates for my business?",
    answer:
      "Yes. The templates and the bundled sample picture are original to CardCraft and free to use for personal and commercial cards. The names and contact details in the templates are made up; replace them with your own.",
  },
];
