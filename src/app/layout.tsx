import type { Metadata, Viewport } from "next";
import { fontClasses } from "@/fonts";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { fontFaceCss } from "@/lib/card/fonts";
import { card, product } from "@/site/product";
import { Shell } from "@/site/shell";
import { LanguageRuntime } from "./language";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(product.url),
  title: `${product.name} — ${product.headline.replace(/\.$/, "")}`,
  description: product.description,
  applicationName: product.name,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  openGraph: { title: product.name, description: product.headline, url: "/", type: "website", siteName: product.name, images: [card] },
  twitter: { card: "summary_large_image", images: [card.url] },
  robots: { index: true, follow: true },
};
export const viewport: Viewport = { themeColor: "#174a3e" };

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontClasses} suppressHydrationWarning>
      <head>
        <DesignArrives here="new" />
        {/* The typefaces that print on cards. A browser loads only those that a card in sight uses. */}
        <style dangerouslySetInnerHTML={{ __html: fontFaceCss() }} />
      </head>
      <body>
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
