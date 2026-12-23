import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "CardCraft designs and exports business cards entirely in your browser. No uploads, no accounts, no database and no tracking.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "CardCraft never receives your card. The details you type, the logo or photo you add, and every file you export are handled by code running inside your own browser tab. We have no servers that process designs, no database and no user accounts.",
    ],
  },
  {
    title: "What happens to your details and images",
    body: [
      "Your name, job title, phone number, email address and other details are kept in the page and used to draw the card, to build the QR code and to write the .vcf contact file. All three are produced on your device.",
      "When you add a logo, photo or background image, your browser reads the file from your device using the standard File API and stores a copy inside the card design. It is never transmitted.",
      "PDF, PNG, JSON and vCard files are generated locally and saved through your browser's normal download mechanism.",
    ],
  },
  {
    title: "What is stored in your browser",
    body: [
      "So that you can close the tab and continue later, your cards are saved automatically in your browser's own storage on this device (IndexedDB). This includes the details and images on each card. A few view preferences (units, guide visibility and snapping), the id of the card you last opened and your light or dark theme choice are kept in local storage.",
      "This data stays on your device. You can delete individual cards in the My cards tab, or remove everything by clearing this site's data in your browser settings. If you use a shared computer, delete your cards when you are done.",
    ],
  },
  {
    title: "Data we collect",
    body: [
      "CardCraft does not collect, store or transmit your designs, your contact details, your images or any other personal information.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain your cards.",
    ],
  },
  {
    title: "QR codes",
    body: [
      "QR codes are generated in your browser and contain your data directly: either the vCard text or the link you chose. They do not point to a redirect service of ours, so we cannot see who scans them and they never expire. Anyone who scans a contact code can read the details you put in it, which is the point of a business card; leave out anything you would not print.",
    ],
  },
  {
    title: "Cookies and third parties",
    body: [
      "CardCraft does not use tracking or advertising cookies and loads no third-party analytics, advertising or tracking scripts. The fonts offered in the editor are served from this site, not from a font service. PDF creation and QR generation use open-source libraries (pdf-lib, fontkit and qrcode-generator) that are bundled with the site and run locally.",
    ],
  },
  {
    title: "Working offline",
    body: ["Once the editor and the fonts you use have loaded, you can disconnect from the internet and keep designing and exporting. This is a simple way to check that nothing is sent anywhere."],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="text-sm font-medium text-brand">Privacy</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">Privacy policy</h1>
      <p className="mt-4 text-sm text-muted-foreground">Last revised: 23 December 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-soft/50 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" />
        <p className="text-[15px] leading-relaxed">Your card never leaves your device. Designing, saving and exporting all happen in your browser.</p>
      </div>
      <div className="mt-10 space-y-10">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
            <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-muted-foreground">
              {s.body.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
              {s.title === "Cookies and third parties" ? <DesignNote /> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
