"use client";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { CardSvg } from "@/lib/card/card-svg";
import { elementName } from "@/lib/card/ops";
import { mm } from "@/lib/card/sizes";
import { isRendered } from "@/lib/card/text";
import { DEFAULT_LOOK, type CardElement, type Finish, type Look, type SideKey } from "@/lib/card/types";
import { Dialog } from "@/ui/dialog";
import { Choice, ColorField, SliderField } from "@/ui/field";
import { FoilGradient } from "@/ui/foil";
import { type Pose, useLean } from "@/ui/lean";
import { Slab } from "@/ui/slab";
import { useColors } from "./props/shared";
import { desk, edit, put } from "./store";
import { useView } from "./view";
import "./preview.css";

type Angle = "front" | "back" | "edge";
const poses: Record<Angle, Pose> = {
  front: { x: 14, y: -24, z: 0, turn: 0, lift: 0 },
  back: { x: 14, y: -24, z: 0, turn: 180, lift: 0 },
  edge: { x: 24, y: -66, z: 0, turn: 0, lift: 0 },
};
const metals = ["#b8622b", "#c79a3b", "#a9b1b5", "#c98a78", "#7d9c8c", "#2b2e30"];

/** What a thickness feels like. */
const feel = (thickness: number): string =>
  thickness < 0.3 ? t("Thin, like a flyer") : thickness < 0.46 ? t("Usual for business cards") : thickness < 0.75 ? t("Thick and stiff") : t("Several sheets glued together");

/** The parts that can get foil or varnish: a plate knows only ink and no ink, so pictures and codes can't. */
const partsOf = (elements: readonly CardElement[]) => elements.filter((el) => el.type !== "image" && el.type !== "qr" && !el.hidden);

