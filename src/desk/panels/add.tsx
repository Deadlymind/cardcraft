"use client";
import { ImagePlus } from "lucide-react";
import { t } from "@/i18n";
import { newIcon, newInitials, newQr, newShape, newText } from "@/lib/card/factory";
import { ICON_NAMES, ICONS } from "@/lib/card/icons";
import { qrMatrix, qrPath, qrPayload } from "@/lib/card/qr";
import { initialsOf } from "@/lib/card/text";
import { cssFamily } from "@/lib/card/fonts";
import type { CardElement, Design, SideKey } from "@/lib/card/types";
import { addNew, write } from "../store";
import { useView } from "../view";

/** What can be put on a card. Every part shows what it will be. */
export function AddPanel({ onPicture }: { onPicture: () => void }) {
  const { shown, measure } = useView();
  const put = (make: (design: Design, side: SideKey) => CardElement, writeNow = false) => {
    const id = addNew(make, measure);
    if (writeNow) write(id);
  };
  const initials = initialsOf(shown.details.name.trim() || shown.details.company) || "AB";
  const code = qrMatrix(qrPayload({ mode: "url", value: shown.details.website || "https://example.com" }, shown.details), "M");
  const { d = "", total = 1 } = code ? qrPath(code, false) : {};
  return (
    <>
      <h2>Add to the card</h2>
      <h3>Words</h3>
      <div className="tiles" data-wide="">
        <button type="button" onClick={() => put((design, side) => newText(design, side, "heading"), true)}>
          <span style={{ font: `700 25px/1 "${cssFamily("dm-sans")}"` }} aria-hidden="true">
            Aa
          </span>
          Heading
        </button>
        <button type="button" onClick={() => put((design, side) => newText(design, side, "body"), true)}>
          <span style={{ font: `400 17px/1 "${cssFamily("dm-sans")}"` }} aria-hidden="true">
            Aa
          </span>
          Body text
        </button>
        <button type="button" onClick={() => put(newInitials)}>
          <span style={{ font: `700 21px/1 "${cssFamily("dm-sans")}"`, color: shown.brand }} aria-hidden="true" translate="no">
            {initials}
          </span>
          Initials
        </button>
      </div>
      <h3>Pictures</h3>
      <button type="button" className="add-picture" onClick={onPicture}>
        <ImagePlus size={24} aria-hidden="true" />
        <span>
          <b>Logo or photo</b>
          <small>PNG, JPEG, WebP, AVIF, GIF or SVG. You can also drop it on the mat or paste it.</small>
        </span>
      </button>
      <h3>QR code</h3>
      <div className="tiles" data-two="">
        {(["vcard", "url"] as const).map((mode) => (
          <button key={mode} type="button" onClick={() => put((design) => newQr(design, mode))}>
            <svg viewBox={`0 0 ${total} ${total}`} width={34} height={34} aria-hidden="true">
              <path d={d} fill="currentColor" shapeRendering="crispEdges" />
            </svg>
            {mode === "vcard" ? "Your contact" : "A link"}
          </button>
        ))}
      </div>
      <h3>Shapes and lines</h3>
      <div className="tiles">
        {(["rect", "ellipse", "line"] as const).map((shape) => (
          <button key={shape} type="button" onClick={() => put((design) => newShape(design, shape))}>
            <svg viewBox="0 0 40 26" width={40} height={26} aria-hidden="true" fill={shown.brand}>
              {shape === "rect" ? <rect x="3" y="3" width="34" height="20" /> : shape === "ellipse" ? <circle cx="20" cy="13" r="11" /> : <rect x="2" y="12" width="36" height="1.6" />}
            </svg>
            {shape === "rect" ? "Rectangle" : shape === "ellipse" ? "Ellipse" : "Line"}
          </button>
        ))}
      </div>
      <h3>Icons</h3>
      <div className="icon-tiles">
        {ICON_NAMES.map((icon) => (
          <button key={icon} type="button" aria-label={t(`Add ${ICONS[icon].label} icon`)} title={t(ICONS[icon].label)} onClick={() => put((design, side) => newIcon(design, side, icon))}>
            <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={ICONS[icon].d} />
            </svg>
          </button>
        ))}
      </div>
    </>
  );
}
