"use client";
import Link from "next/link";
import { t } from "@/i18n";
import { CardSvg } from "@/lib/card/card-svg";
import { displayDesign } from "@/lib/card/presentation";
import { TEMPLATES, templateDesign, type Template } from "@/lib/card/templates";
import { useMeasure } from "@/lib/card/use-measure";
import { useLocale } from "@/use-locale";
import { useVisitor } from "./visitor";
import "./samples.css";

/** How far each sample is turned, in degrees, and how far its back peeps out. */
const lie: [number, number][] = [
  [-1.6, 2.2],
  [0.9, -2.4],
  [-0.6, 1.8],
  [1.8, -1.2],
  [-1.1, 2.6],
  [0.5, -1.9],
  [1.4, 2.1],
  [-1.9, -1.4],
  [0.8, 2.4],
  [-0.7, -2.2],
  [1.2, 1.5],
  [-1.4, -2],
];

function Sample({ template, i }: { template: Template; i: number }) {
  const lang = useLocale();
  const visitor = useVisitor();
  const measure = useMeasure();
  const sample = displayDesign(templateDesign(template.id), lang);
  const details = { ...sample.details, ...(visitor.name.trim() && { name: visitor.name.trim() }), ...(visitor.title.trim() && { title: visitor.title.trim() }) };
  const design = { ...sample, details };
  const [front, back] = lie[i % lie.length];
  return (
    <li className="sample" data-upright={template.vertical || undefined} style={{ "--front": `${front}deg`, "--back": `${back}deg` } as React.CSSProperties}>
      <Link href={`/editor/?template=${template.id}`} prefetch={false}>
        <span className="sample-cards" data-user-content="">
          <CardSvg design={design} side="back" measure={measure} aria-hidden="true" className="sample-back" />
          <CardSvg design={design} side="front" measure={measure} aria-hidden="true" className="sample-front" />
        </span>
        <span className="sample-name">{template.name}</span>
        <span className="sample-what">{template.description}</span>
      </Link>
    </li>
  );
}

export function Samples() {
  useLocale();
  return (
    <section id="templates" className="samples mat" aria-labelledby="samples-title">
      <div className="samples-words">
        <h2 id="samples-title">{t("{count} cards to start from", { count: TEMPLATES.length })}</h2>
        <p>Each one opens in the editor, fits every size, and has a back.</p>
      </div>
      <ul className="samples-mat">
        {TEMPLATES.map((template, i) => (
          <Sample key={template.id} template={template} i={i} />
        ))}
      </ul>
    </section>
  );
}
