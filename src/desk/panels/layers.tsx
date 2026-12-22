"use client";
import { ArrowDown, ArrowUp, Circle, Eye, EyeOff, GripVertical, Image as Picture, Lock, LockOpen, Minus, QrCode, Square, Type } from "lucide-react";
import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import { t } from "@/i18n";
import { elementName, restack, withSide } from "@/lib/card/ops";
import { iconPath } from "@/lib/card/icons";
import { isRendered } from "@/lib/card/text";
import type { CardElement, SideKey } from "@/lib/card/types";
import { edit, patch, pick, pickAlso, useDesk } from "../store";
import { useView } from "../view";

function Sign({ el }: { el: CardElement }): ReactNode {
  const size = 17;
  if (el.type === "text") return <Type size={size} />;
  if (el.type === "image") return <Picture size={size} />;
  if (el.type === "qr") return <QrCode size={size} />;
  if (el.type === "icon")
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d={iconPath(el.icon)} />
      </svg>
    );
  return el.shape === "rect" ? <Square size={size} /> : el.shape === "ellipse" ? <Circle size={size} /> : <Minus size={size} />;
}

/** Moves one part to another place in the pile. Places count from the bottom. */
const moveTo = (side: SideKey, id: string, place: number) =>
  edit((design) =>
    withSide(design, side, (s) => {
      const from = s.elements.findIndex((el) => el.id === id);
      if (from < 0 || from === place) return s;
      const rest = s.elements.filter((el) => el.id !== id);
      return { ...s, elements: [...rest.slice(0, place), s.elements[from], ...rest.slice(place)] };
    }),
  );

/** The parts of the side on show, the topmost first. */
export function LayersPanel() {
  const { shown } = useView();
  const side = useDesk((s) => s.side);
  const picked = useDesk((s) => s.picked);
  const list = useRef<HTMLUListElement>(null);
  const [pulled, setPulled] = useState<{ id: string; to: number } | null>(null);
  const parts = [...shown[side].elements].reverse();

  /** The row under the pointer, counted from the top. */
  const rowAt = (y: number): number => {
    const rows = [...(list.current?.children ?? [])].map((row) => row.getBoundingClientRect());
    const found = rows.findIndex((row) => y < row.top + row.height / 2);
    return found < 0 ? rows.length - 1 : Math.max(0, found - (found > parts.findIndex(({ id }) => id === pulled?.id) ? 1 : 0));
  };
  const follow = (event: PointerEvent, id: string) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    setPulled({ id, to: rowAt(event.clientY) });
  };
  return (
    <>
      <h2>{side === "front" ? "Layers of the front" : "Layers of the back"}</h2>
      {parts.length === 0 ? (
        <p className="panel-lead">This side is empty. Add words, a picture or a shape.</p>
      ) : (
        <p className="panel-lead">The first one lies on top. Pull them by their grip to change the order.</p>
      )}
      <ul className="layers" ref={list}>
        {parts.map((el, i) => {
          const name = elementName(el, shown.details);
          const chosen = picked.includes(el.id);
          return (
            <li key={el.id} data-chosen={chosen || undefined} data-off={el.hidden || !isRendered(el, shown.details) || undefined} data-pulled={pulled?.id === el.id || undefined} data-mark={pulled && pulled.id !== el.id && pulled.to === i ? (parts.findIndex(({ id }) => id === pulled.id) > i ? "above" : "below") : undefined}>
              <span
                className="layer-grip"
                aria-hidden="true"
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setPulled({ id: el.id, to: i });
                }}
                onPointerMove={(event) => follow(event, el.id)}
                onPointerUp={() => {
                  if (pulled) moveTo(side, el.id, parts.length - 1 - pulled.to);
                  setPulled(null);
                }}
                onPointerCancel={() => setPulled(null)}
              >
                <GripVertical size={16} />
              </span>
              <button type="button" className="layer-name" aria-pressed={chosen} onClick={(event) => (event.shiftKey || event.ctrlKey || event.metaKey ? pickAlso(el.id) : pick([el.id], { checking: false }))}>
                <span aria-hidden="true">
                  <Sign el={el} />
                </span>
                <span data-user-content="" dir="auto">
                  {name}
                </span>
              </button>
              {chosen && (
                <>
                  <button type="button" className="sign" aria-label={t("Bring {name} forward", { name })} title={i ? t("Bring forward") : t("It is on top already")} disabled={i === 0} onClick={() => edit((design) => restack(design, side, [el.id], "forward"))}>
                    <ArrowUp size={17} aria-hidden="true" />
                  </button>
                  <button type="button" className="sign" aria-label={t("Send {name} backward", { name })} title={i < parts.length - 1 ? t("Send backward") : t("It is at the bottom already")} disabled={i === parts.length - 1} onClick={() => edit((design) => restack(design, side, [el.id], "backward"))}>
                    <ArrowDown size={17} aria-hidden="true" />
                  </button>
                </>
              )}
              <button type="button" className="sign layer-state" data-on={el.locked || undefined} aria-label={el.locked ? t("Unlock {name}", { name }) : t("Lock {name}", { name })} title={el.locked ? t("Unlock") : t("Lock")} onClick={() => patch([el.id], (now) => ({ locked: now.locked ? undefined : true }))}>
                {el.locked ? <Lock size={17} aria-hidden="true" /> : <LockOpen size={17} aria-hidden="true" />}
              </button>
              <button type="button" className="sign layer-state" data-on={el.hidden || undefined} aria-label={el.hidden ? t("Show {name}", { name }) : t("Hide {name}", { name })} title={el.hidden ? t("Show") : t("Hide")} onClick={() => patch([el.id], (now) => ({ hidden: now.hidden ? undefined : true }))}>
                {el.hidden ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
