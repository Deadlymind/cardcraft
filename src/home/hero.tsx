"use client";
import Link from "next/link";
import { type PointerEvent, type Ref, useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { CardSvg } from "@/lib/card/card-svg";
import { cardFontStack, fontMetrics } from "@/lib/card/fonts";
import { STOCKS } from "@/lib/card/papers";
import { layoutText, resolveText, type Measure } from "@/lib/card/text";
import type { CardElement, Design, FieldKey, SideKey, TextElement } from "@/lib/card/types";
import { useMeasure } from "@/lib/card/use-measure";
import { FoilGradient } from "@/ui/foil";
import { type Pose, useLean } from "@/ui/lean";
import { Slab } from "@/ui/slab";
import { useLocale } from "@/use-locale";
import { Rulers } from "./rulers";
import { handOver, useVisitor, visitorDesign, writeVisitor } from "./visitor";
import "./hero.css";

const rest: Pose = { x: 17, y: -15, z: -4, turn: 0, lift: 44 };
/** Down on the lines of the mat, where it can be written on. */
const flat: Partial<Pose> = { x: 0, y: 0, z: 0, lift: 0 };

const fieldOf = (design: Design, field: FieldKey) => design.front.elements.find((el): el is TextElement => el.type === "text" && el.field === field);

interface PenProps {
  ref?: Ref<HTMLInputElement>;
  el: TextElement;
  design: Design;
  measure: Measure | null;
  label: string;
  value: string;
  onWrite: (value: string) => void;
  onEnter: () => void;
  onFocus: () => void;
  onBlur: () => void;
}

/** A real text field that lies exactly over the letters the engine draws. Only its caret can be seen. */
function Pen({ ref, el, design, measure, label, value, onWrite, onEnter, onFocus, onBlur }: PenProps) {
  const layout = layoutText(el, resolveText(el, design.details), measure);
  const { ascent, descent } = fontMetrics(layout.face.key);
  const high = el.size * el.lineHeight;
  // The engine keeps the baseline of the full size when a long name is made smaller.
  const baseline = (high - (ascent + descent) * layout.size) / 2 + ascent * layout.size;
  return (
    <input
      ref={ref}
      type="text"
      className="pen"
      aria-label={label}
      value={value}
      maxLength={60}
      autoComplete="off"
      autoCapitalize="words"
      spellCheck={false}
      data-user-content=""
      style={
        {
          "--left": el.x,
          "--top": el.y + layout.firstBaseline - baseline,
          "--wide": el.w,
          "--high": high,
          "--size": layout.size,
          fontFamily: cardFontStack(layout.face.font),
          fontWeight: layout.face.weight,
        } as React.CSSProperties
      }
      onChange={(event) => onWrite(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") onEnter();
        if (event.key === "Escape") event.currentTarget.blur();
      }}
      onFocus={onFocus}
      onBlur={onBlur}
    />
  );
}

/** The card at rest invites to write: a caret blinks before the first letter. */
function Caret({ el, measure, design }: { el: TextElement; measure: Measure | null; design: Design }) {
  const layout = layoutText(el, resolveText(el, design.details), measure);
  return <rect className="hero-caret" x={el.x - 1.6} y={el.y + layout.firstBaseline - layout.size * 0.84} width={0.8} height={layout.size * 1.06} fill="#b8622b" />;
}

export function Hero() {
  const lang = useLocale();
  const visitor = useVisitor();
  const measure = useMeasure();
  const [side, setSide] = useState<SideKey>("front");
  const [writing, setWriting] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const second = useRef<HTMLInputElement>(null);
  const move = useLean(stage, rest);
  // The words on an empty card are in the language of the page, so a new language draws it anew.
  const { design } = useMemo(() => ({ lang, design: visitorDesign(visitor) }), [visitor, lang]);
  const name = fieldOf(design, "name");
  const title = fieldOf(design, "title");
  const look = design.look;

  useEffect(() => {
    move(writing ? { ...flat, turn: 0 } : { ...rest, turn: side === "back" ? 180 : 0 });
  }, [move, side, writing]);

  /** The card looks at the pointer, like something held in the hand. */
  const follow = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch" || writing || !stage.current) return;
    const box = stage.current.getBoundingClientRect();
    const across = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / (innerWidth * 0.5)));
    const down = Math.max(-1, Math.min(1, (event.clientY - box.top - box.height / 2) / (innerHeight * 0.5)));
    move({ x: rest.x - down * 17, y: rest.y + across * 24 });
  };

  const foil = (id: string) => (el: CardElement) => (look?.parts.includes(el.id) ? `url(#${id})` : undefined);
  const pale = (el: CardElement) => ({ opacity: el.type === "text" && ((el.field === "name" && !visitor.name.trim()) || (el.field === "title" && !visitor.title.trim())) ? 0.42 : undefined });
  const face = (which: SideKey) => (
    <CardSvg design={design} side={which} measure={measure} aria-hidden="true" paint={foil(`foil-${which}`)} elementProps={which === "front" ? pale : undefined}>
      <FoilGradient id={`foil-${which}`} color={look?.foil ?? "#b8622b"} width={design.width} height={design.height} />
      {which === "front" && name && !visitor.name && !writing && <Caret el={name} measure={measure} design={design} />}
    </CardSvg>
  );
  const pens = { design, measure, onFocus: () => { setSide("front"); setWriting(true); }, onBlur: () => setWriting(false) };

  return (
    <section className="hero mat" aria-labelledby="hero-title" onPointerMove={follow} onPointerLeave={() => !writing && move({ x: rest.x, y: rest.y })}>
      <div className="hero-mat">
        <Rulers />
        <div className="hero-grid">
          <h1 id="hero-title">This card needs your name</h1>

          <div
            ref={stage}
            className="stage"
            data-writing={writing || undefined}
            onClick={(event) => {
              if (!(event.target as HTMLElement).closest("input") && !writing) setSide(side === "front" ? "back" : "front");
            }}
          >
            <div className="stage-shadow" aria-hidden="true" />
            <div className="stage-card">
              <Slab
                paper={design.front.background.type === "color" ? design.front.background.color : "#ffffff"}
                back={face("back")}
                front={
                  <>
                    {face("front")}
                    {name && <Pen {...pens} el={name} label={t("Your name")} value={visitor.name} onWrite={(value) => writeVisitor({ name: value })} onEnter={() => second.current?.focus()} />}
                    {title && <Pen {...pens} ref={second} el={title} label={t("What you do")} value={visitor.title} onWrite={(value) => writeVisitor({ title: value })} onEnter={() => second.current?.blur()} />}
                  </>
                }
              />
            </div>
          </div>

          <div className="sides" role="group" aria-label="Card side">
            {(["front", "back"] as const).map((which) => (
              <button key={which} type="button" aria-pressed={side === which} onClick={() => setSide(which)}>
                <CardSvg design={design} side={which} measure={measure} aria-hidden="true" />
                {which === "front" ? "Front" : "Back"}
              </button>
            ))}
          </div>

          <fieldset className="stack">
            <legend>Paper</legend>
            {STOCKS.map((stock, i) => (
              <label key={stock.id} style={{ "--sheet": stock.color, "--i": i } as React.CSSProperties} data-dark={stock.id === "black" || undefined}>
                <input type="radio" name="paper" value={stock.id} checked={visitor.paper === stock.id} onChange={() => writeVisitor({ paper: stock.id })} />
                <span>{stock.name}</span>
              </label>
            ))}
          </fieldset>

          <div className="hero-words">
            <p>Write your name and your job on it. The back and the QR code follow as you type.</p>
            <Link className="btn" href="/editor/?card=mine" onClick={() => handOver(visitor)}>
              Open this card in the editor
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
