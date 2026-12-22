import { Bodoni_Moda, Figtree, Onest, Playfair_Display } from "next/font/google";

// Bodoni for headings: its thin lines get thinner as the letters grow, like on an engraved plate.
const head = Bodoni_Moda({ subsets: ["latin"], axes: ["opsz"], variable: "--font-head", display: "swap" });
const text = Figtree({ subsets: ["latin"], variable: "--font-text", display: "swap" });
// Neither has Cyrillic or Vietnamese letters. These two step in, and load on those pages only.
const headToo = Playfair_Display({ variable: "--font-head-too", display: "swap", preload: false });
const textToo = Onest({ variable: "--font-text-too", display: "swap", preload: false });

export const fontClasses = [head, text, headToo, textToo].map((font) => font.variable).join(" ");
