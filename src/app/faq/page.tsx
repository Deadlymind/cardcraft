import { Faq } from "@/site/faq";
import { pageMetadata } from "@/site/product";
import { questions } from "@/site/questions";

export const metadata = pageMetadata("/faq/", "FAQ", "Card sizes, bleed, the print check, cards for a team, printing at home, QR codes, fonts and privacy: answers to what people ask before they print a business card.");
export default function Page() {
  const answers = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: questions.map(({ ask, answer }) => ({ "@type": "Question", name: ask, acceptedAnswer: { "@type": "Answer", text: answer } })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(answers).replace(/</g, "\\u003c") }} />
      <Faq />
    </>
  );
}
