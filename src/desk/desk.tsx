"use client";
import { CardSvg } from "@/lib/card/card-svg";
import { templateDesign } from "@/lib/card/templates";
import { useMeasure } from "@/lib/card/use-measure";

export function Desk() {
  const measure = useMeasure();
  return (
    <div className="mat" style={{ padding: 40 }}>
      <h1>Editor</h1>
      <CardSvg design={templateDesign("engraved")} side="front" measure={measure} style={{ width: 700 }} />
    </div>
  );
}