/** The card as a thing: paper, edge, and what shines on it. */
export function Preview() {
  const { design, shown, measure } = useView();
  const colors = useColors();
  const look = design.look ?? DEFAULT_LOOK;
  const [angle, setAngle] = useState<Angle | null>(() => desk().side);
  const stage = useRef<HTMLDivElement>(null);
  const [start] = useState(() => poses[desk().side]);
  const pose = useRef({ x: start.x, y: start.y });
  const hand = useRef<{ x: number; y: number; from: { x: number; y: number } } | null>(null);
  const move = useLean(stage, start);
  useEffect(() => {
    if (!angle) return;
    const to = poses[angle];
    pose.current = { x: to.x, y: to.y };
    move(to);
  }, [angle, move]);

  const set = (next: Partial<Look>, label?: string) => edit((now) => ({ ...now, look: { ...(now.look ?? DEFAULT_LOOK), ...next } }), label && `look-${label}`);
  const lean = (x: number, y: number) => {
    pose.current = { x: Math.max(-80, Math.min(80, x)), y };
    move(pose.current);
  };
  const press = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    hand.current = { x: event.clientX, y: event.clientY, from: pose.current };
  };
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const own = hand.current;
    if (!own) return;
    setAngle(null);
    lean(own.from.x - (event.clientY - own.y) * 0.4, own.from.y + (event.clientX - own.x) * 0.5);
  };
  const key = (event: KeyboardEvent) => {
    const way = { ArrowLeft: [0, -10], ArrowRight: [0, 10], ArrowUp: [8, 0], ArrowDown: [-8, 0] }[event.key];
    if (!way) return;
    event.preventDefault();
    setAngle(null);
    lean(pose.current.x + way[0], pose.current.y + way[1]);
  };

  const foil = (side: SideKey) => (look.finish === "foil" ? (el: CardElement) => (look.parts.includes(el.id) ? `url(#look-${side})` : undefined) : undefined);
  const raised = look.finish === "raised" ? (el: CardElement) => (look.parts.includes(el.id) ? { className: "raised" } : {}) : undefined;
  const face = (side: SideKey) => (
    <CardSvg design={shown} side={side} measure={measure} aria-hidden="true" paint={foil(side)} elementProps={raised}>
      {look.finish === "foil" && <FoilGradient id={`look-${side}`} color={look.foil} width={shown.width} height={shown.height} />}
    </CardSvg>
  );
  const { background } = shown.front;
  const toggle = (id: string, on: boolean) => set({ parts: on ? [...look.parts, id] : look.parts.filter((one) => one !== id) });
  const chosen = [...design.front.elements, ...design.back.elements].filter(({ id }) => look.parts.includes(id)).length;
  return (
    <Dialog
      title="3D preview"
      className="preview"
      onClose={() => put({ window: null })}
      foot={
        <>
          <p className="preview-note">Only a preview: paper, foil and varnish look different in the hand. Ask your printer for samples.</p>
          <button type="button" className="btn" onClick={(event) => event.currentTarget.closest("dialog")?.close()}>
            Done
          </button>
        </>
      }
    >
      <div className="preview-parts">
        <div className="preview-room mat">
          <div
            className="preview-stage"
            role="group"
            tabIndex={0}
            aria-label={t("The card in space. Turn it with the arrow keys.")}
            style={{ "--w": shown.width, "--h": shown.height, "--t": mm(look.thickness) } as React.CSSProperties}
            onPointerDown={press}
            onPointerMove={follow}
            onPointerUp={() => (hand.current = null)}
            onPointerCancel={() => (hand.current = null)}
            onKeyDown={key}
          >
            <div className="preview-card" ref={stage} style={{ "--x": `${start.x}deg`, "--y": `${start.y + start.turn}deg` } as React.CSSProperties}>
              <Slab paper={background.type === "color" ? background.color : background.type === "gradient" ? background.from : "#ffffff"} edge={look.edge} front={face("front")} back={face("back")} />
            </div>
          </div>
          <Choice
            legend="View"
            quiet
            className="preview-views"
            value={angle}
            onChange={setAngle}
            options={[
              { value: "front", label: "Front" },
              { value: "back", label: "Back" },
              { value: "edge", label: "Edge" },
            ]}
          />
        </div>
        <div className="preview-set">
          <div>
            <SliderField label="Paper thickness" value={look.thickness} min={0.2} max={2} step={0.05} digits={2} unit="mm" onChange={(thickness) => set({ thickness: Math.round(thickness * 100) / 100 }, "thickness")} />
            <p className="fine">{feel(look.thickness)}</p>
          </div>
          <ColorField label="Colour of the edge" value={look.edge} none="Like the paper" swatches={colors} onChange={(edge) => set({ edge }, "edge")} />
          <Choice<Finish>
            legend="Finish"
            value={look.finish}
            onChange={(finish) => set({ finish })}
            options={[
              { value: "none", label: "None" },
              { value: "foil", label: "Foil" },
              { value: "raised", label: "Raised varnish" },
            ]}
          />
          {look.finish === "foil" && <ColorField label="Colour of the foil" value={look.foil} swatches={metals} onChange={(color) => set({ foil: color }, "foil")} />}
          {look.finish !== "none" && (
            <fieldset className="preview-list">
              <legend>{look.finish === "foil" ? "What gets the foil" : "What gets the varnish"}</legend>
              {chosen === 0 && <p className="fine">Nothing yet. Choose at least one part.</p>}
              {(["front", "back"] as const).map((side) => {
                const parts = partsOf(shown[side].elements).filter((el) => isRendered(el, shown.details));
                return parts.length ? (
                  <div key={side}>
                    <h3>{side === "front" ? "Front" : "Back"}</h3>
                    {parts.map((el) => (
                      <label key={el.id}>
                        <input type="checkbox" checked={look.parts.includes(el.id)} onChange={(event) => toggle(el.id, event.target.checked)} />
                        <span data-user-content="" dir="auto">
                          {elementName(el, shown.details)}
                        </span>
                      </label>
                    ))}
                  </div>
                ) : null;
              })}
            </fieldset>
          )}
        </div>
      </div>
    </Dialog>
  );
}
