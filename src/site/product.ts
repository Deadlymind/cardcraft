export const product = {
  name: "CardCraft",
  id: "cardcraft",
  headline: "Business cards, ready for the printer.",
  description:
    "Design a business card in your browser: templates, bleed and safe area, a print check, a QR code that saves your contact, cards for a whole team, and a print-ready PDF. Free, and nothing is uploaded.",
  /** A copy of the site under another address says so with NEXT_PUBLIC_SITE_URL when it is built. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://cardcraft.deadlymind.com").replace(/\/$/, ""),
  source: "https://github.com/Deadlymind/cardcraft",
} as const;

/** The pages in the order of the menu. */
export const pages = [
  { href: "/editor/", title: "Editor" },
  { href: "/#templates", title: "Templates" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;

export const card = { url: "/social/en.png", width: 1200, height: 630, alt: product.headline };

export function pageMetadata(path: string, label: string, description: string = product.description) {
  const title = `${label} · ${product.name}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: product.name, images: [card] },
    twitter: { card: "summary_large_image" as const, images: [card.url] },
  };
}
