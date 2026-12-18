export const siteConfig = {
  name: "CardCraft",
  tagline: "Free business card maker with print-ready PDF",
  description:
    "Design a business card in your browser for free. Start from a template, edit on a canvas with bleed and safe-margin guides, add a QR code that saves your contact, and export a print-ready PDF, a print sheet, 300 DPI PNGs and a vCard. Nothing is uploaded.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  keywords: [
    "business card maker",
    "free business card designer",
    "print ready business card pdf",
    "business card template",
    "business card with qr code",
    "vcard qr code generator",
    "business card bleed and crop marks",
    "print business cards at home",
    "business card size",
  ],
};

export const navLinks = [
  { href: "/#templates", label: "Templates" },
  { href: "/#features", label: "Features" },
  { href: "/faq/", label: "FAQ" },
  { href: "/privacy/", label: "Privacy" },
];
