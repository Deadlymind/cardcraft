export const faqs: { q: string; a: string }[] = [
  {
    q: "Is CardCraft really free?",
    a: "Yes. There is no account, no watermark, no export limit and no paid tier. Every template, font and export format is available to everyone.",
  },
  {
    q: "Are my details, logo or photos uploaded anywhere?",
    a: "No. The editor is a static web page that runs in your browser. Your name, contact details, logo and photos are read and processed on your own device, and the PDF, PNG and vCard files are generated there too. There is no server that receives them.",
  },
  {
    q: "Which card sizes are supported?",
    a: "US and Canada (3.5 × 2 in), Europe (85 × 55 mm), ISO credit-card size (85.6 × 53.98 mm), a 2.5 in square and any custom size, each horizontal or vertical. When you change the size, the design is fitted to the new card.",
  },
  {
    q: "What do bleed, trim and safe margin mean?",
    a: "The trim line (blue in the editor) is where the card is cut. Bleed (red) is extra artwork past the trim, usually 3 mm or 1/8 in, so a slightly off cut never leaves a white sliver; run backgrounds and edge-to-edge shapes out to it. The safe margin (green) is the area that will certainly survive the cut; keep text and logos inside it.",
  },
  {
    q: "Is the PDF really print-ready?",
    a: "The PDF page is the exact physical size of the card, plus bleed if you include it, with one page per side. Text stays live text in embedded fonts, shapes, icons and QR codes are vectors, and the TrimBox and BleedBox are set so print software knows where to cut. Crop marks are optional. Colours are RGB; most online printers accept RGB files and convert them, but ask your printer if they need CMYK.",
  },
  {
    q: "Can I print the cards myself?",
    a: "Yes. The print sheet export lays the card out as many times as fit on A4 or US Letter (ten for standard sizes) with cut marks, and puts the backs on a second page for double-sided printing. Print at 100% scale, not “fit to page”, on card stock, then cut along the marks.",
  },
  {
    q: "What does the QR code contain, and where is it generated?",
    a: "By default it holds your details as a vCard, so a phone camera offers to save the contact without any app or internet lookup. You can switch it to a link instead. The code is generated in your browser and encodes the data directly; it does not pass through a redirect or tracking service, so it never expires.",
  },
  {
    q: "How big should the QR code be?",
    a: "About 20 mm (0.8 in) or larger is a safe size for a contact code, with a dark code on a light background and the quiet zone left on. The more details you fill in, the denser the code becomes; if it looks very fine, drop a field you do not need or use a link code.",
  },
  {
    q: "Which fonts can I use?",
    a: "Twelve open-source families are bundled, from clean sans serifs to serif, display, monospaced and handwritten styles, in several weights. They are embedded in the PDF, so the printed card matches the screen. Uploading your own font is not supported.",
  },
  {
    q: "Where are my cards saved, and how do I move one to another device?",
    a: "Cards are saved automatically in your browser's own storage on this device, and you can keep several. To move or back up a card, use Export JSON in the My cards tab and import that file in another browser. Clearing your browser's site data removes saved cards.",
  },
  {
    q: "What does the brand colour swap do?",
    a: "It recolours both sides of the card in one step. The template's main colour becomes the colour you pick, its tints and shades follow, and neutral colours such as black, white and grey stay as they are.",
  },
  {
    q: "What is the .vcf file for?",
    a: "It is a standard contact file made from the same details as the card. Attach it to an email or share it in a message and the recipient can add you to their contacts with one tap.",
  },
  {
    q: "Can I use the templates for my business?",
    a: "Yes. The templates and the bundled sample picture are original to CardCraft and free to use for personal and commercial cards. The names and contact details in the templates are made up; replace them with your own.",
  },
];
