"use client";
import { type CSSProperties, useEffect, useRef } from "react";
import { t } from "@/i18n";
import { boxOf } from "@/lib/card/extent";
import { cardFontStack, fontMetrics } from "@/lib/card/fonts";
import { patchElements, removeElements } from "@/lib/card/ops";
import { writeDetail } from "@/lib/card/team";
import { capitalsIn, layoutText, resolveText } from "@/lib/card/text";
import { FIELD_LABELS, type TextElement } from "@/lib/card/types";
import type { Frame } from "./camera";
import { desk, edit, thePerson, write } from "./store";
import { useView } from "./view";

/**
 * Writing on the card itself: a text field over the words, in their own typeface, size and place. Words that
 * show a detail change the detail, so the other side and the QR code follow.
 */
export function Writer({ el, frame }: { el: TextElement; frame: Frame }) {
  const { shown, measure } = useView();
  const field = useRef<HTMLTextAreaElement>(null);
  const value = el.field ? shown.details[el.field] : el.text;
  const layout = layoutText(el, resolveText(el, shown.details), measure);
  const box = boxOf(el, shown, measure);
  // The page makes capitals after the rules of this language, as the card does.
  const capitals = capitalsIn(value, shown.details);
  const { s, ox, oy } = frame;
  // The engine keeps the baseline of the full size when a long line is made smaller. A page would centre it.
  const { ascent, descent } = fontMetrics(layout.face.key);
  const baseline = (layout.lineHeight - (ascent + descent) * layout.size) / 2 + ascent * layout.size;

  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, []);

  const change = (text: string) => {
    const { side } = desk();
    const label = `write-${el.id}`;
    if (el.field) edit((design) => writeDetail(design, thePerson(), el.field!, text), label);
    else edit((design) => patchElements(design, side, [el.id], () => ({ text, sampleText: undefined }) as Partial<TextElement>), label);
  };
  const done = () => {
    const { side, writing, line } = desk();
    if (writing !== el.id) return;
    const now = line.now[side].elements.find((one) => one.id === el.id);
    write(null);
    // Nobody could find a text without words again.
    if (now?.type === "text" && !now.field && !now.initials && !now.text.trim()) edit((design) => removeElements(design, side, [el.id]), `write-${el.id}`);
  };
  const style: CSSProperties = {
    left: ox + el.x * s,
    top: oy + (el.y + layout.firstBaseline - baseline) * s,
    width: el.w * s,
    height: Math.max(layout.height, layout.lineHeight) * s,
    fontFamily: cardFontStack(layout.face.font),
    fontWeight: layout.face.weight,
    fontSize: layout.size * s,
    lineHeight: `${layout.lineHeight * s}px`,
    letterSpacing: layout.spacing * s,
    fontKerning: el.kern ? "normal" : "none",
    textAlign: el.align,
    textTransform: el.upper || layout.face.capitals ? "uppercase" : undefined,
    color: el.color,
    whiteSpace: el.fit ? "pre" : undefined,
    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
    transformOrigin: `${(box.w * s) / 2}px ${(box.h * s) / 2}px`,
  };
  return (
    <textarea
      ref={field}
      className="mat-writer"
      data-free=""
      data-user-content=""
      dir="auto"
      lang={capitals === "en" ? undefined : capitals}
      rows={1}
      spellCheck={false}
      autoCapitalize="off"
      aria-label={el.field ? t(FIELD_LABELS[el.field]) : t("Text content")}
      value={value}
      style={style}
      onChange={(event) => change(event.target.value)}
      onBlur={done}
      onKeyDown={(event) => {
        // Letters belong to the text. Undo, Export and the like still reach the desk.
        if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
        const single = el.field && el.field !== "address" && el.field !== "tagline";
        if (event.key !== "Escape" && !(event.key === "Enter" && (single || event.ctrlKey || event.metaKey))) return;
        event.preventDefault();
        const room = event.currentTarget.closest<HTMLElement>(".mat-room");
        done();
        room?.focus({ preventScroll: true });
      }}
    />
  );
}
