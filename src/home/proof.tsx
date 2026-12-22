"use client";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { CardSvg } from "@/lib/card/card-svg";
import { checkDesign, type Finding } from "@/lib/card/check";
import { findingText, fixText } from "@/lib/card/check-words";
import { inkBounds } from "@/lib/card/extent";
import { displayDesign } from "@/lib/card/presentation";
import type { Design } from "@/lib/card/types";
import { useMeasure } from "@/lib/card/use-measure";
import { useLocale } from "@/use-locale";
import { proofDesign } from "./proof-design";
import "@/ui/controls.css";
import "./proof.css";

/** A loop as a pencil draws it: not quite round, and it runs on past its beginning. */
function loop(x: number, y: number, rx: number, ry: number): string {
  const steps = 14;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = -2.1 + (i / steps) * Math.PI * 2.14;
    const swell = 1 + 0.045 * Math.sin(i * 1.7) + i * 0.006;
    return [x + Math.cos(angle) * rx * swell, y + Math.sin(angle) * ry * swell] as const;
  });
  // Every point is passed on a curve through its neighbours.
  return points.reduce((path, [px, py], i) => {
    if (i === 0) return `M${px.toFixed(1)} ${py.toFixed(1)}`;
    const [ax, ay] = points[Math.max(0, i - 2)];
    const [bx, by] = points[i - 1];
    const [cx, cy] = points[Math.min(steps, i + 1)];
    return `${path}C${(bx + (px - ax) / 6).toFixed(1)} ${(by + (py - ay) / 6).toFixed(1)} ${(px - (cx - bx) / 6).toFixed(1)} ${(py - (cy - by) / 6).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`;
  }, "");
}

const PAD = 15;

export function Proof() {
  const lang = useLocale();
  const measure = useMeasure();
  const [design, setDesign] = useState<Design>(proofDesign);
  const [pointed, setPointed] = useState("");
  const shown = displayDesign(design, lang);

  // The list stays as it was, and what is fixed is ticked off.
  const all = useMemo(() => checkDesign(proofDesign(), { measure, sides: ["front"] }).filter((finding) => !finding.note), [measure]);
  const open = checkDesign(design, { measure, sides: ["front"] }).filter((finding) => !finding.note);
  const still = (finding: Finding) => open.find((one) => one.id === finding.id);
  const area = { x: -design.bleed - PAD, y: -design.bleed - PAD, w: design.width + (design.bleed + PAD) * 2, h: design.height + (design.bleed + PAD) * 2 };

  return (
    <section className="proof" aria-labelledby="proof-title">
      <div className="proof-words">
        <h2 id="proof-title">A printer would ring you about this card</h2>
        <p>The print check reads every card while you design it. Press a button and watch the mistake go.</p>
      </div>

      <div className="proof-card">
        <CardSvg design={shown} side="front" measure={measure} bleed={design.bleed} pad={PAD} role="img" aria-label={t("A business card with marks where something is wrong")}>
          <rect className="proof-trim" width={design.width} height={design.height} />
          <path
            className="proof-crop"
            d={[0, design.width].map((x) => `M${x} ${area.y + 2}V${-design.bleed - 3}M${x} ${area.y + area.h - 2}V${design.height + design.bleed + 3}`).join("") + [0, design.height].map((y) => `M${area.x + 2} ${y}H${-design.bleed - 3}M${area.x + area.w - 2} ${y}H${design.width + design.bleed + 3}`).join("")}
          />
          {all.map((finding) => {
            const now = still(finding);
            const el = design.front.elements.find((one) => one.id === finding.ids[0]);
            const ink = el && inkBounds(el, shown, measure);
            if (!now || !el || !ink) return null;
            // A field that ends too early is marked at that edge, not around all of it.
            const mark = finding.kind === "edge" ? loop(0, design.height * 0.24, 9, 30) : loop((ink.x1 + ink.x2) / 2, (ink.y1 + ink.y2) / 2, (ink.x2 - ink.x1) / 2 + 7, (ink.y2 - ink.y1) / 2 + 5.5);
            return <path key={finding.id} className="proof-mark" data-pointed={pointed === finding.id || undefined} d={mark} />;
          })}
        </CardSvg>
      </div>

      <div className="proof-list">
        <ul>
          {all.map((finding) => {
            const now = still(finding);
            return (
              <li key={finding.id} data-done={!now || undefined} onPointerEnter={() => setPointed(finding.id)} onPointerLeave={() => setPointed("")}>
                <p>{findingText(finding, displayDesign(proofDesign(), lang), "mm")}</p>
                {now?.fix ? (
                  <button type="button" className="chip" onFocus={() => setPointed(finding.id)} onBlur={() => setPointed("")} onClick={() => setDesign(now.fix!.apply(design))}>
                    {fixText(now.fix.kind, "mm")}
                  </button>
                ) : (
                  <span className="proof-done">
                    <Check size={18} strokeWidth={2.4} aria-hidden="true" />
                    {t("Fixed")}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <p className="proof-end" role="status">
          {open.length === 0 && (
            <>
              <span>Nothing left to fix. This card can go to the printer.</span>{" "}
              <button type="button" className="link" onClick={() => setDesign(proofDesign())}>
                Put the mistakes back
              </button>
            </>
          )}
        </p>
      </div>
    </section>
  );
}
